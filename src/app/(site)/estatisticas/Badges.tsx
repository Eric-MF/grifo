"use client";

// Recordes e badges: as melhores marcas em cartões e doze medalhas de cinco níveis, com o que falta para o próximo. Os
// níveis são de src/lib/estatisticas/badges.ts e o desenho, de Medalha.tsx; aqui, os cartões e o que o navegador guarda
// quando um nível sobe.
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { formatarMoedas, formatarXp } from "@/games/contadores";
import { enderecoDaSessao, maximoDaChave, ordemDasChaves, rotuloDaChave } from "@/quiz/recordes";
import { BADGES, CHAVE_BADGES, maisPerto, medidaDoBadge, montarBadges, NOME_BADGE, type Badge, type IdBadge, type NivelBadge, type ValoresBadges } from "@/lib/estatisticas/badges";
import { MINIMO, type Diagnostico } from "@/lib/estatisticas/diagnostico";
import type { Calendario } from "@/lib/estatisticas/desempenho";
import type { ExameEstat } from "@/lib/estatisticas/tipos";
import { fmtNota } from "@/lib/formato";
import { gravarJSON } from "@/lib/storage";
import type { DadosPessoais } from "./dadosPessoais";
import { Numeral } from "./Graficos";
import { Medalha } from "./Medalha";
import estilos from "./estatisticas.module.css";
import styles from "./badges.module.css";

const num = (n: number) => n.toLocaleString("pt-BR");
const data = (ms: number) => new Date(ms).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });

/** "a Prata" e "a Platina"; os outros são "o Bronze", "o Ouro", "o Grifo". */
const FEMININO = new Set([2, 4]);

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
    <section className={`${estilos.secao} ${styles.secao}`} aria-labelledby="t-recordes">
      <div className={`${estilos.secaoTopo} ${styles.topo}`}>
        <div>
          <h2 id="t-recordes">Recordes e badges</h2>
          <p className={styles.resumo}>
            {ganhos} de {BADGES.length} badges conquistados.
            {perto && (
              <>
                {" "}
                O próximo é {FEMININO.has(perto.nivel + 1) ? "a" : "o"}{" "}
                <b>
                  {NOME_BADGE[(perto.nivel + 1) as NivelBadge]} de “{perto.nome}”: {perto.falta}.
                </b>
              </>
            )}
          </p>
        </div>
        <div className={estilos.segmentado} role="group" aria-label="Quais badges mostrar">
          {FILTROS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>
              {f.nome}
            </button>
          ))}
        </div>
      </div>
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
                  <span data-vazia={b.progresso === 0 || undefined} style={{ width: `${b.progresso * 100}%` }} />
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
  nome: string;
  valor: string;
  sub: ReactNode;
  /** a página que o cartão abre, e o que há nela */
  link?: { href: string; texto: string };
}
const FINAL = "ver a página final";
const minuscula = (s: string) => s[0]!.toLowerCase() + s.slice(1);

/** As melhores marcas: o simulado, os acertos e os dias seguidos, cada modo do treino e cada jogo. */
function Recordes({ pessoais, cal, exames }: { pessoais: DadosPessoais; cal: Calendario; exames: Map<string, ExameEstat> }) {
  const [todos, setTodos] = useState(false);
  const melhor = pessoais.tentativas.reduce<(typeof pessoais.tentativas)[number] | null>((m, t) => (!m || t.total > m.total ? t : m), null);
  const seq = pessoais.recordesTreino.sequencia;
  const lista: CartaoRecorde[] = [];
  const modos = Object.entries(pessoais.recordesTreino.modos)
    .sort(([a], [b]) => ordemDasChaves(a, b))
    .map(([k, r]): CartaoRecorde => {
      const maximo = maximoDaChave(k);
      return {
        id: k,
        nome: rotuloDaChave(k).replace(" · ", ", "),
        valor: num(r.pontos),
        sub: `${maximo ? `de ${num(maximo)} pontos` : "pontos"}${r.questoes ? `, ${r.acertos ?? 0} de ${r.questoes} acertos` : ""}`,
        link: r.sessao ? { href: enderecoDaSessao(r.sessao), texto: FINAL } : undefined,
      };
    });
  if (modos[0]) lista.push(modos[0]);
  if (seq)
    lista.push({
      id: "sequencia",
      nome: "Acertos seguidos",
      valor: num(seq.seguidos),
      sub: `no ${rotuloDaChave(seq.chave).replace(" · ", ", ").replace(/^Modo/, minuscula)}`,
      link: seq.sessao ? { href: enderecoDaSessao(seq.sessao), texto: FINAL } : undefined,
    });
  if (melhor) {
    const e = exames.get(melhor.exameId);
    lista.push({
      id: "simulado",
      nome: "Melhor simulado",
      valor: fmtNota(melhor.total),
      sub: e ? <Numeral e={e}>{e.titulo}</Numeral> : melhor.exameId,
      link: { href: `/simulados/${melhor.exameId}/resultado/?t=${melhor.id}`, texto: "ver a correção" },
    });
  }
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
      nome: j.titulo,
      valor: num(j.recorde),
      sub: `pontos, ${formatarXp(j.xp)}, ${formatarMoedas(j.moedas)}`,
      link: { href: `/jogos/${j.slug}/`, texto: "jogar" },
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
            <span>
              {r.link ? (
                <Link href={r.link.href} data-inteiro aria-label={`${r.nome}: ${r.link.texto}`}>
                  {r.nome}
                </Link>
              ) : (
                r.nome
              )}
            </span>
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
