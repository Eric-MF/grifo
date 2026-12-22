"use client";

// Recordes e badges: as melhores marcas em cartões e doze medalhas de cinco níveis, com o que falta para o próximo. Os
// níveis são de src/lib/estatisticas/badges.ts; aqui, o desenho e o que o navegador guarda quando um nível sobe.
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { formatarMoedas, formatarXp } from "@/games/contadores";
import { acertosSeguidos, enderecoDaSessao, maximoDaChave, ordemDasChaves, rotuloDaChave } from "@/quiz/recordes";
import { BADGES, CHAVE_BADGES, maisPerto, medidaDoBadge, montarBadges, NOME_BADGE, type Badge, type IdBadge, type NivelBadge, type ValoresBadges } from "@/lib/estatisticas/badges";
import { MINIMO, type Diagnostico } from "@/lib/estatisticas/diagnostico";
import type { Calendario } from "@/lib/estatisticas/desempenho";
import type { ExameEstat } from "@/lib/estatisticas/tipos";
import { fmtNota } from "@/lib/formato";
import { gravarJSON } from "@/lib/storage";
import type { DadosPessoais } from "./dadosPessoais";
import { Numeral } from "./Graficos";
import estilos from "./estatisticas.module.css";
import styles from "./badges.module.css";

const num = (n: number) => n.toLocaleString("pt-BR");
const data = (ms: number) => new Date(ms).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });

/** Os desenhos do meio da medalha, numa grade de 24. */
const ICONES: Record<IdBadge, string> = {
  "em-dia": "M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-5 1-9z",
  "nota-alta": "M12 4l2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8z",
  "sem-errar": "M12 3a9 9 0 1 0 9 9M12 8a4 4 0 1 0 4 4M12 12l8-8M17 4v3h3",
  "mao-na-massa": "M5 19l3-1L19 7l-2-2L6 16zM14 8l2 2M5 19h14",
  "prova-completa": "M6 3h9l3 3v15H6zM9 9h6M9 13h6M9 17h4",
  "na-nota": "M12 3l7 3v6c0 5-3 7-7 9-4-2-7-4-7-9V6zM9 12l2 2 4-4",
  "peca-dominada": "M5 12h4M15 12h4M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0M3 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M19 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0",
  "assuntos-na-mao": "M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2zM9 4v14M15 6v14",
  "peca-forte": "M12 4v16M8 20h8M5 7h14M5 7l-3 6h6zM19 7l-3 6h6z",
  "pontos-num-treino": "M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8",
  "leitor-da-lei": "M12 6c-2-2-5-2-8-2v14c3 0 6 0 8 2 2-2 5-2 8-2V4c-3 0-6 0-8 2zM12 6v14",
  "nos-jogos": "M7 8h10a4 4 0 0 1 4 4v2a3 3 0 0 1-5 2l-1-1H9l-1 1a3 3 0 0 1-5-2v-2a4 4 0 0 1 4-4zM8 11v3M6.5 12.5h3M16 12v1",
};
/** A borda recortada do selo: 24 pontas em volta de um círculo. */
const SELO =
  Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * 2 * Math.PI;
    const r = i % 2 ? 44 : 48;
    return `${i ? "L" : "M"}${(50 + r * Math.cos(a)).toFixed(1)} ${(50 + r * Math.sin(a)).toFixed(1)}`;
  }).join("") + "z";

function Medalha({ id, nivel, pequena }: { id: IdBadge; nivel: NivelBadge; pequena?: boolean }) {
  return (
    <svg className={styles.medalha} data-nivel={nivel} data-pequena={pequena || undefined} viewBox="0 0 100 100" aria-hidden>
      <path d={SELO} data-parte="selo" />
      <circle cx="50" cy="50" r="35" data-parte="dentro" />
      <circle cx="50" cy="50" r="31" data-parte="fio" />
      <path d={ICONES[id]} transform="translate(29 29) scale(1.75)" data-parte="icone" />
    </svg>
  );
}

type Filtro = "todos" | "conquistados" | "quase";
const FILTROS: { id: Filtro; nome: string }[] = [
  { id: "todos", nome: "Todos" },
  { id: "conquistados", nome: "Conquistados" },
  { id: "quase", nome: "Quase lá" },
];
const QUASE = 0.6;

