"use client";

// O alto de "Meu desempenho": a frase do diagnóstico ao lado da nota, com o "E se você…" (cada motivo de perda ligado
// soma os pontos dele à média), e o que estudar primeiro. As contas são de src/lib/estatisticas/diagnostico.ts.
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { NOTA_CORTE } from "@/lib/correcao/grader";
import type { ResumoSimulados } from "@/lib/estatisticas/desempenho";
import { prioridades, type Causa, type Diagnostico, type Frase } from "@/lib/estatisticas/diagnostico";
import { fmtPct } from "@/lib/estatisticas/exames";
import { fmtNota } from "@/lib/formato";
import estilos from "./estatisticas.module.css";
import styles from "./painel.module.css";

/** O motivo da perda, dito como o que fazer. */
const MOTIVOS: Record<Causa, { nome: string; conta: (n: string) => string }> = {
  ausente: { nome: "Tocar em todos os itens", conta: (n) => `${n} que não apareceram na resposta` },
  branco: { nome: "Não deixar nada em branco", conta: (n) => `${n} de peça ou questão sem resposta` },
  artigo: { nome: "Citar sempre o artigo", conta: (n) => `${n} sem o dispositivo, ou com o errado` },
  incompleto: { nome: "Completar a explicação", conta: (n) => `${n} com a tese pela metade` },
};
const itens = (n: number) => `${n} ${n === 1 ? "item" : "itens"}`;

const RAIO = 88;
const VOLTA = 2 * Math.PI * RAIO;

/** O anel de 0 a 1: o de hoje e, por baixo dele, o que se ganharia; `corte` é um traço no lugar da aprovação. */
function Anel({ hoje, depois, corte, rotulo, children }: { hoje: number; depois?: number; corte?: number; rotulo: string; children: ReactNode }) {
  const arco = (f: number) => ({ strokeDasharray: VOLTA, strokeDashoffset: VOLTA * (1 - Math.min(1, Math.max(0, f))) });
  return (
    <div className={styles.anel}>
      <svg viewBox="0 0 208 208" role="img" aria-label={rotulo}>
        <circle cx="104" cy="104" r={RAIO} data-parte="fundo" />
        {depois !== undefined && <circle cx="104" cy="104" r={RAIO} data-parte="ganho" style={arco(depois)} transform="rotate(-90 104 104)" />}
        <circle cx="104" cy="104" r={RAIO} data-parte="hoje" style={arco(hoje)} transform="rotate(-90 104 104)" />
        {corte !== undefined && <line x1="104" y1="4" x2="104" y2="28" transform={`rotate(${corte * 360} 104 104)`} />}
      </svg>
      <div className={styles.anelTexto}>{children}</div>
    </div>
  );
}

