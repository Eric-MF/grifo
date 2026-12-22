// Modo automático do treino: os tipos de pergunta em ordem (Peça e fundamento → Por dentro da peça → Questões
// discursivas → Objetivas da 1ª fase), cada um do Fácil ao Difícil conforme o aluno acerta, e desce um nível quando erra muito. Depois do último tipo vem o
// modo final: todos os tipos, alternando, só no Difícil. No caminho, uma questão em cada 10 (no 2º tipo), 20 (no 3º)
// ou 30 (no 4º) é a recapitulação de um tipo já vencido, no Difícil, para ver se o aluno continua acertando.
// "Por dentro da peça" e as "Questões discursivas" têm três degraus dentro do Fácil (src/quiz/facil.ts), que passam pela
// mesma regra dos níveis. Eles não aparecem na tela: sem aviso, sem número, e o que falta para subir conta até o Médio.
import { temDegraus } from "./facil";
import { ACERTOS_PARA_SUBIR, ERROS_PARA_DESCER, JANELA_PARA_SUBIR, julgar } from "./passagem";
import type { Categoria, Nivel, SubFacil } from "./types";

export { ACERTOS_PARA_SUBIR, ERROS_PARA_DESCER, JANELA_PARA_SUBIR };

export const ORDEM_AUTOMATICO: Categoria[] = ["peca", "peca-detalhe", "discursiva", "objetiva"];
/** Uma recapitulação a cada 10 questões no 2º tipo; o intervalo cresce 10 a cada tipo (20 no 3º, 30 no 4º). */
export const RECAPITULACAO_A_CADA = 10;

export interface EstadoAutomatico {
  /** os tipos que entram, na ordem do modo */
  tipos: Categoria[];
  /** o tipo da vez (posição em `tipos`); igual a tipos.length no modo final */
  etapa: number;
  nivel: Nivel;
  /** o degrau do Fácil, nos tipos que têm (sem isto, o 1); só vale com `nivel` 1 */
  facil?: SubFacil;
  /** os resultados no nível atual, o mais recente por último (no máximo JANELA_PARA_SUBIR) */
  ultimas: boolean[];
  /** questões respondidas no tipo atual, contando as recapitulações: marca o ritmo delas */
  naEtapa: number;
  /** no modo final, quantas já foram: o tipo da vez gira entre todos */
  vez: number;
}

/** Os tipos na ordem do modo, só os escolhidos (todos, se nenhum). */
export const tiposNaOrdem = (escolhidos: Categoria[]) => {
  const t = ORDEM_AUTOMATICO.filter((c) => escolhidos.includes(c));
  return t.length ? t : [...ORDEM_AUTOMATICO];
};

export const iniciarAutomatico = (tipos: Categoria[]): EstadoAutomatico => ({ tipos: tiposNaOrdem(tipos), etapa: 0, nivel: 1, ultimas: [], naEtapa: 0, vez: 0 });

export const noFinal = (e: EstadoAutomatico) => e.etapa >= e.tipos.length;

/** Um degrau da escada de um tipo: o nível e, no Fácil de alguns tipos, o degrau dele. */
export interface Degrau {
  nivel: Nivel;
  facil?: SubFacil;
}
/** A escada de um tipo, do começo ao fim. */
export const escadaDe = (c: Categoria): Degrau[] =>
  temDegraus(c) ? [{ nivel: 1, facil: 1 }, { nivel: 1, facil: 2 }, { nivel: 1, facil: 3 }, { nivel: 2 }, { nivel: 3 }] : [{ nivel: 1 }, { nivel: 2 }, { nivel: 3 }];

