// A chave da sala do jogo online: 6 caracteres sem os que se confundem (0/O, 1/I/L), mostrada como "K7P-3QX".
export const ALFABETO_CHAVE = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

// Escolhe um caractere do alfabeto, com o índice limitado ao intervalo válido.
const sortearCaractere = (aleatorio: () => number): string => {
  const i = Math.floor(aleatorio() * ALFABETO_CHAVE.length);
  return ALFABETO_CHAVE[Math.min(ALFABETO_CHAVE.length - 1, Math.max(0, i))];
};

/** Gera uma chave nova no formato "ABC-DEF". */
export function gerarChave(aleatorio: () => number = Math.random): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += sortearCaractere(aleatorio);
  return `${s.slice(0, 3)}-${s.slice(3)}`;
}

/** Aceita o texto digitado ou colado (inclui links com ?sala=) e devolve a chave formatada, ou null se inválida. */
export function normalizarChave(texto: string): string | null {
  let bruto = texto;
  const pos = texto.indexOf("sala=");
  if (pos >= 0) bruto = texto.slice(pos + 5).split(/[&#]/)[0];
  const limpo = bruto.toUpperCase().replace(/[\s\-._]/g, "");
  if (limpo.length !== 6) return null;
  for (const c of limpo) if (!ALFABETO_CHAVE.includes(c)) return null;
  return `${limpo.slice(0, 3)}-${limpo.slice(3)}`;
}
