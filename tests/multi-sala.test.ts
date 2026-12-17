import { describe, expect, it } from "vitest";
import {
  aliadosVivos,
  apurarVotos,
  bonusDeMoedas,
  colocacoes,
  montarTimes,
  oponentesVivos,
  sortearMapas,
  terminou,
  timesVivos,
} from "../src/games/multi/sala";

const seq = (...xs: number[]) => {
  let i = 0;
  return () => xs[i++ % xs.length];
};

const contagemPorTime = (times: Record<string, number>) => {
  const c: Record<number, number> = {};
  for (const t of Object.values(times)) c[t] = (c[t] ?? 0) + 1;
  return Object.values(c).sort();
};

const ids = ["a", "b", "c", "d", "e", "f", "g"];

describe("montarTimes", () => {
  it("todos contra todos: cada um em seu time, pela posição", () => {
    expect(montarTimes(["a", "b", "c"], "todos")).toEqual({ a: 0, b: 1, c: 2 });
  });

  it("duplas: times de 2 com o último menor se sobrar", () => {
    const t = montarTimes(ids, "duplas", seq(0.1, 0.5, 0.9));
    expect(Object.keys(t).sort()).toEqual([...ids].sort());
    expect(contagemPorTime(t)).toEqual([1, 2, 2, 2]);
  });

  it("trios: times de 3 com o último menor se sobrar", () => {
    const t = montarTimes(ids, "trios", seq(0.3, 0.6));
    expect(Object.keys(t).sort()).toEqual([...ids].sort());
    expect(contagemPorTime(t)).toEqual([1, 3, 3]);
  });

  it("duplas sem embaralhar quando o gerador é 0", () => {
    // Embaralhar com 0 vira [b,c,d,a]: times [b,c] e [d,a]
    expect(montarTimes(["a", "b", "c", "d"], "duplas", () => 0)).toEqual({ a: 1, b: 0, c: 0, d: 1 });
  });

  it("um-contra-todos com jogador único informado", () => {
    expect(montarTimes(["a", "b", "c"], "um-contra-todos", () => 0, "c")).toEqual({ a: 1, b: 1, c: 0 });
  });

  it("um-contra-todos sorteia quando o único não está na lista", () => {
    expect(montarTimes(["a", "b", "c"], "um-contra-todos", () => 0.5, "zz")).toEqual({ a: 1, b: 0, c: 1 });
    expect(montarTimes(["a", "b", "c"], "um-contra-todos", () => 0.99)).toEqual({ a: 1, b: 1, c: 0 });
  });

  it("lista vazia gera times vazios", () => {
    expect(montarTimes([], "todos")).toEqual({});
    expect(montarTimes([], "duplas")).toEqual({});
    expect(montarTimes([], "um-contra-todos")).toEqual({});
  });
});

describe("sortearMapas", () => {
  const mapas = ["p1", "p2", "p3", "p4", "p5", "p6", "p1"];

  it("retorna distintos, no tamanho min(n, únicos), contidos na entrada", () => {
    const r = sortearMapas(mapas, 4, seq(0.2, 0.7, 0.4));
    expect(r).toHaveLength(4);
    expect(new Set(r).size).toBe(4);
    for (const m of r) expect(mapas).toContain(m);
  });

  it("limita ao número de únicos quando há menos que n", () => {
    const r = sortearMapas(["x", "y", "x"], 4, () => 0.3);
    expect(r.sort()).toEqual(["x", "y"]);
  });

  it("lista vazia devolve vazio", () => {
    expect(sortearMapas([], 4, () => 0)).toEqual([]);
  });
});