/** Em que degrau da escada do tipo o modo está. */
function posicao(e: EstadoAutomatico): { escada: Degrau[]; i: number } {
  const escada = escadaDe(e.tipos[e.etapa]!);
  return { escada, i: Math.max(0, escada.findIndex((d) => d.nivel === e.nivel && (!d.facil || d.facil === (e.facil ?? 1)))) };
}
export const degrauAtual = (e: EstadoAutomatico): Degrau => (noFinal(e) ? { nivel: 3 } : posicao(e).escada[posicao(e).i]!);
/** O degrau de cima e o de baixo na escada do tipo (null quando não há). */
const degrauVizinho = (e: EstadoAutomatico, passo: 1 | -1): Degrau | null => {
  if (noFinal(e)) return null;
  const { escada, i } = posicao(e);
  return escada[i + passo] ?? null;
};
/** O nível de cima, e o de baixo a que os erros levam agora (null quando não há, ou quando ainda há Fácil antes dele). */
export function nivelVizinho(e: EstadoAutomatico, passo: 1 | -1): Nivel | null {
  if (passo === 1) return noFinal(e) || e.nivel === 3 ? null : ((e.nivel + 1) as Nivel);
  const abaixo = degrauVizinho(e, -1);
  return abaixo && abaixo.nivel !== e.nivel ? abaixo.nivel : null;
}
/** O estado no degrau, com a janela das últimas respostas recomeçada. */
const noDegrau = (e: EstadoAutomatico, d: Degrau): EstadoAutomatico => {
  const novo: EstadoAutomatico = { ...e, nivel: d.nivel, ultimas: [] };
  if (d.facil) novo.facil = d.facil;
  else delete novo.facil;
  return novo;
};

/** A próxima questão: o tipo, o nível e se é uma recapitulação. */
export interface QuestaoAutomatica {
  categoria: Categoria;
  nivel: Nivel;
  /** o degrau do Fácil, nos tipos que têm */
  facil?: SubFacil;
  recapitulacao: boolean;
  /** a questão é do modo final */
  final?: true;
}

/** Quantas questões no tipo atual entre uma recapitulação e outra (0 = sem recapitulação: o 1º tipo e o modo final). */
export const intervaloDaRecapitulacao = (e: EstadoAutomatico) => (noFinal(e) ? 0 : RECAPITULACAO_A_CADA * e.etapa);

export function proximaDoAutomatico(e: EstadoAutomatico, aleatorio: () => number = Math.random): QuestaoAutomatica {
  if (noFinal(e)) return { categoria: e.tipos[e.vez % e.tipos.length]!, nivel: 3, recapitulacao: false, final: true };
  const intervalo = intervaloDaRecapitulacao(e);
  if (intervalo && (e.naEtapa + 1) % intervalo === 0) {
    return { categoria: e.tipos[Math.floor(aleatorio() * e.etapa)]!, nivel: 3, recapitulacao: true };
  }
  return { categoria: e.tipos[e.etapa]!, ...degrauAtual(e), recapitulacao: false };
}

/** O que mudou depois da resposta: subiu ou desceu de nível, passou ao próximo tipo ou chegou ao modo final. O degrau do Fácil muda calado. */
export type Avanco = { tipo: "nivel" | "desceu"; nivel: Nivel } | { tipo: "etapa"; categoria: Categoria } | { tipo: "final" } | null;

/**
 * Registra a resposta: sobe de nível com acertos e desce com erros (`descer: false` desliga a descida).
 * A recapitulação e o modo final não mudam o nível.
 */
export function registrarNoAutomatico(e: EstadoAutomatico, q: QuestaoAutomatica, acertou: boolean, opcoes: { descer?: boolean } = {}): { estado: EstadoAutomatico; avanco: Avanco } {
  const descer = opcoes.descer ?? true;
  if (noFinal(e)) return { estado: { ...e, vez: e.vez + 1 }, avanco: null };
  const naEtapa = e.naEtapa + 1;
  // a recapitulação só confere: não sobe nem desce o nível
  if (q.recapitulacao) return { estado: { ...e, naEtapa }, avanco: null };
  const abaixo = degrauVizinho(e, -1);
  const acima = degrauVizinho(e, 1);
  const { ultimas, passo } = julgar(e.ultimas, acertou, descer && !!abaixo);
  if (passo === 0) return { estado: { ...e, naEtapa, ultimas }, avanco: null };
  const mudou = (tipo: "nivel" | "desceu", d: Degrau): Avanco => (d.nivel === e.nivel ? null : { tipo, nivel: d.nivel });
  if (passo === -1) return { estado: { ...noDegrau(e, abaixo!), naEtapa }, avanco: mudou("desceu", abaixo!) };
  if (acima) return { estado: { ...noDegrau(e, acima), naEtapa }, avanco: mudou("nivel", acima) };
  const etapa = e.etapa + 1;
  const estado = { ...noDegrau(e, { nivel: 1 }), etapa, naEtapa: 0, vez: 0 };
  return { estado, avanco: etapa >= e.tipos.length ? { tipo: "final" } : { tipo: "etapa", categoria: e.tipos[etapa]! } };
}

