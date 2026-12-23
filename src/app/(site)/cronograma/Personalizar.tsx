"use client";

// A configuração do cronograma: a prova, o tempo de cada dia da semana, os materiais, as peças e as folgas. O resumo
// embaixo mostra o plano que sairia, antes de aplicar.
import { useMemo, useState, type FormEvent } from "react";
import { DIAS_CURTOS, DIAS_LONGOS, difDias, diaMes, duracao, ehDia, porExtenso, somarDias } from "@/lib/cronograma/datas";
import { NOME_CERTEZA } from "@/lib/cronograma/exames";
import { DIA_DE_SIMULADO, folgasDoPeriodo, recalcular } from "@/lib/cronograma/plano";
import { minutosPorSemana } from "@/lib/cronograma/resumo";
import { MATERIAIS, type Config, type DadosCronograma } from "@/lib/cronograma/tipos";
import styles from "./cronograma.module.css";
import { Icone } from "./icones";
import type { EstadoCronograma } from "./usarCronograma";

const TEMPOS = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 480];
const RITMOS: { nome: string; minutos: number[] }[] = [
  { nome: "Leve: 1h por dia", minutos: [60, 60, 60, 60, 60, 60, 0] },
  { nome: "Médio: 2h por dia e o sábado", minutos: [120, 120, 120, 120, 120, 300, 0] },
  { nome: "Só no fim de semana", minutos: [0, 0, 0, 0, 0, 300, 300] },
  { nome: "Forte: 4h por dia", minutos: [240, 240, 240, 240, 240, 300, 120] },
];

interface Props {
  d: DadosCronograma;
  estado: EstadoCronograma;
  onAplicar: (c: Config) => void;
  onFechar: () => void;
  onApagar: () => void;
}

