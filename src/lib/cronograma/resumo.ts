// As contas que o cronograma mostra: quanto foi feito, se está em dia e as semanas até a prova.
import { diaDaSemana, difDias, segundaDe, somarDias } from "./datas";
import type { Atividade, Cronograma, DadosCronograma, Material } from "./tipos";

export interface Conta {
  feitas: number;
  total: number;
}
export type Situacao = "comecando" | "em-dia" | "adiantado" | "atrasado" | "terminado";
export interface Avaliacao {
  situacao: Situacao;
  /** dias de estudo inteiros à frente ou para trás */
  dias: number;
  /** atividades de dias passados ainda por fazer */
  atrasadas: number;
  /** dias de estudo até ontem, e quantos foram feitos por inteiro */
  passados: Conta;
  /** o plano todo, em minutos (0 a 1) */
  fracao: number;
  minutos: { feitos: number; total: number };
  porMaterial: Partial<Record<Atividade["tipo"], Conta>>;
}

const porDia = (as: Atividade[]) => {
  const m = new Map<string, Atividade[]>();
  for (const a of as) m.set(a.dia, [...(m.get(a.dia) ?? []), a]);
  return m;
};
const soma = (as: Atividade[]) => as.reduce((s, a) => s + a.minutos, 0);

export function avaliar(c: Cronograma, hoje: string): Avaliacao {
  const feitas = c.atividades.filter((a) => a.feito);
  const porMaterial: Avaliacao["porMaterial"] = {};
  for (const a of c.atividades) {
    const m = (porMaterial[a.tipo] ??= { feitas: 0, total: 0 });
    m.total++;
    if (a.feito) m.feitas++;
  }
  const dias = [...porDia(c.atividades)];
  const completo = (as: Atividade[]) => as.every((a) => a.feito);
  const antes = dias.filter(([d]) => d < hoje);
  const atrasadas = c.atividades.filter((a) => !a.feito && a.dia < hoje).length;
  const devendo = antes.filter(([, as]) => !completo(as)).length;
  const afrente = dias.filter(([d, as]) => d > hoje && completo(as)).length;
  const total = soma(c.atividades);
  const situacao: Situacao = c.atividades.length && !c.atividades.some((a) => !a.feito) ? "terminado" : devendo ? "atrasado" : afrente ? "adiantado" : antes.length ? "em-dia" : "comecando";
  return {
    situacao,
    dias: devendo || afrente,
    atrasadas,
    passados: { feitas: antes.length - devendo, total: antes.length },
    fracao: total ? soma(feitas) / total : 0,
    minutos: { feitos: soma(feitas), total },
    porMaterial,
  };
}

export interface Semana {
  n: number;
  /** segunda e domingo */
  de: string;
  ate: string;
  dias: string[];
  atividades: Atividade[];
  feitas: number;
  estado: "feita" | "agora" | "proxima" | "passada";
  foco: string;
  /** as peças da semana, na ordem, sem repetir */
  pecas: string[];
  simulados: number;
}

const juntar = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} e ${xs.at(-1)}`);

/** As semanas do início até a da prova. */
export function semanas(c: Cronograma, d: Pick<DadosCronograma, "pecas">, hoje: string): Semana[] {
  const primeira = segundaDe(c.atividades[0] && c.atividades[0].dia < c.config.inicio ? c.atividades[0].dia : c.config.inicio);
  const n = Math.floor(difDias(primeira, c.config.prova) / 7) + 1;
  const dias = porDia(c.atividades);
  return Array.from({ length: n }, (_, i): Semana => {
    const de = somarDias(primeira, i * 7);
    const ate = somarDias(de, 6);
    const lista = Array.from({ length: 7 }, (_, k) => somarDias(de, k));
    const as = lista.flatMap((x) => dias.get(x) ?? []);
    const feitas = as.filter((a) => a.feito).length;
    const escritas = as.filter((a) => (a.tipo === "peca" || a.tipo === "simulado") && a.peca);
    const pecas = [...new Set((escritas.length ? escritas : as.filter((a) => a.peca)).map((a) => a.peca!))];
    const curtos = pecas.map((p) => d.pecas.find((x) => x.tipo === p)?.curto ?? p);
    const ultima = i === n - 1;
    const agora = hoje >= de && hoje <= ate;
    return {
      n: i + 1,
      de,
      ate,
      dias: lista,
      atividades: as,
      feitas,
      estado: agora ? "agora" : as.length && feitas === as.length ? "feita" : ate < hoje ? "passada" : "proxima",
      foco: ultima ? "Reta final" : juntar(curtos.slice(0, 3)) || (as.length ? "Leitura e questões" : "Sem estudo marcado"),
      pecas,
      simulados: as.filter((a) => a.tipo === "simulado").length,
    };
  });
}

/** As semanas (de segunda a domingo) que cobrem o mês de `dia`. */
export function casasDoMes(mes: string): string[] {
  const primeiro = `${mes}-01`;
  const [a, m] = mes.split("-").map(Number) as [number, number];
  const ultimo = somarDias(m === 12 ? `${a + 1}-01-01` : `${a}-${String(m + 1).padStart(2, "0")}-01`, -1);
  const de = segundaDe(primeiro);
  const n = Math.ceil((difDias(de, ultimo) + 1) / 7) * 7;
  return Array.from({ length: n }, (_, i) => somarDias(de, i));
}
export const mesSeguinte = (mes: string, passo: 1 | -1) => {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  const t = a * 12 + (m - 1) + passo;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
};

export const minutosPorSemana = (minutos: number[]) => minutos.reduce((s, m) => s + m, 0);
export const ehFimDeSemana = (dia: string) => diaDaSemana(dia) >= 5;
export const soMaterial = (t: Atividade["tipo"]): t is Material => t !== "livre";