/** De onde sai o valor de cada badge. `d` é o diagnóstico de tudo, sem o período escolhido no alto. */
function valoresDe(p: DadosPessoais, d: Diagnostico, cal: Calendario): ValoresBadges {
  const feitos = [...p.melhores.values()];
  const soma = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
  const maior = (xs: number[]) => Math.max(0, ...xs);
  return {
    "em-dia": { melhor: cal.maiorSequencia, agora: cal.sequenciaAtual },
    "nota-alta": maior(p.tentativas.map((t) => t.total)),
    "sem-errar": { melhor: p.recordesTreino.sequencia?.seguidos ?? 0, agora: p.acertosSeguidos },
    "mao-na-massa": soma(Object.values(p.atividade.dias).map((x) => x.a + x.e)),
    "prova-completa": feitos.length,
    "na-nota": feitos.filter((t) => t.aprovado).length,
    "peca-dominada": d.temas.filter((t) => t.n >= MINIMO && t.inteiros / t.n >= 0.75).length,
    "assuntos-na-mao": d.assuntos.filter((a) => a.n >= MINIMO && a.nivel === "forte").length,
    "peca-forte": maior(p.tentativas.filter((t) => !t.pecaInadequada).map((t) => t.peca.o)),
    "pontos-num-treino": maior(Object.values(p.recordesTreino.modos).map((r) => r.pontos)),
    "leitor-da-lei": soma(Object.values(p.leitura).map((l) => l.n)),
    "nos-jogos": soma(p.jogos.map((j) => j.xp)),
  };
}

export function RecordesEBadges({ pessoais, d, cal, exames }: { pessoais: DadosPessoais; d: Diagnostico; cal: Calendario; exames: Map<string, ExameEstat> }) {
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [aberto, setAberto] = useState<IdBadge | null>(null);
  const { badges, mudou } = montarBadges(valoresDe(pessoais, d, cal), pessoais.badges, pessoais.agora);
  const gravar = mudou && JSON.stringify(mudou);
  useEffect(() => {
    if (gravar) gravarJSON(CHAVE_BADGES, JSON.parse(gravar));
  }, [gravar]);

  const ganhos = badges.filter((b) => b.nivel > 0).length;
  const perto = maisPerto(badges);
  const quase = (b: Badge) => b.nivel < 5 && b.progresso >= QUASE;
  const lista =
    filtro === "conquistados" ? badges.filter((b) => b.nivel > 0).sort((a, b) => b.nivel - a.nivel) : filtro === "quase" ? badges.filter(quase).sort((a, b) => b.progresso - a.progresso) : badges;
  return (
    <section className={estilos.secao} aria-labelledby="t-recordes">
      <div className={estilos.secaoTopo}>
        <h2 id="t-recordes">Recordes e badges</h2>
        <div className={estilos.segmentado} role="group" aria-label="Quais badges mostrar">
          {FILTROS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>
              {f.nome}
            </button>
          ))}
        </div>
      </div>
      <p className="muted">
        {ganhos} de {BADGES.length} badges conquistados.
        {perto && ` O mais perto: nível ${NOME_BADGE[(perto.nivel + 1) as NivelBadge]} de “${perto.nome}”, com ${perto.texto}.`}
      </p>
      <Recordes pessoais={pessoais} cal={cal} exames={exames} />
      {lista.length === 0 && <p className="muted">{filtro === "quase" ? "Nenhum badge perto do próximo nível por enquanto." : "Nenhum badge conquistado ainda."}</p>}
      <ul className={styles.badges}>
        {lista.flatMap((b) => {
          const aqui = aberto === b.id;
          const cartao = (
            <li key={b.id}>
              <button type="button" className={styles.badge} data-nivel={b.nivel} data-novo={b.novo || undefined} aria-expanded={aqui} onClick={() => setAberto(aqui ? null : b.id)}>
                {b.novo && <span className={styles.novo}>Novo!</span>}
                <Medalha id={b.id} nivel={b.nivel} />
                <strong>{b.nome}</strong>
                <span className={styles.nivel}>{NOME_BADGE[b.nivel]}</span>
                <span className={styles.barra} aria-hidden>
                  <span style={{ width: `${b.progresso * 100}%` }} />
                </span>
                <small>{b.texto}</small>
              </button>
            </li>
          );
          return aqui ? [cartao, <Escada key={`${b.id}:e`} b={b} />] : [cartao];
        })}
      </ul>
    </section>
  );
}

/** Os cinco níveis do badge: o que cada um pede e quando saiu. */
function Escada({ b }: { b: Badge }) {
  return (
    <li className={styles.escada}>
      <p>
        <strong>{b.nome}.</strong> {b.conta} {b.melhor > 0 ? `A sua melhor marca: ${medidaDoBadge(b, b.melhor)}.` : "Nada ainda."}
      </p>
      <ol>
        {b.metas.map((m, i) => {
          const tem = i < b.nivel;
          return (
            <li key={m} data-tem={tem || undefined}>
              <Medalha id={b.id} nivel={tem ? ((i + 1) as NivelBadge) : 0} pequena />
              <strong>{NOME_BADGE[(i + 1) as NivelBadge]}</strong>
              <span>{medidaDoBadge(b, m)}</span>
              <small>{tem ? (b.quando[i] ? `em ${data(b.quando[i]!)}` : "conquistado") : i === b.nivel ? "o próximo" : ""}</small>
            </li>
          );
        })}
      </ol>
      <Link className="btn btn-ghost btn-sm" href={b.acao.href}>
        {b.acao.texto}
      </Link>
    </li>
  );
}