describe("apurarVotos", () => {
  const opcoes = ["p1", "p2", "p3"];

  it("vencedor claro independe do gerador", () => {
    const votos = { a: "p2", b: "p2", c: "p1" };
    expect(apurarVotos(opcoes, votos, () => 0.99)).toBe("p2");
  });

  it("empate é resolvido pelo sorteio entre os empatados", () => {
    const votos = { a: "p3", b: "p1", c: "p1", d: "p3" };
    expect(apurarVotos(opcoes, votos, () => 0)).toBe("p1");
    expect(apurarVotos(opcoes, votos, () => 0.99)).toBe("p3");
  });

  it("ignora votos para opções que não existem", () => {
    const votos = { a: "xx", b: "xx", c: "xx", d: "p2" };
    expect(apurarVotos(opcoes, votos, () => 0.99)).toBe("p2");
  });

  it("sem votos válidos sorteia entre todas as opções", () => {
    expect(apurarVotos(opcoes, {}, () => 0)).toBe("p1");
    expect(apurarVotos(opcoes, {}, () => 0.99)).toBe("p3");
    expect(apurarVotos(opcoes, { a: "nada" }, () => 0.5)).toBe("p2");
  });

  it("sem opções devolve string vazia", () => {
    expect(apurarVotos([], { a: "p1" })).toBe("");
  });
});

describe("colocacoes", () => {
  it("todos contra todos: ordem inversa da eliminação", () => {
    const times = { a: 0, b: 1, c: 2, d: 3 };
    expect(colocacoes(times, ["c", "a", "d"])).toEqual({ a: 3, b: 1, c: 4, d: 2 });
  });

  it("time com um membro ainda vivo fica em 1º", () => {
    const times = { a: 0, b: 0, c: 1, d: 1 };
    // c e d saem primeiro; a sobra viva, b sai depois
    const r = colocacoes(times, ["c", "d", "b"]);
    expect(r.a).toBe(1);
    expect(r.b).toBe(1);
    expect(r.c).toBe(2);
    expect(r.d).toBe(2);
  });

  it("dois times vivos dividem o 1º e o próximo é o 3º", () => {
    const times = { a: 0, b: 0, c: 1, d: 1, e: 2 };
    const r = colocacoes(times, ["e"]);
    expect(r).toEqual({ a: 1, b: 1, c: 1, d: 1, e: 3 });
    const r2 = colocacoes(times, ["e", "c", "d"]);
    expect(r2.a).toBe(1);
    expect(r2.c).toBe(2);
    expect(r2.e).toBe(3);
  });
});

describe("terminou e timesVivos", () => {
  const times = { a: 0, b: 1, c: 2 };

  it("falso enquanto houver dois times vivos", () => {
    expect(terminou(times, ["c"])).toBe(false);
    expect(timesVivos(times, ["c"])).toEqual([0, 1]);
  });

  it("verdadeiro quando sobra um time", () => {
    expect(terminou(times, ["b", "c"])).toBe(true);
    expect(timesVivos(times, ["b", "c"])).toEqual([0]);
  });

  it("falso para sala com um time só", () => {
    expect(terminou({ a: 0, b: 0 }, ["b"])).toBe(false);
  });
});

describe("bonusDeMoedas", () => {
  it("aplica o percentual por colocação, arredondando para cima", () => {
    expect(bonusDeMoedas(100, 1)).toBe(5);
    expect(bonusDeMoedas(100, 2)).toBe(3);
    expect(bonusDeMoedas(100, 3)).toBe(1);
    expect(bonusDeMoedas(100, 4)).toBe(0);
    expect(bonusDeMoedas(7, 1)).toBe(1);
    expect(bonusDeMoedas(0, 1)).toBe(0);
  });
});

describe("oponentesVivos e aliadosVivos", () => {
  const times = { a: 0, b: 0, c: 1, d: 1, e: 2 };

  it("oponentes são os vivos de outro time", () => {
    expect(oponentesVivos("a", times, [])).toEqual(["c", "d", "e"]);
    expect(oponentesVivos("a", times, ["c", "e"])).toEqual(["d"]);
  });

  it("aliados são os vivos do mesmo time, sem contar quem perguntou", () => {
    expect(aliadosVivos("a", times, [])).toEqual(["b"]);
    expect(aliadosVivos("a", times, ["b"])).toEqual([]);
    expect(aliadosVivos("e", times, [])).toEqual([]);
  });
});
