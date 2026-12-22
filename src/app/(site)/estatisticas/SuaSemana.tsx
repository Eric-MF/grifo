"use client";

// A semana de estudo, de segunda a domingo: cada dia com as respostas, os acertos e os simulados, e as setas para as
// semanas anteriores. Não depende do período escolhido no alto.
import Link from "next/link";
import { useState } from "react";
import { semanaDe, type Calendario, type DiaCalendario, type ResumoTentativa } from "@/lib/estatisticas/desempenho";
import { fmtPct } from "@/lib/estatisticas/exames";
import { dica } from "@/lib/estatisticas/rotulos";
import { fmtNota } from "@/lib/formato";
import estilos from "./estatisticas.module.css";
import styles from "./painel.module.css";

const NOMES = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
const plural = (n: number, um: string, varios: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;
const curta = (dia: string) => new Date(`${dia}T12:00:00`).toLocaleDateString("pt-BR", { day: "numeric", month: "short" }).replace(".", "");

function LinhaDeHoje({ d }: { d: DiaCalendario }) {
  return (
    <p className={styles.linhaHoje}>
      <b>Hoje:</b>{" "}
      {d.respostas > 0 ? `${plural(d.respostas, "resposta", "respostas")}, ${fmtPct(d.acertos / d.respostas)} certas` : d.simulados > 0 ? plural(d.simulados, "simulado", "simulados") : "nada ainda"}.{" "}
      {!d.respostas && !d.simulados && <Link href="/treino/">Treinar →</Link>}
    </p>
  );
}

export function SuaSemana({ cal, notas }: { cal: Calendario; notas: Map<string, ResumoTentativa> }) {
  const [recuo, setRecuo] = useState(0);
  const dias = semanaDe(cal, recuo);
  const soma = (f: (d: DiaCalendario) => number) => dias.reduce((s, d) => s + f(d), 0);
  const respostas = soma((d) => d.respostas);
  const simulados = soma((d) => d.simulados);
  const ultima = cal.semanas.length - 2;
  return (
    <section className={estilos.secao} aria-labelledby="t-semana">
      <div className={styles.semanaTopo}>
        <h2 id="t-semana">Sua semana</h2>
        <div className={styles.semanaSetas} role="group" aria-label="Trocar a semana">
          <button type="button" aria-label="Semana anterior" disabled={recuo >= ultima} onClick={() => setRecuo((r) => r + 1)}>
            ‹
          </button>
          <span aria-live="polite">{recuo === 0 ? "esta semana" : `${curta(dias[0]!.dia)} a ${curta(dias[6]!.dia)}`}</span>
          <button type="button" aria-label="Semana seguinte" disabled={recuo === 0} onClick={() => setRecuo((r) => r - 1)}>
            ›
          </button>
        </div>
        <p className={styles.semanaConta}>
          {recuo === 0 && cal.sequenciaAtual > 0 && (
            <span>
              <b>{plural(cal.sequenciaAtual, "dia", "dias")}</b> {cal.sequenciaAtual === 1 ? "de estudo" : "seguidos"}
            </span>
          )}
          <span>
            <b>{respostas.toLocaleString("pt-BR")}</b> {respostas === 1 ? "resposta" : "respostas"}
          </span>
          {respostas > 0 && (
            <span>
              <b>{fmtPct(soma((d) => d.acertos) / respostas)}</b> de acerto
            </span>
          )}
          {simulados > 0 && (
            <span>
              <b>{simulados}</b> {simulados === 1 ? "simulado" : "simulados"}
            </span>
          )}
        </p>
      </div>
      <ol className={styles.semana}>
        {dias.map((d, i) => {
          const hoje = d.dia === cal.hoje;
          const estudou = d.respostas > 0 || d.simulados > 0;
          const estado = hoje ? "Hoje" : d.futuro ? "A seguir" : estudou ? "Estudou" : "Sem estudo";
          const provas = d.tentativas.map((id) => notas.get(id)).filter((t): t is ResumoTentativa => !!t);
          const linhas = [
            d.respostas > 0 && `${plural(d.respostas, "resposta", "respostas")}, ${fmtPct(d.acertos / d.respostas)} certas`,
            d.simulados > 0 && (provas.length ? `Simulado: ${provas.map((t) => fmtNota(t.total)).join(" e ")}` : plural(d.simulados, "simulado", "simulados")),
            hoje && !estudou && "Nada ainda",
          ].filter((x): x is string => !!x);
          return (
            <li key={d.dia} data-estado={hoje ? "hoje" : d.futuro ? "futuro" : estudou ? "ok" : "nada"} aria-current={hoje ? "date" : undefined} {...dica(`${NOMES[i]}, ${curta(d.dia)}`, estado === "Hoje" ? null : estado, ...linhas)}>
              <span className={styles.diaNome}>
                <span>{NOMES[i]}</span>
                <span aria-hidden>{NOMES[i]!.slice(0, 3)}</span>
              </span>
              <strong>{Number(d.dia.slice(8))}</strong>
              <span className={styles.diaEstado}>
                {estudou && (
                  <span className={styles.diaSinal} aria-hidden>
                    ✓
                  </span>
                )}
                <span>{estado}</span>
              </span>
              <span className={styles.diaTexto}>
                {linhas.map((l) => (
                  <span key={l}>{l}</span>
                ))}
                {hoje && !estudou && <Link href="/treino/">Treinar →</Link>}
              </span>
              <span className={styles.diaBarra} aria-hidden>
                {d.respostas > 0 && <span style={{ width: `${(d.acertos / d.respostas) * 100}%` }} />}
              </span>
            </li>
          );
        })}
      </ol>
      {/* no celular, os dias encolhem para o número e o sinal: o de hoje vai por extenso */}
      {recuo === 0 && <LinhaDeHoje d={dias.find((d) => d.dia === cal.hoje)!} />}
    </section>
  );
}
