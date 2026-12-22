"use client";

import { useMemo, type ReactNode } from "react";
import { sortearPergunta } from "@/quiz/banco";
import { PerguntaCorpo } from "@/quiz/PerguntaCorpo";
import { anotarNoDegrau } from "@/quiz/facil";
import type { Categoria, Nivel, Pergunta, SubFacil } from "@/quiz/types";
import styles from "@/quiz/quiz.module.css";
import { VideoDaPergunta } from "./VideoDaPergunta";

interface Props {
  nivel: Nivel;
  /** o degrau do Fácil que o modo automático pede; sem ele, vale o guardado do tipo, que anda com as respostas */
  facil?: SubFacil;
  categorias: Categoria[];
  titulo: string;
  subtitulo: string;
  poder?: { icone: string; descricao: string; duracao: number };
  onFim: (acertou: boolean) => void;
  seed: number;
  /** instante a partir do qual as alternativas respondem (ver src/games/toques.ts) */
  liberadaEm?: () => number;
  /** moedas e XP ganhos assistindo ao vídeo sorteado ao lado da pergunta */
  aoGanharMoedas?: (ganho: { moedas: number; xp: number }) => void;
  /** a pergunta sorteada e as alternativas na tela (o jogo online as mostra aos eliminados, que palpitam) */
  aoSortear?: (p: Pergunta, opcoes: string[] | null) => void;
  /** algo a mais no cabeçalho (os palpites do jogo online) */
  extra?: ReactNode;
  /** o texto do botão depois da resposta (padrão: "Continuar") */
  rotuloContinuar?: string;
}

/** Pergunta de 2ª fase; ao lado, às vezes (uma em 10), um vídeo do canal que dá moedas. Serve a qualquer jogo. */
export function QuizModal({ nivel, facil, categorias, titulo, subtitulo, poder, onFim, seed, liberadaEm, aoGanharMoedas, aoSortear, extra, rotuloContinuar = "Continuar" }: Props) {
  const pergunta = useMemo<Pergunta>(() => sortearPergunta({ categorias, facil }), [seed]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Fora do modo automático, o degrau do Fácil anda aqui, sem aviso. */
  const terminar = (acertou: boolean) => {
    if (nivel === 1 && !facil && pergunta.formato === "tese" && pergunta.noFacil) anotarNoDegrau(pergunta.categorias[0]!, acertou);
    onFim(acertou);
  };

  return (
    <div className={styles.quizOverlay} role="dialog" aria-modal="true" aria-labelledby="quiz-titulo">
      <div className={styles.quizLayout}>
        <PerguntaCorpo
          pergunta={pergunta}
          nivel={nivel}
          rotuloContinuar={rotuloContinuar}
          aoContinuar={(r) => terminar(r.acertou)}
          liberadaEm={liberadaEm}
          aoOpcoes={aoSortear ? (o) => aoSortear(pergunta, o) : undefined}
          cabecalho={
            <>
              <p className={styles.quizEyebrow}>{subtitulo}</p>
              <h2 id="quiz-titulo" className={styles.quizTitulo}>
                {titulo}
              </h2>
              {poder && (
                <p className={styles.quizPoder}>
                  <img src={poder.icone} alt="" /> {poder.descricao}
                  {poder.duracao > 0 && ` Dura ${poder.duracao} s.`}
                </p>
              )}
              {extra}
            </>
          }
        />
        <div className={styles.quizAd}>
          <VideoDaPergunta seed={seed} aoGanharMoedas={(g) => aoGanharMoedas?.(g)} />
        </div>
      </div>
    </div>
  );
}
