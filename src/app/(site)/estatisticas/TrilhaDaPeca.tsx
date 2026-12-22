"use client";

// A peça do começo ao fim: as oito partes ligadas, cada uma com quanto vem inteira. O toque abre a parte embaixo, com a
// barra dos itens, o que fazer, quanto ela custa, os últimos itens que faltaram e o treino só dela.
import Link from "next/link";
import type { CSSProperties } from "react";
import { acaoDoTema, MINIMO, type Diagnostico, type TemaDiag } from "@/lib/estatisticas/diagnostico";
import { fmtPct } from "@/lib/estatisticas/exames";
import { dica } from "@/lib/estatisticas/rotulos";
import { infoTema, type TemaPeca } from "@/lib/estatisticas/temas";
import { fmtNota } from "@/lib/formato";
import { ItensPerdidos, LegendaPilha, Pilha, textoContagem, type PorId } from "./Diagnostico";
import { Barra } from "./Graficos";
import estilos from "./estatisticas.module.css";
import diag from "./diagnostico.module.css";
import styles from "./painel.module.css";

/** O nome curto, para caber embaixo do nó. */
const CURTO: Partial<Record<TemaPeca, string>> = { cabimento: "Cabimento", prazo: "Prazo", principal: "Tese principal" };
const respostas = (t: TemaDiag) => t.treino[0] + t.treino[1];
/** Quanto da parte vem certo: os itens inteiros dos simulados ou, sem eles, as respostas do treino. */
const taxa = (t: TemaDiag) => (t.n > 0 ? t.inteiros / t.n : t.treino[0] / respostas(t));
const estadoDe = (t: TemaDiag) => (taxa(t) >= 0.75 ? "ok" : taxa(t) >= 0.5 ? "warn" : "bad");
const pouco = (t: TemaDiag) => (t.n || respostas(t)) < MINIMO;

/** A parte aberta no começo: a que mais tira pontos ou, só com o treino, a de menor acerto. */
export const parteFraca = (d: Diagnostico): TemaPeca | null => [...d.temas].sort((a, b) => b.perdido - a.perdido || taxa(a) - taxa(b))[0]?.id ?? null;

export function TrilhaDaPeca({ d, exames, aberta, aoAbrir }: { d: Diagnostico; exames: PorId; aberta: TemaPeca | null; aoAbrir: (t: TemaPeca) => void }) {
  if (!d.temas.length) return null;
  const sel = d.temas.find((t) => t.id === aberta) ?? d.temas.find((t) => t.id === parteFraca(d))!;
  const comSimulado = d.temas.some((t) => t.n > 0);
  return (
    <section className={estilos.secao} aria-labelledby="t-partes" id="percurso">
      <h2 id="t-partes">A sua peça, do começo ao fim</h2>
      <p className="muted">
        {comSimulado
          ? "Quanto vem inteiro em cada parte, pela tabela de pontos da FGV (a divisão é feita pelo texto do item, então é aproximada). Toque numa parte para ver o que faltou."
          : "Por enquanto, só as respostas de “Por dentro da peça”, no treino e nos jogos. Toque numa parte para ver as contas."}
      </p>
      <div className={styles.trilha}>
        <div className={styles.nos} style={{ "--n": d.temas.length } as CSSProperties} role="group" aria-label="Partes da peça">
          {d.temas.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={t.id === sel.id}
              aria-controls="parte-aberta"
              data-estado={estadoDe(t)}
              data-pouco={pouco(t) || undefined}
              onClick={() => aoAbrir(t.id)}
              {...dica(infoTema(t.id).nome, infoTema(t.id).oque, pouco(t) && "Ainda é pouca coisa para dizer")}
            >
              <span className={styles.no}>{fmtPct(taxa(t))}</span>
              <span className={styles.noNome}>{CURTO[t.id] ?? infoTema(t.id).nome}</span>
              <span className={styles.noCusto}>{t.n === 0 ? "só no treino" : t.perdido >= 0.005 ? `−${fmtNota(t.perdido)}` : "sem perda"}</span>
            </button>
          ))}
        </div>
        <Parte key={sel.id} t={sel} exames={exames} />
      </div>
    </section>
  );
}

function Parte({ t, exames }: { t: TemaDiag; exames: PorId }) {
  const info = infoTema(t.id);
  const acao = acaoDoTema(t.id);
  const n = respostas(t);
  return (
    <div className={styles.parte} id="parte-aberta">
      <div className={styles.parteConta}>
        <h3>{info.nome}</h3>
        <p>{info.dica}</p>
        {t.n > 0 && (
          <>
            <Pilha c={t} rotulo={info.nome} />
            <span className={diag.conta}>
              {textoContagem(t)}
              {t.tendencia !== null && Math.abs(t.tendencia) >= 0.05 && (
                <span data-tom={t.tendencia > 0 ? "ok" : "bad"} {...dica(t.tendencia > 0 ? "Melhorando" : "Piorando", "Os simulados mais novos contra os mais antigos do período")}>
                  {t.tendencia > 0 ? "▲ subindo" : "▼ caindo"}
                </span>
              )}
            </span>
            <LegendaPilha />
          </>
        )}
        {n > 0 && (
          <span className={estilos.treinoCelula}>
            <Barra fracao={t.treino[0] / n} cor="var(--ok)" fina rotulo={`Treino: ${t.treino[0]} certas em ${n}`} />
            treino: {t.treino[0]} de {n}
          </span>
        )}
      </div>
      <div className={styles.parteFalta}>
        <div className={styles.parteTopo}>
          {t.n > 0 && (
            <span className={styles.parteCusto}>
              {t.perdido >= 0.005 ? (
                <>
                  <b>−{fmtNota(t.perdido)}</b> por prova
                </>
              ) : (
                "Nada perdido aqui"
              )}
            </span>
          )}
          <Link className="btn btn-primary btn-sm" href={acao.href}>
            {acao.texto}
          </Link>
        </div>
        {t.perdidos.length > 0 && (
          <>
            <h4>O que faltou por último</h4>
            <ItensPerdidos itens={t.perdidos} exames={exames} primeiros={2} />
          </>
        )}
      </div>
    </div>
  );
}