/** Os degraus do nível atual que ainda vêm depois deste (só no Fácil de alguns tipos). */
const degrausAcima = (e: EstadoAutomatico) => {
  if (noFinal(e)) return 0;
  const { escada, i } = posicao(e);
  return escada.slice(i + 1).filter((d) => d.nivel === e.nivel).length;
};
/** Quantos acertos o nível inteiro pede: 4, ou 12 no Fácil de três degraus. */
export const acertosDoNivel = (e: EstadoAutomatico) => ACERTOS_PARA_SUBIR * (noFinal(e) ? 1 : posicao(e).escada.filter((d) => d.nivel === e.nivel).length);

/** Quantos acertos seguidos, a partir de agora, sobem o nível (as últimas questões do nível já contam). */
export function faltamParaSubir(e: EstadoAutomatico): number {
  const depois = ACERTOS_PARA_SUBIR * degrausAcima(e);
  for (let k = 1; k < JANELA_PARA_SUBIR; k++) {
    const janela = [...e.ultimas, ...Array<boolean>(k).fill(true)].slice(-JANELA_PARA_SUBIR);
    if (janela.filter(Boolean).length >= ACERTOS_PARA_SUBIR) return k + depois;
  }
  return ACERTOS_PARA_SUBIR + depois;
}

/** Quantos erros seguidos, a partir de agora, fazem descer o nível (as últimas questões do nível já contam). */
export function faltamParaDescer(e: EstadoAutomatico): number {
  for (let k = 1; k < ERROS_PARA_DESCER; k++) {
    const janela = [...e.ultimas, ...Array<boolean>(k).fill(false)].slice(-JANELA_PARA_SUBIR);
    if (janela.filter((x) => !x).length >= ERROS_PARA_DESCER) return k;
  }
  return ERROS_PARA_DESCER;
}

/**
 * Troca os tipos no meio do modo. O tipo da vez continua, se ficou; se saiu, o modo segue para o próximo da ordem que
 * ficou, no Fácil. Os tipos que vêm antes dele na ordem contam como vencidos (entram nas recapitulações).
 */
export function ajustarTipos(e: EstadoAutomatico, escolhidos: Categoria[]): EstadoAutomatico {
  const tipos = tiposNaOrdem(escolhidos);
  if (tipos.join() === e.tipos.join()) return e;
  if (noFinal(e)) return { ...e, tipos, etapa: tipos.length, vez: 0 };
  const atual = e.tipos[e.etapa]!;
  const k = tipos.indexOf(atual);
  if (k >= 0) return { ...e, tipos, etapa: k };
  const ordem = ORDEM_AUTOMATICO.indexOf(atual);
  const seguinte = tipos.findIndex((c) => ORDEM_AUTOMATICO.indexOf(c) > ordem);
  const doComeco = noDegrau(e, { nivel: 1 });
  if (seguinte < 0) return { ...doComeco, tipos, etapa: tipos.length, naEtapa: 0, vez: 0 };
  return { ...doComeco, tipos, etapa: seguinte, naEtapa: 0 };
}

/** O estado gravado, se ainda é válido (o modo continua de onde parou). */
export function lerAutomatico(gravado: unknown): EstadoAutomatico | null {
  const e = gravado as Partial<EstadoAutomatico> | null;
  if (!e || !Array.isArray(e.tipos) || !e.tipos.length || !e.tipos.every((c) => ORDEM_AUTOMATICO.includes(c))) return null;
  if (typeof e.etapa !== "number" || e.etapa < 0 || e.etapa > e.tipos.length || ![1, 2, 3].includes(e.nivel as number)) return null;
  const facil = e.nivel === 1 && [2, 3].includes(e.facil as number) ? { facil: e.facil } : {};
  return { tipos: e.tipos, etapa: e.etapa, nivel: e.nivel as Nivel, ...facil, ultimas: Array.isArray(e.ultimas) ? e.ultimas.slice(-JANELA_PARA_SUBIR) : [], naEtapa: e.naEtapa ?? 0, vez: e.vez ?? 0 };
}
