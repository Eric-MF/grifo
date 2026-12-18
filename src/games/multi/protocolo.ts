// As mensagens da partida online. O hospedeiro (quem criou a sala) guarda o estado da sala e o repete a todos a cada
// mudança; o resto (posição, ataques, perguntas e palpites) vai direto de um jogador aos outros.
//
// Nada do que chega de outro jogador é confiável: quem tem a chave pode mandar qualquer coisa. Por isso cada mensagem
// é conferida aqui antes de valer (a forma, o tamanho dos textos e os limites dos números), a sala do hospedeiro é
// refeita campo a campo (lerSala), só com o que se espera, e os textos passam por limparTexto. Na tela, o que vem dos
// outros é sempre texto puro (o React escapa, o canvas desenha letras), nunca HTML; as cores só saem da paleta.

import { CORES_JOGADORES } from "../flap-suitcase/multi";
import type { EstadoMulti } from "../types";
import { MODOS, type Modo, type Times } from "./sala";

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
  /** as vidas extras com que todos começam a partida (de 0 a VIDAS_SALA_MAX; sem isto, nenhuma) */
  vidas?: number;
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
  /**
   * O ataque vai a todos: vale para os adversários de quem o lançou (conforme o modo), e os outros só o veem na lista.
   * Vai só o id do poder: o efeito e o nome cada um tira da sua própria lista (ninguém escreve o nome que aparece).
   */
  | { t: "ataque"; poder: string }
  /** o alvo do Bloqueio de bens devolve a quem atacou as moedas que perdeu */
  | { t: "penhora"; moedas: number }
  | { t: "morri"; rodada: number }
  /** a pergunta aberta (para os eliminados palpitarem) e o fim dela */
  | { t: "pergunta"; id: string; nomes?: string[]; titulo: string; opcoes?: string[] }
  | { t: "pergunta-fim" }
  | { t: "palpite"; texto: string };

/** No máximo, quantos jogam numa sala. */
export const MAX_JOGADORES = 8;

/**
 * Um id de jogador (o da conexão) que pode virar chave de objeto sem risco: letras, números e hífen, e nenhum nome que
 * todo objeto já tem (constructor, toString…). Os ids da biblioteca são 20 letras e números; os do teste local, "local-…".
 */
export function idValido(x: unknown): x is string {
  return typeof x === "string" && /^[A-Za-z0-9-]{4,64}$/.test(x) && !(x in Object.prototype);
}

const objeto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const texto = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;
/** ids de personagens, estilos e poderes: minúsculas, números e hífen */
const slug = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max && /^[a-z0-9-]+$/.test(v);
const inteiro = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const numero = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;

/** Uma mensagem que chegou pela rede tem a forma esperada? (ninguém confia no que vem de fora) */
export function mensagemValida(x: unknown): x is Mensagem {
  if (!objeto(x)) return false;
  const m = x;
  switch (m.t) {
    case "ola":
      return texto(m.nome, 40) && slug(m.personagem, 40);
    case "sala":
      // a forma toda é conferida por lerSala, que sabe a chave e as listas do jogo
      return objeto(m.sala);
    case "voto":
      return slug(m.mapa, 60);
    case "v":
      // em unidades da tela (a altura vai de 0, o teto, a 1, o chão) e em colunas: bem além do que o jogo faz
      return (
        numero(m.y, -5, 5) &&
        numero(m.v, -20, 20) &&
        numero(m.g, 0, 30) &&
        numero(m.m, 0, 30) &&
        numero(m.p, -50, 1e6) &&
        numero(m.s, 0, 10) &&
        inteiro(m.pt, 0, 1e7) &&
        (m.e === 0 || m.e === 1 || m.e === 2)
      );
    case "ataque":
      return slug(m.poder, 30);
    case "penhora":
      return inteiro(m.moedas, 0, 50);
    case "morri":
      return inteiro(m.rodada, 0, 1e6);
    case "pergunta":
      return (
        typeof m.id === "string" &&
        /^[A-Za-z0-9_.:-]{1,80}$/.test(m.id) &&
        texto(m.titulo, 120) &&
        (m.nomes === undefined || (Array.isArray(m.nomes) && m.nomes.length <= 12 && m.nomes.every((n) => texto(n, 40)))) &&
        (m.opcoes === undefined || (Array.isArray(m.opcoes) && m.opcoes.length <= 4 && m.opcoes.every((o) => texto(o, 400))))
      );
    case "pergunta-fim":
      return true;
    case "palpite":
      return texto(m.texto, 120);
    default:
      return false;
  }
}

