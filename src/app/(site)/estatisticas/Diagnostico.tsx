"use client";

// O diagnóstico em detalhe, em "Meu desempenho": quanto rende cada parte da prova e os assuntos, com os itens que não vieram
// inteiros. O alto da aba (a frase, a nota e o percurso da peça) fica em Painel.tsx e TrilhaDaPeca.tsx. As contas são de
// src/lib/estatisticas/diagnostico.ts.
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { fmtNota } from "@/lib/formato";
import type { AssuntoDiag, Contagem, Diagnostico, ItemFeito, NivelAssunto } from "@/lib/estatisticas/diagnostico";
import { fmtPct } from "@/lib/estatisticas/exames";
import { dica } from "@/lib/estatisticas/rotulos";
import { NOMES_GRUPOS_TESE } from "@/lib/estatisticas/teses";
import type { ExameEstat, GrupoTese } from "@/lib/estatisticas/tipos";
import { Barra, Numeral } from "./Graficos";
import estilos from "./estatisticas.module.css";
import styles from "./diagnostico.module.css";

export type PorId = Map<string, ExameEstat>;
const total = (p: [number, number]) => p[0] + p[1];

const ESTADOS = [
  { id: "inteiro", nome: "ponto inteiro" },
  { id: "parte", nome: "só parte do ponto" },
  { id: "nada", nome: "nenhum ponto" },
] as const;

export const textoContagem = (c: Contagem) =>
  [c.inteiros && `${c.inteiros} ${c.inteiros === 1 ? "inteiro" : "inteiros"}`, c.partes && `${c.partes} em parte`, c.nadas && `${c.nadas} sem ponto`].filter(Boolean).join(" · ");

/** A barra dos itens: inteiros, em parte e sem ponto, sempre nesta ordem (e "sem ponto" riscado, para não depender da cor). */
export function Pilha({ c, rotulo }: { c: Contagem; rotulo: string }) {
  const partes = [
    ["inteiro", c.inteiros],
    ["parte", c.partes],
    ["nada", c.nadas],
  ] as const;
  return (
    <span className={styles.pilha} role="img" aria-label={`${rotulo}: ${textoContagem(c)}`}>
      {partes.map(([id, n]) =>
        n ? <span key={id} data-estado={id} style={{ flexGrow: n }} {...dica(`${n} de ${c.n} (${fmtPct(n / c.n)})`, ESTADOS.find((e) => e.id === id)!.nome)} /> : null,
      )}
    </span>
  );
}

export const LegendaPilha = () => (
  <ul className={styles.legenda} aria-label="Legenda das barras">
    {ESTADOS.map((e) => (
      <li key={e.id}>
        <span data-estado={e.id} aria-hidden /> {e.nome}
      </li>
    ))}
  </ul>
);

/** Os itens que não vieram inteiros: o que a tabela pedia, o que a correção não achou e o link da correção. */
export function ItensPerdidos({ itens, exames, primeiros = 5 }: { itens: ItemFeito[]; exames: PorId; primeiros?: number }) {
  const [todos, setTodos] = useState(false);
  const lista = todos ? itens : itens.slice(0, primeiros);
  return (
    <>
      <ul className={styles.perdidos}>
        {lista.map((i) => {
          const e = exames.get(i.exameId);
          return (
            <li key={`${i.tentativa}:${i.parte}:${i.n}`}>
              <p>{i.descricao.replace(/\s*\(\d,\d+\)/g, "")}</p>
              {i.estado === "parte" && i.faltou.length > 0 && (
                <p className={styles.faltou}>
                  <b>Faltou:</b> {i.faltou.slice(0, 3).join("; ")}
                </p>
              )}
              <p className={styles.origem}>
                {fmtNota(i.o)} de {fmtNota(i.v)} · {e ? <Numeral e={e}>{e.titulo}</Numeral> : i.exameId}
                {i.parte !== "peca" ? `, questão ${i.parte.slice(1)}` : ""} · <Link href={`/simulados/${i.exameId}/resultado/?t=${i.tentativa}`}>Ver a correção</Link>
              </p>
            </li>
          );
        })}
      </ul>
      {itens.length > primeiros && (
        <button type="button" className={estilos.linkBotao} aria-expanded={todos} onClick={() => setTodos((v) => !v)}>
          {todos ? "Mostrar menos" : `Mostrar os ${itens.length}`}
        </button>
      )}
    </>
  );
}

