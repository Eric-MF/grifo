// A regra de passagem de nível, uma só para tudo: o modo automático (src/quiz/automatico.ts) e os três degraus do Fácil
// (src/quiz/facil.ts). Olha as últimas respostas do degrau atual: sobe com acertos, desce com erros.
export const ACERTOS_PARA_SUBIR = 4;
export const JANELA_PARA_SUBIR = 5;
export const ERROS_PARA_DESCER = 3;

/** Registra a resposta no degrau: `passo` 1 sobe, -1 desce, 0 fica; ao mudar de degrau, a janela recomeça. */
export function julgar(antes: readonly boolean[], acertou: boolean, podeDescer: boolean): { ultimas: boolean[]; passo: -1 | 0 | 1 } {
  const ultimas = [...antes, acertou].slice(-JANELA_PARA_SUBIR);
  if (podeDescer && ultimas.filter((x) => !x).length >= ERROS_PARA_DESCER) return { ultimas: [], passo: -1 };
  if (ultimas.filter(Boolean).length >= ACERTOS_PARA_SUBIR) return { ultimas: [], passo: 1 };
  return { ultimas, passo: 0 };
}
