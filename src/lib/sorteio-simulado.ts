// O simulado aleatório: sorteia um exame corrigível, entre os não feitos ou entre todos. Sem nenhum não feito, o
// sorteio é entre todos (refazer). Puro, para testar; a aba de Simulados passa os feitos lidos do navegador.

export interface ExameSorteavel {
  id: string;
  corrigivel: boolean;
}

/** Os exames que entram no sorteio. Pedindo só os não feitos, e já tendo feito todos, entram todos. */
export function candidatosAoSorteio<T extends ExameSorteavel>(exames: T[], feitos: ReadonlySet<string>, incluirFeitos: boolean): T[] {
  const corrigiveis = exames.filter((e) => e.corrigivel);
  if (incluirFeitos) return corrigiveis;
  const naoFeitos = corrigiveis.filter((e) => !feitos.has(e.id));
  return naoFeitos.length ? naoFeitos : corrigiveis;
}

/**
 * Sorteia um item. `evitar` (o último sorteado) só sai de novo se for o único: assim, voltar e sortear outra vez dá
 * outro exame.
 */
export function sortear<T extends { id: string }>(itens: T[], aleatorio: () => number = Math.random, evitar?: string | null): T | undefined {
  const pool = itens.length > 1 && evitar ? itens.filter((e) => e.id !== evitar) : itens;
  if (!pool.length) return undefined;
  return pool[Math.min(pool.length - 1, Math.floor(aleatorio() * pool.length))];
}

const CHAVE_SORTEIO = "grifo:sorteio-simulado";

/**
 * Sorteia lembrando o último sorteado nesta aba (sessionStorage), para voltar e sortear de novo dar outro exame. A aba
 * de Simulados e o resumo do cabeçalho usam a mesma lembrança. Sem armazenamento, pode repetir.
 */
export function sortearSemRepetir<T extends { id: string }>(candidatos: T[]): T | undefined {
  let ultimo: string | null = null;
  try {
    ultimo = sessionStorage.getItem(CHAVE_SORTEIO);
  } catch {
    /* sem armazenamento */
  }
  const e = sortear(candidatos, Math.random, ultimo);
  if (e) {
    try {
      sessionStorage.setItem(CHAVE_SORTEIO, e.id);
    } catch {
      /* idem */
    }
  }
  return e;
}
