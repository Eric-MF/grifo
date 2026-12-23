// Quando será o próximo exame. As datas conhecidas (o edital e o calendário da OAB) vêm de content/cronograma.yaml; depois
// delas, a previsão: o intervalo médio entre as 2ªs fases dos últimos exames, no domingo mais próximo.
import type { CronogramaConteudo } from "@/content/schema";
import { diaDaSemana, difDias, somarDias } from "./datas";

export type Certeza = "edital" | "calendario" | "previsao";
export interface ProximoExame {
  numero: number;
  primeiraFase: string;
  segundaFase: string;
  certeza: Certeza;
  fonte: string | null;
}
/** A data nova do exame escolhido, quando a do site mudou depois que o cronograma foi montado. */
export const dataNova = (proximos: ProximoExame[], c: { exame: number | null; prova: string }): ProximoExame | null =>
  proximos.find((e) => e.numero === c.exame && e.segundaFase !== c.prova) ?? null;

export const NOME_CERTEZA: Record<Certeza, string> = {
  edital: "data do edital",
  calendario: "calendário da OAB, pode mudar",
  previsao: "previsão do Grifo",
};

/** Quantos intervalos entram na média: os últimos seis (dois anos de prova). */
export const INTERVALOS = 6;

const domingoMaisProximo = (dia: string) => {
  const d = diaDaSemana(dia);
  return somarDias(dia, d <= 2 ? -(d + 1) : 6 - d);
};
const media = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

/**
 * Os próximos `n` exames, contando o que tem a 2ª fase em `hoje` ou depois. `passados`: as datas das 2ªs fases já
 * aplicadas (sem as reaplicações regionais), em qualquer ordem.
 */
export function proximosExames(conhecidos: CronogramaConteudo["exames"], passados: string[], hoje: string, n = 4): ProximoExame[] {
  const lista: ProximoExame[] = conhecidos.map((e) => ({
    numero: e.numero,
    primeiraFase: e.primeira_fase,
    segundaFase: e.segunda_fase,
    certeza: e.situacao,
    fonte: e.fonte,
  }));
  const datas = [...new Set([...passados, ...lista.map((e) => e.segundaFase)])].sort();
  if (datas.length < 2 || !lista.length) return lista.filter((e) => e.segundaFase >= hoje).slice(0, n);
  const gaps = datas.slice(1).map((d, i) => difDias(datas[i]!, d));
  const passo = media(gaps.slice(-INTERVALOS));
  const entreFases = media(lista.map((e) => difDias(e.primeiraFase, e.segundaFase)));
  let ultima = lista.at(-1)!;
  // a conta anda pela data sem arredondar, para o erro do domingo não se acumular
  let corrida = 0;
  const base = ultima.segundaFase;
  while (lista.filter((e) => e.segundaFase >= hoje).length < n) {
    corrida += passo;
    const segunda = domingoMaisProximo(somarDias(base, Math.round(corrida)));
    ultima = { numero: ultima.numero + 1, primeiraFase: domingoMaisProximo(somarDias(segunda, -Math.round(entreFases))), segundaFase: segunda, certeza: "previsao", fonte: null };
    lista.push(ultima);
  }
  return lista.filter((e) => e.segundaFase >= hoje).slice(0, n);
}
