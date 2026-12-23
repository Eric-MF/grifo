// O cronograma guardado no navegador (chave `grifo:cronograma`) e o que se faz com ele: marcar, mudar de dia, tirar,
// acrescentar. As funções devolvem um cronograma novo; quem chama grava.
import { gravarJSON, lerJSON, remover } from "@/lib/storage";
import { diaISO } from "@/lib/conquistas";
import type { Atividade as AtividadeDoTreino } from "@/lib/atividade";
import { ehDia, maisTarde } from "./datas";
import { CONFIG_PADRAO, ordenar } from "./plano";
import { MATERIAIS, type Atividade, type Config, type Cronograma } from "./tipos";

export const CHAVE_CRONOGRAMA = "grifo:cronograma";

/** O cronograma salvo; null sem ele ou com um conteúdo que não se entende. */
export function lerCronograma(): Cronograma | null {
  return validar(lerJSON<unknown>(CHAVE_CRONOGRAMA, null));
}
export const gravarCronograma = (c: Cronograma) => gravarJSON(CHAVE_CRONOGRAMA, c);
export const apagarCronograma = () => remover(CHAVE_CRONOGRAMA);

export function validar(x: unknown): Cronograma | null {
  const c = x as Partial<Cronograma> | null;
  if (c?.v !== 1 || !ehDia(c.config?.prova) || !ehDia(c.config?.inicio) || !Array.isArray(c.atividades)) return null;
  const k = c.config as Partial<Config>;
  const minutos = CONFIG_PADRAO.minutos.map((padrao, i) => (typeof k.minutos?.[i] === "number" && k.minutos[i]! >= 0 ? k.minutos[i]! : padrao));
  return {
    v: 1,
    config: {
      prova: k.prova!,
      exame: typeof k.exame === "number" ? k.exame : null,
      inicio: k.inicio!,
      minutos,
      materiais: Object.fromEntries(MATERIAIS.map((m) => [m.id, k.materiais?.[m.id] !== false])) as Config["materiais"],
      pecas: Array.isArray(k.pecas) ? k.pecas.filter((p) => typeof p === "string") : [],
      folgas: Array.isArray(k.folgas) ? k.folgas.filter(ehDia) : [],
    },
    atividades: c.atividades.filter((a) => a && typeof a.id === "string" && ehDia(a.dia) && typeof a.titulo === "string" && Number.isFinite(a.minutos)).map((a) => ({ ...a, links: Array.isArray(a.links) ? a.links : [] })),
    removidas: Array.isArray(c.removidas) ? c.removidas.filter((r) => typeof r === "string") : [],
    calculadoEm: ehDia(c.calculadoEm) ? c.calculadoEm : k.inicio!,
  };
}

/** O que o site registrou da pessoa e serve para marcar as atividades sozinho. */
export interface Registros {
  /** os simulados corrigidos: o exame e o dia */
  simulados: { exame: string; dia: string }[];
  treino: AtividadeDoTreino;
  /** os vídeos vistos nos jogos: segundos vistos e a duração */
  videos: Record<string, { vistos?: number; duracao?: number }>;
}

/**
 * Marca como feito o que o site viu: o simulado corrigido (a peça, as discursivas ou a prova inteira do exame), as
 * questões do dia e o vídeo assistido. O que a pessoa desmarcou fica desmarcado.
 */
export function marcarSozinho(c: Cronograma, r: Registros, hoje: string): Cronograma {
  let mudou = false;
  const porDia = new Map<string, number>();
  const atividades = ordenar(c.atividades).map((a): Atividade => {
    // as questões do dia contam na ordem, feitas ou não: 30 respostas valem duas atividades de 15
    let quando: string | undefined;
    if (a.meta && a.dia <= hoje) {
      const usadas = porDia.get(a.dia) ?? 0;
      const doDia = r.treino.dias[a.dia];
      const respostas = doDia ? doDia.a + doDia.e : 0;
      if (respostas - usadas >= a.meta) {
        porDia.set(a.dia, usadas + a.meta);
        quando = a.dia;
      }
    } else if (a.exame && !a.id.startsWith("fim:")) {
      const n = a.ciclo ?? 1;
      quando = r.simulados
        .filter((s) => s.exame === a.exame && s.dia >= c.config.inicio)
        .map((s) => s.dia)
        .sort()[n - 1];
    } else if (a.id.startsWith("video:")) {
      const v = r.videos[a.id.slice(6)];
      if (v?.duracao && (v.vistos ?? 0) >= v.duracao * 0.8) quando = hoje;
    }
    if (!quando || a.feito || a.desmarcada) return a;
    mudou = true;
    return { ...a, feito: quando };
  });
  return mudou ? { ...c, atividades } : c;
}

const trocar = (c: Cronograma, id: string, f: (a: Atividade) => Atividade): Cronograma => ({ ...c, atividades: c.atividades.map((a) => (a.id === id ? f(a) : a)) });

/** Marca ou desmarca. */
export const alternar = (c: Cronograma, id: string, hoje: string): Cronograma =>
  trocar(c, id, (a) => {
    const { feito, desmarcada, ...resto } = a;
    void desmarcada;
    return feito ? { ...resto, desmarcada: true } : { ...resto, feito: hoje };
  });

/** Leva a atividade para outro dia, onde ela fica mesmo com o recálculo. */
export const mudarDia = (c: Cronograma, id: string, dia: string): Cronograma => {
  if (!ehDia(dia) || dia >= c.config.prova) return c;
  const x = trocar(c, id, (a) => ({ ...a, dia, fixa: true }));
  return { ...x, atividades: ordenar(x.atividades) };
};

/** Tira do plano; o recálculo não traz de volta. */
export const tirar = (c: Cronograma, id: string): Cronograma => ({
  ...c,
  atividades: c.atividades.filter((a) => a.id !== id),
  removidas: id.startsWith("livre:") ? c.removidas : [...new Set([...c.removidas, id])],
});

export function acrescentar(c: Cronograma, x: { dia: string; titulo: string; minutos: number; href?: string }, agora: number): Cronograma {
  const titulo = x.titulo.trim().slice(0, 140);
  if (!titulo || !ehDia(x.dia) || x.dia >= c.config.prova) return c;
  const valido = endereco(x.href ?? "");
  const a: Atividade = { id: `livre:${agora.toString(36)}`, dia: x.dia, tipo: "livre", titulo, links: valido ? [{ texto: titulo, href: valido }] : [], minutos: Math.min(600, Math.max(5, Math.round(x.minutos) || 30)), fixa: true };
  return { ...c, atividades: ordenar([...c.atividades, a]) };
}

/** O endereço que a pessoa digitou: da web (com ou sem "https://") ou do próprio site; null no que não serve, como "javascript:". */
export function endereco(texto: string): string | null {
  const t = texto.trim();
  if (/^https?:\/\/[^\s/]+\S*$/i.test(t) || /^\/(?!\/)\S*$/.test(t)) return t;
  return /^[\p{L}\d-]+(\.[\p{L}\d-]+)*\.\p{L}{2,}(:\d+)?([/?#]\S*)?$/u.test(t) ? `https://${t}` : null;
}

export const hojeISO = (agora = new Date()) => diaISO(agora);
/** O começo do plano nunca fica antes de hoje quando ele é montado. */
export const inicioValido = (inicio: string, hoje: string) => maisTarde(inicio, hoje);