/** Quanto rende cada parte da prova: a peça e as quatro questões. */
export function PartesDaProva({ d }: { d: Diagnostico }) {
  if (!d.provas) return null;
  return (
    <section className={estilos.secao} aria-labelledby="t-pontos">
      <h2 id="t-pontos">A peça e as questões</h2>
      <p className="muted">Quanto cada parte da prova rende, em média, nos simulados do período.</p>
      <ul className={styles.partesProva}>
        {d.partes.map((p) => {
          const f = p.v ? p.o / p.v : 0;
          return (
            <li key={p.id}>
              <span>
                <strong>{p.nome}</strong>
                <small>
                  {fmtNota(p.o / d.provas)} de {fmtNota(p.v / d.provas)} em média
                  {p.brancos ? ` · em branco em ${p.brancos} de ${d.provas}` : ""}
                </small>
              </span>
              <span className={styles.custo}>
                <b data-tom={f >= 0.6 ? "ok" : f < 0.4 ? "bad" : undefined}>{fmtPct(f)}</b>
                <small>dos pontos</small>
              </span>
              <Barra fracao={f} cor="var(--primary)" fina rotulo={`${p.nome}: ${fmtPct(f)} dos pontos`} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const NIVEIS: Record<NivelAssunto, { nome: string; sinal: string }> = {
  forte: { nome: "domina (75% ou mais)", sinal: "✓" },
  medio: { nome: "no caminho", sinal: "~" },
  fraco: { nome: "erra mais do que acerta", sinal: "✗" },
  novo: { nome: "ainda não praticou", sinal: "○" },
};
const NO_COMECO = 12;

/** Os assuntos: o que mais cai e a pessoa menos acerta primeiro; o toque abre as contas e o treino só daquele assunto. */
export function MapaAssuntos({ d, exames, totalExames, comPerguntas }: { d: Diagnostico; exames: PorId; totalExames: number; comPerguntas: Map<string, number> }) {
  const [vista, setVista] = useState<"primeiro" | "todos">("primeiro");
  const [aberto, setAberto] = useState<string | null>(null);
  const praticados = d.assuntos.filter((a) => a.n > 0).length;
  if (!praticados) return null;
  const vistos = d.assuntos.filter((a) => a.caiu > 0 || a.n > 0);
  const primeiro = [...vistos].filter((a) => a.nivel !== "forte").sort((a, b) => b.prioridade - a.prioridade).slice(0, NO_COMECO);
  const grupos: { nome: string | null; lista: AssuntoDiag[] }[] =
    vista === "primeiro"
      ? [{ nome: null, lista: primeiro }]
      : (Object.keys(NOMES_GRUPOS_TESE) as GrupoTese[]).map((g) => ({
          nome: NOMES_GRUPOS_TESE[g],
          lista: vistos.filter((a) => a.grupo === g).sort((a, b) => b.caiu - a.caiu || a.nome.localeCompare(b.nome)),
        }));
  return (
    <section className={estilos.secao} aria-labelledby="t-assuntos">
      <div className={estilos.secaoTopo}>
        <h2 id="t-assuntos">Os assuntos</h2>
        <div className={estilos.segmentado} role="group" aria-label="Quais assuntos mostrar">
          <button type="button" aria-pressed={vista === "primeiro"} onClick={() => setVista("primeiro")}>
            Estude primeiro
          </button>
          <button type="button" aria-pressed={vista === "todos"} onClick={() => setVista("todos")}>
            Todos ({vistos.length})
          </button>
        </div>
      </div>
      <p className="muted">
        {vista === "primeiro"
          ? "O que mais cai na FGV e você menos acerta (ou ainda não praticou), nos simulados e no treino. Toque num assunto para ver o que faltou."
          : `Você já praticou ${praticados} de ${vistos.length} assuntos. Toque num deles para ver o que faltou.`}
      </p>
      <ul className={styles.legenda} aria-label="Legenda dos assuntos">
        {(Object.keys(NIVEIS) as NivelAssunto[]).map((n) => (
          <li key={n}>
            <b data-nivel={n} aria-hidden>
              {NIVEIS[n].sinal}
            </b>{" "}
            {NIVEIS[n].nome}
          </li>
        ))}
      </ul>
      {grupos.map((g) => (
        <div key={g.nome ?? "primeiro"} className={styles.grupo}>
          {g.nome && <h3>{g.nome}</h3>}
          <ul className={styles.assuntos}>
            {g.lista.flatMap((a) => {
              const abertoAqui = aberto === a.id;
              const cartao = (
                <li key={a.id}>
                  <button type="button" className={styles.assunto} aria-expanded={abertoAqui} onClick={() => setAberto(abertoAqui ? null : a.id)}>
                    <b data-nivel={a.nivel} aria-hidden>
                      {NIVEIS[a.nivel].sinal}
                    </b>
                    <span>
                      <strong>{a.nome}</strong>
                      <small>
                        {a.taxa === null ? "sem resposta sua" : `acerto de ${fmtPct(a.taxa)}`} · caiu em {a.caiu} de {totalExames}
                      </small>
                    </span>
                  </button>
                </li>
              );
              return abertoAqui ? [cartao, <DetalheAssunto key={`${a.id}:d`} a={a} exames={exames} perguntas={comPerguntas.get(a.id) ?? 0} totalExames={totalExames} />] : [cartao];
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}

function DetalheAssunto({ a, exames, perguntas, totalExames }: { a: AssuntoDiag; exames: PorId; perguntas: number; totalExames: number }) {
  const respostas = total(a.treino);
  const linhas: ReactNode[] = [];
  if (a.simulados.n) linhas.push(`Nos simulados: ${textoContagem(a.simulados)}`);
  if (respostas) linhas.push(`No treino e nos jogos: ${a.treino[0]} de ${respostas} certas`);
  return (
    <li className={styles.detalheAssunto}>
      <p>
        <strong>{a.nome}.</strong> {linhas.length ? `${linhas.join(". ")}.` : `Apareceu em ${a.caiu} dos ${totalExames} exames da FGV, e você ainda não respondeu nada sobre o assunto.`}
      </p>
      <div className={styles.acoes}>
        {perguntas > 0 && (
          <Link className="btn btn-gold btn-sm" href={`/treino/?assunto=${a.id}`}>
            Treinar {perguntas === 1 ? "a pergunta" : `as ${perguntas} perguntas`} do assunto
          </Link>
        )}
        {a.busca && (
          <Link className="btn btn-ghost btn-sm" href={`/provas/todos/?tipo=gabarito&versao=original&busca=${encodeURIComponent(a.busca)}`}>
            Ler nos gabaritos
          </Link>
        )}
      </div>
      {a.perdidos.length > 0 && <ItensPerdidos itens={a.perdidos} exames={exames} />}
    </li>
  );
}
