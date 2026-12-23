import { describe, expect, it } from "vitest";
import { BADGES, lerBadges, maisPerto, montarBadges, type ValoresBadges } from "../src/lib/estatisticas/badges.ts";
import { calendario, semanaDe } from "../src/lib/estatisticas/desempenho.ts";

const AGORA = Date.UTC(2026, 11, 22, 15);
const DIA = 86_400_000;
const zero = Object.fromEntries(BADGES.map((b) => [b.id, 0])) as unknown as ValoresBadges;
const doId = (r: ReturnType<typeof montarBadges>, id: string) => r.badges.find((b) => b.id === id)!;

describe("badges", () => {
  it("todo badge tem cinco metas crescentes e nome próprio", () => {
    for (const b of BADGES) expect([...b.metas].sort((x, y) => x - y)).toEqual([...b.metas]);
    expect(new Set(BADGES.map((b) => b.nome)).size).toBe(BADGES.length);
  });
  it("na primeira vez, o que já estava feito entra sem data e sem “Novo!”", () => {
    const r = montarBadges({ ...zero, "mao-na-massa": 300, "nota-alta": 7.9999999 }, null, AGORA);
    expect(doId(r, "mao-na-massa")).toMatchObject({ nivel: 2, quando: [0, 0], novo: false, texto: "300 de 1.000 respostas" });
    // a soma dos centésimos não tira o nível
    expect(doId(r, "nota-alta").nivel).toBe(3);
    expect(r.mudou).toMatchObject({ "mao-na-massa": [0, 0] });
  });
  it("sem nada feito, a primeira vez já fica marcada: o próximo nível sai com data", () => {
    const primeira = montarBadges(zero, null, AGORA);
    expect(primeira.mudou).toEqual({});
    const depois = montarBadges({ ...zero, "prova-completa": 1 }, primeira.mudou, AGORA + DIA);
    expect(doId(depois, "prova-completa")).toMatchObject({ nivel: 1, quando: [AGORA + DIA], novo: true });
    // dois dias depois, já não é novidade, e nada mais há para gravar
    const velho = montarBadges({ ...zero, "prova-completa": 1 }, depois.mudou, AGORA + 4 * DIA);
    expect(doId(velho, "prova-completa").novo).toBe(false);
    expect(velho.mudou).toBeNull();
  });
  it("o nível conquistado fica, mesmo quando a conta cai (só os 30 últimos simulados ficam guardados)", () => {
    const r = montarBadges({ ...zero, "na-nota": 1 }, { "na-nota": [1, 2, 3] }, AGORA);
    expect(doId(r, "na-nota")).toMatchObject({ nivel: 3, texto: "1 de 10 aprovações" });
  });
  it("nas sequências, o nível é da melhor marca e o que falta é da que está correndo", () => {
    const r = montarBadges({ ...zero, "em-dia": { melhor: 29, agora: 4 } }, {}, AGORA);
    expect(doId(r, "em-dia")).toMatchObject({ nivel: 3, melhor: 29, texto: "4 de 30 dias seguidos" });
    expect(doId(r, "em-dia").progresso).toBeCloseTo(4 / 30);
  });
  it("no nível máximo não falta nada, e o mais perto é o de maior progresso entre os outros", () => {
    const r = montarBadges({ ...zero, "nota-alta": 10, "mao-na-massa": 900, "peca-forte": 3.4 }, {}, AGORA);
    expect(doId(r, "nota-alta")).toMatchObject({ nivel: 5, progresso: 1, texto: "10,00 na nota: nível máximo" });
    expect(doId(r, "peca-forte").texto).toBe("3,40 de 3,50 na peça");
    expect(maisPerto(r.badges)!.id).toBe("peca-forte");
    expect(maisPerto(montarBadges(zero, {}, AGORA).badges)).toBeNull();
  });
  it("diz o que falta quando é quase nada, a melhor nota com a próxima meta e, no zero, por onde começar", () => {
    const r = montarBadges({ ...zero, "em-dia": { melhor: 29, agora: 29 }, "nota-alta": 8.1, "prova-completa": 8, "peca-dominada": 2, "mao-na-massa": 998 }, {}, AGORA);
    expect(doId(r, "em-dia")).toMatchObject({ texto: "Falta 1 dia seguido para Platina", falta: "falta 1 dia" });
    expect(doId(r, "mao-na-massa")).toMatchObject({ texto: "Faltam 2 respostas para Ouro", falta: "faltam 2 respostas" });
    expect(doId(r, "nota-alta")).toMatchObject({ texto: "Melhor nota 8,10. Platina com 9,00", falta: "falta 0,90 ponto" });
    expect(doId(r, "prova-completa")).toMatchObject({ texto: "8 de 10 simulados", falta: "faltam 2 simulados" });
    expect(doId(r, "peca-dominada").texto).toBe("2 de 3 partes");
    expect(doId(r, "nos-jogos").texto).toBe("Jogue uma partida para começar");
    for (const b of montarBadges(zero, {}, AGORA).badges) expect(b.texto).toMatch(/ para começar$/);
  });
  it("lê só o que tem a forma certa", () => {
    expect(lerBadges(null)).toBeNull();
    expect(lerBadges({ "em-dia": [1, "x", -3, 2], outro: [1], "na-nota": "3" })).toEqual({ "em-dia": [1, 2] });
  });
});

describe("a semana", () => {
  const at = { v: 1 as const, dias: { "2026-12-21": { a: 3, e: 1, ms: 0, c: {}, p: {} }, "2026-12-20": { a: 1, e: 0, ms: 0, c: {}, p: {} } } };
  it("vai de segunda a domingo, com os dias depois de hoje vazios", () => {
    const s = semanaDe(calendario(at, [], [], new Date(2026, 11, 22, 10)));
    expect(s.map((d) => d.dia)).toEqual(["21", "22", "23", "24", "25", "26", "27"].map((d) => `2026-12-${d}`));
    expect(s.map((d) => d.futuro)).toEqual([false, false, true, true, true, true, true]);
    expect(s[0]).toMatchObject({ respostas: 4, acertos: 3 });
  });
  it("no domingo, a semana é a que termina nele; o recuo leva à anterior", () => {
    const cal = calendario(at, [], [], new Date(2026, 11, 20, 10));
    expect(semanaDe(cal).map((d) => d.dia).at(-1)).toBe("2026-12-20");
    expect(semanaDe(cal)[6]).toMatchObject({ respostas: 1, futuro: false });
    expect(semanaDe(cal, 1)[0]!.dia).toBe("2026-12-07");
  });
});
