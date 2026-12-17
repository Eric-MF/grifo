// As mensagens da partida online. O hospedeiro (quem criou a sala) guarda o estado da sala e o repete a todos a cada
// mudança; o resto (posição, ataques, perguntas e palpites) vai direto de um jogador aos outros.

import type { EstadoMulti } from "../types";
import type { Modo, Times } from "./sala";

export type FaseSala = "lobby" | "votacao" | "contagem" | "partida" | "resultado";

export interface JogadorSala {
  id: string;
  nome: string;
  personagem: string;
  cor: string;
}

export interface EstadoSala {
  chave: string;
  host: string;
  fase: FaseSala;
  jogadores: JogadorSala[];
  modo: Modo;
  /** no "Todos contra um": quem joga sozinho (sem isto, sorteado) */
  unico?: string;
  nivel: 1 | 2 | 3;
  /** os orbes trazem só os poderes de ataque (os que vão contra os adversários) */
  soAtaque?: boolean;
  times: Times;
  /** os 4 estilos sorteados entre os do hospedeiro, e os votos (jogador → estilo) */
  mapas: string[];
  votos: Record<string, string>;
  mapa?: string;
  semente?: number;
  /** cada partida da sala tem um número: o resultado e o bônus valem uma vez por partida */
  rodada: number;
  /** a ordem de eliminação (o primeiro a sair, primeiro) */
  eliminados: string[];
  /** no fim: jogador → colocação (1, 2, 3…) */
  colocacoes?: Record<string, number>;
  /** o ranking da sala: os pontos de cada jogador somados em todas as partidas dela */
  placar: Record<string, number>;
  /** a última partida já somada ao ranking (cada partida conta uma vez) */
  placarRodada: number;
}

export type Mensagem =
  /** quem entra se apresenta; o hospedeiro responde com a sala */
  | { t: "ola"; nome: string; personagem: string }
  | { t: "sala"; sala: EstadoSala }
  | { t: "voto"; mapa: string }
  /**
   * O voo (ver compactar): manda-se a cada batida de asas e quando a física muda; entre uma e outra, quem recebe
   * calcula a posição. y, v, g, m: altura, velocidade, gravidade e queda máxima; p, s: progresso e velocidade na pista;
   * e: 0 voando, 1 parado, 2 eliminado; pt: pontos.
   */
  | { t: "v"; y: number; v: number; g: number; m: number; p: number; s: number; e: 0 | 1 | 2; pt: number }
  /** o ataque vai a todos: vale para os adversários de quem o lançou (conforme o modo), e os outros só o veem na lista */
  | { t: "ataque"; efeito: string; nome: string }
  /** o alvo do Bloqueio de bens devolve a quem atacou as moedas que perdeu */
  | { t: "penhora"; moedas: number }
  | { t: "morri"; rodada: number }
  /** a pergunta aberta (para os eliminados palpitarem) e o fim dela */
  | { t: "pergunta"; id: string; nomes?: string[]; titulo: string; opcoes?: string[] }
  | { t: "pergunta-fim" }
  | { t: "palpite"; texto: string };

/** Uma mensagem que chegou pela rede tem a forma esperada? (ninguém confia no que vem de fora) */
export function mensagemValida(x: unknown): x is Mensagem {
  if (!x || typeof x !== "object") return false;
  const m = x as Record<string, unknown>;
  const str = (v: unknown, max = 200) => typeof v === "string" && v.length <= max;
  const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
  switch (m.t) {
    case "ola":
      return str(m.nome, 40) && str(m.personagem, 40);
    case "sala":
      return !!m.sala && typeof m.sala === "object";
    case "voto":
      return str(m.mapa, 60);
    case "v":
      return num(m.y) && num(m.v) && num(m.g) && num(m.m) && num(m.p) && num(m.s) && num(m.pt) && (m.e === 0 || m.e === 1 || m.e === 2);
    case "ataque":
      return str(m.efeito, 30) && str(m.nome, 60);
    case "penhora":
      return num(m.moedas) && (m.moedas as number) >= 0 && (m.moedas as number) <= 50;
    case "morri":
      return num(m.rodada);
    case "pergunta":
      return (
        str(m.id, 200) &&
        str(m.titulo, 120) &&
        (m.nomes === undefined || (Array.isArray(m.nomes) && m.nomes.length <= 12 && m.nomes.every((n) => str(n, 40)))) &&
        (m.opcoes === undefined || (Array.isArray(m.opcoes) && m.opcoes.length <= 4 && m.opcoes.every((o) => str(o, 400))))
      );
    case "pergunta-fim":
      return true;
    case "palpite":
      return str(m.texto, 120);
    default:
      return false;
  }
}

const arred = (x: number, casas: number) => Math.round(x * 10 ** casas) / 10 ** casas;

/** O estado do motor na mensagem curta da rede: uma letra por campo e só as casas decimais que importam. */
export function compactar(s: EstadoMulti): Extract<Mensagem, { t: "v" }> {
  const v = s.voo;
  return {
    t: "v",
    y: arred(v.y, 4),
    v: arred(v.vy, 4),
    g: arred(v.g, 4),
    m: arred(v.vmax, 4),
    p: arred(v.p, 3),
    s: arred(v.vp, 3),
    e: !s.vivo ? 2 : v.parado ? 1 : 0,
    pt: Math.round(s.pontos),
  };
}

/** A mensagem curta de volta ao estado. */
export function expandir(m: Extract<Mensagem, { t: "v" }>): EstadoMulti {
  return { voo: { y: m.y, vy: m.v, g: m.g, vmax: m.m, p: m.p, vp: m.s, parado: m.e !== 0 }, vivo: m.e !== 2, pontos: m.pt };
}

/** O nome que a pessoa escolheu, limpo: sem espaços sobrando, até 16 caracteres. */
export function limparNome(nome: string): string {
  return nome.replace(/\s+/g, " ").trim().slice(0, 16);
}
