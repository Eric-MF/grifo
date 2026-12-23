// Dias como "AAAA-MM-DD", sem hora nem fuso: as contas são em UTC, para o horário de verão não mudar o dia.
const DIA_MS = 86_400_000;
const ms = (dia: string) => Date.parse(`${dia}T00:00:00Z`);

export const somarDias = (dia: string, n: number) => new Date(ms(dia) + n * DIA_MS).toISOString().slice(0, 10);
/** quantos dias vão de `a` até `b` (negativo se `b` vem antes) */
export const difDias = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DIA_MS);
/** 0 = segunda … 6 = domingo */
export const diaDaSemana = (dia: string) => (new Date(ms(dia)).getUTCDay() + 6) % 7;
export const segundaDe = (dia: string) => somarDias(dia, -diaDaSemana(dia));
export const maisTarde = (a: string, b: string) => (a > b ? a : b);
export const ehDia = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(ms(s)) && new Date(ms(s)).toISOString().startsWith(s);

export const DIAS_CURTOS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"] as const;
export const DIAS_LONGOS = ["Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado", "Domingo"] as const;
export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"] as const;

/** "04/01" */
export const diaMes = (dia: string) => `${dia.slice(8)}/${dia.slice(5, 7)}`;
/** "28 de fevereiro de 2027" ("1º de março" no primeiro dia) */
export function porExtenso(dia: string, comAno = true): string {
  const [a, m, d] = dia.split("-").map(Number) as [number, number, number];
  return `${d === 1 ? "1º" : d} de ${MESES[m - 1]}${comAno ? ` de ${a}` : ""}`;
}
/** "4 a 10 de janeiro", "28 de dezembro a 3 de janeiro" */
export function intervalo(de: string, ate: string): string {
  const [d1, m1] = [Number(de.slice(8)), de.slice(5, 7)];
  return m1 === ate.slice(5, 7) ? `${d1 === 1 ? "1º" : d1} a ${porExtenso(ate, false)}` : `${porExtenso(de, false)} a ${porExtenso(ate, false)}`;
}
/** 125 → "2h05"; 40 → "40 min" */
export function duracao(min: number): string {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, "0") : ""}`;
}