/** No máximo, quantas vidas extras a sala dá a cada um no começo da partida. */
export const VIDAS_SALA_MAX = 10;

const FASES: readonly FaseSala[] = ["lobby", "votacao", "contagem", "partida", "resultado"];

/**
 * A sala que o hospedeiro mandou, refeita só com o que se espera: a chave desta sala, até 8 jogadores com ids válidos e
 * sem repetir, nomes limpos, personagens e mapas do jogo (sem a lista, só o formato), cores da paleta, e os registros
 * (times, votos, placar, colocações) só de quem está na sala. Sem a forma esperada, null: a sala é ignorada.
 */
export function lerSala(x: unknown, o: { chave: string; personagens?: readonly string[]; estilos?: readonly string[] }): EstadoSala | null {
  if (!objeto(x) || x.chave !== o.chave || !idValido(x.host) || !FASES.includes(x.fase as FaseSala)) return null;
  if (!Array.isArray(x.jogadores) || !x.jogadores.length || x.jogadores.length > MAX_JOGADORES) return null;
  const personagemOk = (p: unknown): p is string => slug(p, 40) && (!o.personagens?.length || o.personagens.includes(p));
  const estiloOk = (e: unknown): e is string => slug(e, 60) && (!o.estilos?.length || o.estilos.includes(e));
  const jogadores: JogadorSala[] = [];
  for (const j of x.jogadores as unknown[]) {
    if (!objeto(j) || !idValido(j.id) || jogadores.some((k) => k.id === j.id)) return null;
    jogadores.push({
      id: j.id,
      nome: (typeof j.nome === "string" && limparNome(j.nome)) || "Jogador",
      personagem: personagemOk(j.personagem) ? j.personagem : "maleta",
      cor: CORES_JOGADORES.includes(j.cor as string) ? (j.cor as string) : CORES_JOGADORES[jogadores.length % CORES_JOGADORES.length]!,
    });
  }
  const ids = new Set(jogadores.map((j) => j.id));
  if (!ids.has(x.host)) return null;
  const modo = MODOS.find((m) => m.id === x.modo)?.id;
  if (!modo || !(x.nivel === 1 || x.nivel === 2 || x.nivel === 3) || !inteiro(x.rodada, 0, 1e6) || !inteiro(x.placarRodada, 0, 1e6)) return null;
  // jogador → valor, só de quem está na sala e com o valor esperado (as chaves são ids válidos: nada de __proto__)
  const registro = <T>(r: unknown, ok: (v: unknown) => v is T): Record<string, T> | null => {
    if (!objeto(r)) return null;
    const saida: Record<string, T> = {};
    for (const [k, v] of Object.entries(r)) if (ids.has(k) && ok(v)) saida[k] = v;
    return saida;
  };
  const times = registro(x.times, (v): v is number => inteiro(v, 0, MAX_JOGADORES - 1));
  if (!times || !Array.isArray(x.mapas) || x.mapas.length > 4 || !x.mapas.every(estiloOk)) return null;
  const mapas = [...new Set(x.mapas as string[])];
  const votos = registro(x.votos, (v): v is string => typeof v === "string" && mapas.includes(v));
  const placar = registro(x.placar, (v): v is number => numero(v, 0, 1e9));
  if (!votos || !placar) return null;
  if (!Array.isArray(x.eliminados) || x.eliminados.length > MAX_JOGADORES) return null;
  const eliminados = [...new Set((x.eliminados as unknown[]).filter((id): id is string => typeof id === "string" && Object.hasOwn(times, id)))];
  const colocacoes = x.colocacoes === undefined ? undefined : registro(x.colocacoes, (v): v is number => inteiro(v, 1, MAX_JOGADORES));
  if (colocacoes === null) return null;
  return {
    chave: o.chave,
    host: x.host,
    fase: x.fase as FaseSala,
    jogadores,
    modo: modo as Modo,
    ...(idValido(x.unico) && ids.has(x.unico) ? { unico: x.unico } : {}),
    nivel: x.nivel,
    ...(x.soAtaque === true ? { soAtaque: true } : {}),
    ...(inteiro(x.vidas, 1, VIDAS_SALA_MAX) ? { vidas: x.vidas } : {}),
    times: times as Times,
    mapas,
    votos,
    ...(estiloOk(x.mapa) && mapas.includes(x.mapa) ? { mapa: x.mapa } : {}),
    ...(inteiro(x.semente, 0, 2 ** 31) ? { semente: x.semente } : {}),
    rodada: x.rodada,
    eliminados,
    ...(colocacoes ? { colocacoes } : {}),
    placar: Object.fromEntries(Object.entries(placar).map(([k, v]) => [k, Math.round(v)])),
    placarRodada: x.placarRodada,
  };
}