export function Personalizar({ d, estado, onAplicar, onFechar, onApagar }: Props) {
  const { crono, hoje, salvo, perfil, proximos } = estado;
  const [c, setC] = useState<Config>(crono.config);
  const [folga, setFolga] = useState("");
  const [confirmar, setConfirmar] = useState(false);
  const mexer = (x: Partial<Config>) => setC((a) => ({ ...a, ...x }));
  // a prova nova traz as folgas de Natal e Ano-Novo do período dela, sem perder as da pessoa
  const escolherProva = (prova: string, exame: number | null) => mexer({ prova, exame, folgas: [...new Set([...c.folgas, ...folgasDoPeriodo(maisCedo(hoje, c.inicio), prova)])].sort() });

  const dias = ehDia(c.prova) ? difDias(hoje, c.prova) : 0;
  const erro = !ehDia(c.prova) || dias < 1 ? "Escolha um dia de prova depois de hoje." : !ehDia(c.inicio) || c.inicio >= c.prova ? "O começo precisa ser antes da prova." : !minutosPorSemana(c.minutos) ? "Marque algum tempo em pelo menos um dia." : null;
  const previa = useMemo(() => (erro ? null : recalcular(d, crono, perfil, hoje, c).crono.atividades.filter((a) => a.dia >= hoje)), [erro, d, crono, perfil, hoje, c]);
  const conta = (t: string) => new Set((previa ?? []).filter((a) => a.tipo === t).map((a) => a.id.replace(/:[ab]$/, ""))).size;
  const outra = !proximos.some((e) => e.numero === c.exame && e.segundaFase === c.prova);
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!erro) onAplicar(c);
  };

  return (
    <form className={styles.personalizar} onSubmit={enviar} aria-labelledby="personalizar-titulo">
      <h2 id="personalizar-titulo">{salvo ? "Personalizar" : "Monte o seu cronograma"}</h2>

      <fieldset className={styles.provas}>
        <legend>Qual é a sua prova?</legend>
        {proximos
          .filter((e) => e.segundaFase > hoje)
          .map((e) => (
            <label key={e.numero} data-ligado={(!outra && c.exame === e.numero) || undefined}>
              <input type="radio" name="prova" checked={!outra && c.exame === e.numero} onChange={() => escolherProva(e.segundaFase, e.numero)} />
              <b>{e.numero}º Exame</b>
              <span>{porExtenso(e.segundaFase)}</span>
              <small>{NOME_CERTEZA[e.certeza]}</small>
            </label>
          ))}
        <label data-ligado={outra || undefined}>
          <input type="radio" name="prova" checked={outra} onChange={() => escolherProva(c.prova, null)} />
          <b>Outro dia</b>
          <input type="date" aria-label="Dia da prova" value={c.prova} min={somarDias(hoje, 1)} max={somarDias(hoje, 730)} onChange={(e) => mexer({ prova: e.target.value, exame: null })} onFocus={() => !outra && mexer({ exame: null })} />
        </label>
      </fieldset>

      <fieldset>
        <legend>Quanto tempo você tem em cada dia?</legend>
        <div className={styles.ritmos}>
          {RITMOS.map((r) => (
            <button key={r.nome} type="button" className={styles.pilula} aria-pressed={r.minutos.every((m, i) => m === c.minutos[i])} onClick={() => mexer({ minutos: r.minutos })}>
              {r.nome}
            </button>
          ))}
        </div>
        <div className={styles.tempos}>
          {DIAS_CURTOS.map((n, i) => (
            <label key={n} data-zero={!c.minutos[i] || undefined}>
              <span>{n}</span>
              <select aria-label={DIAS_LONGOS[i]} value={c.minutos[i]} onChange={(e) => mexer({ minutos: c.minutos.map((m, k) => (k === i ? Number(e.target.value) : m)) })}>
                {[...new Set([...TEMPOS, c.minutos[i]!])].sort((a, b) => a - b).map((t) => (
                  <option key={t} value={t}>
                    {t ? duracao(t) : "Folga"}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        {c.materiais.simulado && !c.minutos.some((m) => m >= DIA_DE_SIMULADO) && <p className={styles.nota}>Sem um dia de 4 horas, não há simulado inteiro: a peça e as questões de cada exame ficam em dias seguidos.</p>}
      </fieldset>

      <fieldset>
        <legend>Com o que você quer estudar?</legend>
        <div className={styles.materiais}>
          {MATERIAIS.map((m) => (
            <label key={m.id}>
              <input type="checkbox" checked={c.materiais[m.id]} onChange={(e) => mexer({ materiais: { ...c.materiais, [m.id]: e.target.checked } })} />
              <Icone nome={m.id} />
              <span>
                <b>{m.nome}</b>
                <small>{m.oque}</small>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>Quais peças entram?</legend>
        <div className={styles.filtros}>
          {d.pecas.map((p) => (
            <button key={p.tipo} type="button" className={styles.pilula} data-peca={p.tipo} aria-pressed={c.pecas.includes(p.tipo)} onClick={() => mexer({ pecas: d.pecas.map((x) => x.tipo).filter((t) => (t === p.tipo ? !c.pecas.includes(t) : c.pecas.includes(t))) })}>
              <i aria-hidden />
              {p.nome} <small>{p.vezes}×</small>
            </button>
          ))}
        </div>
        <p className={styles.nota}>O número é quantas vezes a FGV já cobrou a peça. As mais cobradas e as que você mais erra aparecem mais.</p>
      </fieldset>

      <fieldset className={styles.folgas}>
        <legend>Começo e folgas</legend>
        <label>
          Começar em
          <input type="date" value={c.inicio} min={salvo ? undefined : hoje} max={ehDia(c.prova) ? somarDias(c.prova, -1) : undefined} onChange={(e) => mexer({ inicio: e.target.value })} />
        </label>
        <label>
          Dia de folga
          <span>
            <input type="date" value={folga} min={hoje} max={ehDia(c.prova) ? somarDias(c.prova, -1) : undefined} onChange={(e) => setFolga(e.target.value)} />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={!ehDia(folga) || c.folgas.includes(folga)}
              onClick={() => {
                mexer({ folgas: [...c.folgas, folga].sort() });
                setFolga("");
              }}
            >
              Marcar
            </button>
          </span>
        </label>
        <ul>
          {c.folgas
            .filter((x) => x >= hoje && x < c.prova)
            .map((x) => (
              <li key={x}>
                {diaMes(x)}
                <button type="button" aria-label={`Tirar a folga de ${porExtenso(x, false)}`} onClick={() => mexer({ folgas: c.folgas.filter((y) => y !== x) })}>
                  ×
                </button>
              </li>
            ))}
        </ul>
      </fieldset>

      <div className={styles.aplicar}>
        <p role="status">
          {erro ?? (
            <>
              <b>{duracao(minutosPorSemana(c.minutos))}</b> por semana em {dias} {dias === 1 ? "dia" : "dias"}: <b>{conta("peca")}</b> peças, <b>{conta("simulado")}</b> simulados e <b>{conta("lei")}</b> leituras.
            </>
          )}
        </p>
        <button type="submit" className="btn btn-primary" disabled={!!erro}>
          {salvo ? "Aplicar e recalcular" : "Começar este cronograma"}
        </button>
        {salvo && (
          <>
            <button type="button" className="btn btn-ghost" onClick={onFechar}>
              Cancelar
            </button>
            <button type="button" className={styles.tirar} onClick={() => (confirmar ? onApagar() : setConfirmar(true))} onBlur={() => setConfirmar(false)}>
              {confirmar ? "Apagar mesmo?" : "Apagar o cronograma"}
            </button>
          </>
        )}
      </div>
    </form>
  );
}

const maisCedo = (a: string, b: string) => (a < b ? a : b);
