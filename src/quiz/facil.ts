// Os três degraus do Fácil, em "Por dentro da peça" e nas "Questões discursivas". A pergunta é sempre a mesma (em que
// dispositivo se apoia a tese); o que muda é a distância entre as alternativas:
//   - Fácil 1: códigos e súmulas diferentes;
//   - Fácil 2: o mesmo código (ou as súmulas do mesmo tribunal), artigos diferentes;
//   - Fácil 3: o mesmo artigo, parágrafos, incisos e alíneas diferentes. O artigo que não tem divisão, e a súmula, vêm
//     com os números mais próximos.
// O degrau não aparece na tela, nem com aviso: ele sobe e desce sozinho, pela mesma regra dos níveis (src/quiz/passagem.ts). No
// modo automático, ele faz parte da escada (automatico.ts); fora dele, o degrau de cada tipo fica guardado aqui.
import { gravarJSON, lerJSON } from "@/lib/storage";
import { julgar } from "./passagem";
import type { Categoria, SubFacil } from "./types";

export const TIPOS_COM_DEGRAUS: readonly Categoria[] = ["peca-detalhe", "discursiva"];
export const temDegraus = (c: Categoria | undefined) => !!c && TIPOS_COM_DEGRAUS.includes(c);

export interface DegrauFacil {
  sub: SubFacil;
  /** os resultados neste degrau, o mais recente por último */
  ultimas: boolean[];
}
export const DEGRAU_INICIAL: DegrauFacil = { sub: 1, ultimas: [] };

/** A resposta no Fácil: sobe até o 3 e desce até o 1. `passo` diz se o degrau mudou. */
export function registrarNoDegrau(d: DegrauFacil, acertou: boolean): { estado: DegrauFacil; passo: -1 | 0 | 1 } {
  const { ultimas, passo } = julgar(d.ultimas, acertou, d.sub > 1);
  const sub = Math.min(3, d.sub + passo) as SubFacil;
  // no último degrau não há para onde subir: a janela segue correndo
  if (passo === 1 && sub === d.sub) return { estado: { sub, ultimas: [...d.ultimas, acertou].slice(-4) }, passo: 0 };
  return { estado: { sub, ultimas }, passo };
}

const CHAVE = "grifo:quiz:facil";
type Guardado = Partial<Record<Categoria, DegrauFacil>>;

/** O degrau de um tipo fora do modo automático. */
export function lerDegrau(c: Categoria): DegrauFacil {
  const d = lerJSON<Guardado>(CHAVE, {})[c];
  return d && [1, 2, 3].includes(d.sub) && Array.isArray(d.ultimas) ? d : DEGRAU_INICIAL;
}

/** Guarda a resposta no Fácil fora do modo automático e diz se o degrau mudou. */
export function anotarNoDegrau(c: Categoria, acertou: boolean): { sub: SubFacil; passo: -1 | 0 | 1 } {
  const r = registrarNoDegrau(lerDegrau(c), acertou);
  gravarJSON(CHAVE, { ...lerJSON<Guardado>(CHAVE, {}), [c]: r.estado });
  return { sub: r.estado.sub, passo: r.passo };
}