/** No máximo, quantas colunas por segundo alguém avança (o jogo chega a umas 2,5, com tudo acelerando). */
export const COLUNAS_POR_SEGUNDO_MAX = 4;
/** No máximo, quantos pontos uma coluna rende, contando a pergunta do orbe e os poderes que multiplicam. */
export const PONTOS_POR_COLUNA_MAX = 150;

/**
 * O voo de outro jogador dentro do possível, `segundos` depois do começo da contagem: ninguém está mais à frente do
 * que daria para chegar correndo o tempo todo no máximo, nem tem mais pontos do que as colunas que passou rendem no
 * máximo. Um jogo alterado ainda pode mentir dentro desses limites (sem servidor não há juiz do voo de cada um), mas
 * não pula para o fim da pista nem aparece com um milhão de pontos.
 */
export function limitarVoo(e: EstadoMulti, segundos: number): EstadoMulti {
  const pMax = COLUNAS_POR_SEGUNDO_MAX * Math.max(0, segundos) + 5;
  const p = Math.min(e.voo.p, pMax);
  const pontos = Math.min(e.pontos, Math.floor(PONTOS_POR_COLUNA_MAX * Math.max(0, p) + 500));
  return p === e.voo.p && pontos === e.pontos ? e : { ...e, voo: { ...e.voo, p }, pontos };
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

// o que não se vê ou mexe no texto em volta: controles, marcas de direção (que viram o texto ao contrário), espaços
// de largura zero, separadores de linha e as letras "tag" invisíveis
const INVISIVEIS = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]|[\u{e0000}-\u{e007f}]/gu;

/**
 * Um texto de outro jogador pronto para a tela: sem os caracteres invisíveis, sem acentos empilhados (no máximo dois
 * sobre cada letra), espaços simples e até `max` caracteres (sem partir um emoji ao meio).
 */
export function limparTexto(texto: string, max: number): string {
  const limpo = texto
    .replace(/[\t\n\v\f\r\u0085\u2028\u2029]/g, " ")
    .replace(INVISIVEIS, "")
    .normalize("NFD")
    .replace(/(\p{M}{2})\p{M}+/gu, "$1")
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .trim();
  return Array.from(limpo).slice(0, max).join("").trim();
}

/** O nome que a pessoa escolheu, limpo: sem espaços sobrando nem caracteres invisíveis, até 16 caracteres. */
export function limparNome(nome: string): string {
  return limparTexto(nome, 16);
}
