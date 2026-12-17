// Lógica pura da sala do jogo online e dos resultados da partida (sem DOM e sem React).

/** Modo de jogo da sala. */
export type Modo = "todos" | "duplas" | "trios" | "um-contra-todos";

/** Modos disponíveis, com nome, descrição e mínimo de jogadores. */
export const MODOS: { id: Modo; nome: string; descricao: string; minimo: number }[] = [
  { id: "todos", nome: "Todos contra todos", descricao: "Cada um por si: vence quem ficar de pé por último.", minimo: 2 },
  { id: "duplas", nome: "Duplas", descricao: "Times de dois: vence a dupla que tiver alguém de pé por último.", minimo: 3 },
  { id: "trios", nome: "Trios", descricao: "Times de três: vence o trio que tiver alguém de pé por último.", minimo: 4 },
  { id: "um-contra-todos", nome: "Todos contra um", descricao: "Um jogador sozinho contra todos os outros juntos.", minimo: 2 },
];

/** Times: id do jogador → número do time. */
export type Times = Record<string, number>;

// Embaralha uma cópia com Fisher–Yates usando o gerador dado.
const embaralhar = <T>(itens: readonly T[], aleatorio: () => number): T[] => {
  const copia = [...itens];
  for (let i = copia.length - 1; i >= 1; i--) {
    const j = Math.min(i, Math.floor(aleatorio() * (i + 1)));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
};

/** Divide os jogadores em times conforme o modo; em "um-contra-todos" o sozinho é `unico` ou sorteado. */
export function montarTimes(ids: string[], modo: Modo, aleatorio: () => number = Math.random, unico?: string): Times {
  const times: Times = {};
  if (modo === "todos") {
    ids.forEach((id, i) => (times[id] = i));
    return times;
  }
  if (modo === "um-contra-todos") {
    if (ids.length === 0) return {};
    const sozinho =
      unico !== undefined && ids.includes(unico)
        ? unico
        : ids[Math.min(ids.length - 1, Math.floor(aleatorio() * ids.length))];
    for (const id of ids) times[id] = id === sozinho ? 0 : 1;
    return times;
  }
  const tamanho = modo === "duplas" ? 2 : 3;
  embaralhar(ids, aleatorio).forEach((id, i) => (times[id] = Math.floor(i / tamanho)));
  return times;
}

/** Sorteia até `n` mapas distintos entre os disponíveis. */
export function sortearMapas(disponiveis: string[], n = 4, aleatorio: () => number = Math.random): string[] {
  const unicos = [...new Set(disponiveis)];
  return embaralhar(unicos, aleatorio).slice(0, Math.max(0, Math.min(n, unicos.length)));
}

/** Apura os votos; empate é desfeito por sorteio entre os empatados (ou entre todas as opções, sem votos válidos). */
export function apurarVotos(opcoes: string[], votos: Record<string, string>, aleatorio: () => number = Math.random): string {
  if (opcoes.length === 0) return "";
  const contagem = new Map<string, number>(opcoes.map((o) => [o, 0]));
  for (const v of Object.values(votos)) {
    if (contagem.has(v)) contagem.set(v, (contagem.get(v) ?? 0) + 1);
  }
  const maximo = Math.max(...contagem.values());
  const empatados = opcoes.filter((o) => contagem.get(o) === maximo);
  return empatados[Math.min(empatados.length - 1, Math.floor(aleatorio() * empatados.length))];
}

/** Números dos times que ainda têm algum jogador fora de `eliminados`, em ordem crescente. */
export function timesVivos(times: Times, eliminados: readonly string[]): number[] {
  const fora = new Set(eliminados);
  const vivos = new Set<number>();
  for (const [id, time] of Object.entries(times)) if (!fora.has(id)) vivos.add(time);
  return [...vivos].sort((a, b) => a - b);
}

/** Verdadeiro quando a sala tem pelo menos dois times e no máximo um ainda está de pé. */
export function terminou(times: Times, eliminados: readonly string[]): boolean {
  const total = new Set(Object.values(times)).size;
  return total >= 2 && timesVivos(times, eliminados).length <= 1;
}

/** Classificação por time (competição: 1, 1, 3…) a partir da ordem de eliminação; times vivos ficam em 1º. */
export function colocacoes(times: Times, eliminados: readonly string[]): Record<string, number> {
  // Índice de saída de cada jogador; o maior índice vence em caso de repetição.
  const saida = new Map<string, number>();
  eliminados.forEach((id, i) => saida.set(id, i));

  const membrosPorTime = new Map<number, string[]>();
  for (const [id, time] of Object.entries(times)) {
    membrosPorTime.set(time, [...(membrosPorTime.get(time) ?? []), id]);
  }

  // Saída do time: maior índice entre os membros, ou Infinity se algum ainda está vivo.
  const saidaDoTime = new Map<number, number>();
  for (const [time, membros] of membrosPorTime) {
    const indices = membros.map((m) => saida.get(m));
    saidaDoTime.set(
      time,
      indices.every((i) => i !== undefined) ? Math.max(...(indices as number[])) : Infinity,
    );
  }

  // Ranking de competição: 1 + quantos times saíram depois.
  const rankDoTime = new Map<number, number>();
  for (const [time, saiu] of saidaDoTime) {
    let depois = 0;
    for (const outro of saidaDoTime.values()) if (outro > saiu) depois++;
    rankDoTime.set(time, depois + 1);
  }

  const resultado: Record<string, number> = {};
  for (const [id, time] of Object.entries(times)) resultado[id] = rankDoTime.get(time) ?? 0;
  return resultado;
}

/** Bônus de moedas por colocação (1º a 3º lugar). */
export const BONUS_COLOCACAO: Record<number, number> = { 1: 0.05, 2: 0.03, 3: 0.01 };

/** Moedas extras pela colocação, arredondadas para cima. */
export function bonusDeMoedas(moedas: number, lugar: number): number {
  const pct = BONUS_COLOCACAO[lugar] ?? 0;
  if (pct === 0 || moedas <= 0) return 0;
  return Math.ceil(moedas * pct);
}

/** Jogadores vivos de outro time que `eu` enfrenta. */
export function oponentesVivos(eu: string, times: Times, eliminados: readonly string[]): string[] {
  const fora = new Set(eliminados);
  const meuTime = times[eu];
  return Object.keys(times).filter((id) => times[id] !== meuTime && !fora.has(id));
}

/** Jogadores vivos do mesmo time de `eu`, sem contar `eu`. */
export function aliadosVivos(eu: string, times: Times, eliminados: readonly string[]): string[] {
  const fora = new Set(eliminados);
  const meuTime = times[eu];
  return Object.keys(times).filter((id) => id !== eu && times[id] === meuTime && !fora.has(id));
}