/** A nota de hoje e a que ela seria com os motivos ligados. Os motivos não se sobrepõem: a soma é exata, na média. */
function ESeVoce({ d, sim }: { d: Diagnostico; sim: ResumoSimulados }) {
  const [ligados, setLigados] = useState<Causa[]>([]);
  const media = d.media!;
  const motivos = d.causas.filter((c) => c.perdido >= 0.005).sort((a, b) => b.perdido - a.perdido);
  const nota = Math.min(10, media + motivos.filter((c) => ligados.includes(c.id)).reduce((s, c) => s + c.perdido, 0));
  const mexeu = ligados.length > 0;
  return (
    <div className={styles.nota}>
      <Anel
        hoje={media / 10}
        depois={nota / 10}
        corte={NOTA_CORTE / 10}
        rotulo={`Sua média é ${fmtNota(media)} de 10${mexeu ? `; na simulação, ela iria a ${fmtNota(nota)}` : ""}. A aprovação é com ${fmtNota(NOTA_CORTE)}.`}
      >
        <strong data-estado={nota >= NOTA_CORTE ? "ok" : undefined}>{fmtNota(nota)}</strong>
        <span>{mexeu ? `hoje: ${fmtNota(media)}` : "sua média"}</span>
      </Anel>
      <div className={styles.ese}>
        {motivos.length > 0 ? (
          <>
            <h3 id="t-ese">E se você…</h3>
            <div role="group" aria-labelledby="t-ese">
              {motivos.map((c) => {
                const on = ligados.includes(c.id);
                return (
                  <button key={c.id} type="button" className={styles.motivo} aria-pressed={on} onClick={() => setLigados(on ? ligados.filter((x) => x !== c.id) : [...ligados, c.id])}>
                    <span className={styles.caixa} aria-hidden>
                      {on ? "✓" : ""}
                    </span>
                    <span>
                      <strong>{MOTIVOS[c.id].nome}</strong>
                      <small>{MOTIVOS[c.id].conta(itens(c.itens))}</small>
                    </span>
                    <b>+{fmtNota(c.perdido)}</b>
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <p>Nenhum ponto perdido nos simulados do período.</p>
        )}
      </div>
      <p className={styles.rodape} aria-live="polite">
        {mexeu
          ? `Com os pontos inteiros ${ligados.length === 1 ? "desse motivo" : "desses motivos"}, a média ${nota >= NOTA_CORTE ? (media >= NOTA_CORTE ? "subiria" : "passaria do corte") : "ainda ficaria abaixo do corte"}: ${fmtNota(nota)}.`
          : `${sim.n} ${sim.n === 1 ? "simulado" : "simulados"}, ${sim.aprovados} com aprovação (${fmtNota(NOTA_CORTE)} ou mais)${
              sim.tendencia === null ? "" : `. Os 3 últimos ${sim.tendencia >= 0 ? "subiram" : "caíram"} ${fmtNota(Math.abs(sim.tendencia))}`
            }.`}
      </p>
    </div>
  );
}

/** `aoVerPercurso` leva ao percurso da peça, na parte que mais tira pontos. */
export function Painel({
  d,
  frase,
  sim,
  treino,
  totalExames,
  aoVerPercurso,
}: {
  d: Diagnostico;
  frase: Frase | null;
  sim: ResumoSimulados;
  treino: { a: number; e: number };
  totalExames: number;
  aoVerPercurso: () => void;
}) {
  const lista = prioridades(d, totalExames);
  // o botão é o do que a frase diz; a lista inteira vem em "Estude primeiro"
  const primeira = lista.find((p) => p.id === `tema:${frase?.fraca}`) ?? lista[0];
  const respostas = treino.a + treino.e;
  const cedo = !frase && !primeira;
  return (
    <section className={styles.painel} aria-labelledby="t-diagnostico">
      <div className={styles.dito}>
        <span className={estilos.kpiRotulo}>Seu diagnóstico</span>
        <h2 id="t-diagnostico" className={styles.frase}>
          {frase
            ? frase.trechos.map((t, i) =>
                t.tom ? (
                  <strong key={i} data-tom={t.tom}>
                    {t.texto}
                  </strong>
                ) : (
                  <span key={i}>{t.texto}</span>
                ),
              )
            : cedo
              ? "Ainda é cedo para dizer onde você perde pontos."
              : "Por onde começar"}
        </h2>
        <p className={styles.base}>
          {frase
            ? frase.base
            : cedo
              ? "Com um simulado corrigido, ou umas 10 perguntas de “Por dentro da peça”, esta parte mostra o que você acerta, o que esquece e o que estudar primeiro."
              : primeira!.texto}
        </p>
        <div className={styles.acoes}>
          {primeira ? (
            <Link className="btn btn-gold" href={primeira.acao.href}>
              {primeira.acao.texto}
            </Link>
          ) : (
            <Link className="btn btn-gold" href="/simulados/">
              Fazer um simulado
            </Link>
          )}
          {cedo ? (
            <Link className="btn btn-ghost" href="/treino/?tipo=peca-detalhe">
              Treinar por dentro da peça
            </Link>
          ) : (
            d.temas.some((t) => t.perdidos.length > 0) && (
              <button type="button" className="btn btn-ghost" onClick={aoVerPercurso}>
                Ver o que faltou
              </button>
            )
          )}
        </div>
      </div>
      {d.media !== null ? (
        <ESeVoce d={d} sim={sim} />
      ) : (
        <div className={styles.nota}>
          <Anel hoje={respostas ? treino.a / respostas : 0} rotulo={respostas ? `${fmtPct(treino.a / respostas)} de acerto em ${respostas} respostas` : "Sem respostas no período"}>
            <strong>{respostas ? fmtPct(treino.a / respostas) : "—"}</strong>
            <span>{respostas ? "de acerto" : "sem respostas"}</span>
          </Anel>
          <div className={styles.ese}>
            <h3>A sua nota vem aqui</h3>
            <p>
              {respostas ? `Por enquanto, o acerto de ${respostas.toLocaleString("pt-BR")} respostas do treino e dos jogos. ` : ""}Com um simulado corrigido, entram a nota, o corte e o que
              mais tira pontos dela.
            </p>
            <Link href="/simulados/">Fazer um simulado →</Link>
          </div>
        </div>
      )}
    </section>
  );
}

/** O que estudar primeiro, do que mais tira pontos para o que menos tira. */
export function EstudePrimeiro({ d, totalExames }: { d: Diagnostico; totalExames: number }) {
  const [todas, setTodas] = useState(false);
  const lista = prioridades(d, totalExames);
  if (!lista.length) return null;
  return (
    <section className={estilos.secao} aria-labelledby="t-primeiro">
      <div className={estilos.secaoTopo}>
        <h2 id="t-primeiro">Estude primeiro</h2>
        {lista.length > 3 && (
          <button type="button" className={estilos.linkBotao} aria-expanded={todas} onClick={() => setTodas((v) => !v)}>
            {todas ? "Mostrar só os três primeiros" : `Mostrar mais ${lista.length - 3}`}
          </button>
        )}
      </div>
      <ol className={styles.prioridades}>
        {(todas ? lista : lista.slice(0, 3)).map((p, i) => (
          <li key={p.id}>
            <span className={styles.prioTopo}>
              <span aria-hidden>{i + 1}</span>
              {p.perdido ? (
                <span>
                  <b>−{fmtNota(p.perdido)}</b> por prova
                </span>
              ) : null}
            </span>
            <strong>{p.titulo}</strong>
            <p>{p.texto}</p>
            <Link href={p.acao.href}>{p.acao.texto} →</Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