interface CartaoRecorde {
  id: string;
  nome: ReactNode;
  valor: string;
  sub: ReactNode;
}

/** As melhores marcas: o simulado, os acertos e os dias seguidos, cada modo do treino e cada jogo. */
function Recordes({ pessoais, cal, exames }: { pessoais: DadosPessoais; cal: Calendario; exames: Map<string, ExameEstat> }) {
  const [todos, setTodos] = useState(false);
  const melhor = pessoais.tentativas.reduce<(typeof pessoais.tentativas)[number] | null>((m, t) => (!m || t.total > m.total ? t : m), null);
  const seq = pessoais.recordesTreino.sequencia;
  const lista: CartaoRecorde[] = [];
  if (melhor) {
    const e = exames.get(melhor.exameId);
    lista.push({
      id: "simulado",
      nome: "Melhor simulado",
      valor: fmtNota(melhor.total),
      sub: (
        <>
          {e ? <Numeral e={e}>{e.titulo}</Numeral> : melhor.exameId} · <Link href={`/simulados/${melhor.exameId}/resultado/?t=${melhor.id}`}>ver a correção</Link>
        </>
      ),
    });
  }
  const modos = Object.entries(pessoais.recordesTreino.modos)
    .sort(([a], [b]) => ordemDasChaves(a, b))
    .map(([k, r]): CartaoRecorde => {
      const maximo = maximoDaChave(k);
      return {
        id: k,
        nome: `Treino · ${rotuloDaChave(k)}`,
        valor: num(r.pontos),
        sub: (
          <>
            {maximo ? `de ${num(maximo)} pontos` : "pontos"}
            {r.questoes ? ` · ${r.acertos ?? 0} de ${r.questoes} acertos` : ""}
            {r.quando ? ` · ${data(r.quando)}` : ""}
            {r.sessao && (
              <>
                {" · "}
                <Link href={enderecoDaSessao(r.sessao)}>Ver a página final</Link>
              </>
            )}
          </>
        ),
      };
    });
  if (modos[0]) lista.push(modos[0]);
  if (seq)
    lista.push({
      id: "sequencia",
      nome: "Treino · maior sequência",
      valor: num(seq.seguidos),
      sub: (
        <>
          {acertosSeguidos(seq.seguidos).replace(/^\S+ /, "")} · {rotuloDaChave(seq.chave)} · {data(seq.quando)}
          {seq.sessao && (
            <>
              {" · "}
              <Link href={enderecoDaSessao(seq.sessao)}>Ver a página final</Link>
            </>
          )}
        </>
      ),
    });
  if (cal.maiorSequencia > 1)
    lista.push({
      id: "dias",
      nome: "Dias seguidos",
      valor: num(cal.maiorSequencia),
      sub: cal.sequenciaAtual === cal.maiorSequencia ? "a sequência está valendo" : cal.sequenciaAtual ? `a de agora: ${cal.sequenciaAtual}` : "nenhuma em andamento",
    });
  lista.push(...modos.slice(1));
  for (const j of pessoais.jogos.filter((x) => x.xp > 0 || x.recorde > 0 || x.moedas > 0))
    lista.push({
      id: j.slug,
      nome: <Link href={`/jogos/${j.slug}/`}>{j.titulo}</Link>,
      valor: num(j.recorde),
      sub: `pontos · ${formatarXp(j.xp)} · ${formatarMoedas(j.moedas)}`,
    });
  if (!lista.length)
    return (
      <p className="muted">
        Nenhum recorde ainda. <Link href="/treino/">Treinar →</Link>
      </p>
    );
  return (
    <>
      <ul className={styles.recordes}>
        {(todos ? lista : lista.slice(0, 4)).map((r) => (
          <li key={r.id}>
            <span>{r.nome}</span>
            <strong>{r.valor}</strong>
            <small>{r.sub}</small>
          </li>
        ))}
      </ul>
      {lista.length > 4 && (
        <button type="button" className={estilos.linkBotao} aria-expanded={todos} onClick={() => setTodos((v) => !v)}>
          {todos ? "Mostrar menos recordes" : `Mostrar os ${lista.length} recordes`}
        </button>
      )}
    </>
  );
}
