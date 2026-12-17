import { describe, expect, it } from "vitest";
import { ALFABETO_CHAVE, gerarChave, normalizarChave } from "../src/games/multi/chave";

const seq = (...xs: number[]) => {
  let i = 0;
  return () => xs[i++ % xs.length];
};

describe("gerarChave", () => {
  it("gera no formato ABC-DEF só com caracteres do alfabeto", () => {
    const chave = gerarChave();
    expect(chave).toMatch(/^[A-Z2-9]{3}-[A-Z2-9]{3}$/);
    for (const c of chave.replace("-", "")) expect(ALFABETO_CHAVE).toContain(c);
  });

  it("é determinística com gerador fixo", () => {
    // índices 0..5 do alfabeto: "2", "3", "4", "5", "6", "7"
    const meio = (i: number) => (i + 0.5) / ALFABETO_CHAVE.length;
    expect(gerarChave(seq(meio(0), meio(1), meio(2), meio(3), meio(4), meio(5)))).toBe("234-567");
    expect(gerarChave(seq(0))).toBe("222-222");
  });

  it("não quebra com 0.999999 nem com 1", () => {
    expect(gerarChave(() => 0.999999)).toBe("ZZZ-ZZZ");
    expect(gerarChave(() => 1)).toBe("ZZZ-ZZZ");
  });
});

describe("normalizarChave", () => {
  it("aceita minúsculas sem hífen", () => {
    expect(normalizarChave("k7p3qx")).toBe("K7P-3QX");
  });

  it("ignora espaços e hífens extras", () => {
    expect(normalizarChave(" K7P - 3QX ")).toBe("K7P-3QX");
  });

  it("extrai a chave de um link com ?sala=", () => {
    expect(normalizarChave("https://grifo.net.br/jogos/flap/?sala=K7P-3QX&x=1")).toBe("K7P-3QX");
    expect(normalizarChave("https://grifo.net.br/jogos/flap/?sala=k7p3qx#topo")).toBe("K7P-3QX");
  });

  it("rejeita entradas inválidas", () => {
    expect(normalizarChave("K0P-3QX")).toBeNull();
    expect(normalizarChave("K7P-3Q")).toBeNull();
    expect(normalizarChave("K7P-3QXX")).toBeNull();
    expect(normalizarChave("IIIIII")).toBeNull();
    expect(normalizarChave("")).toBeNull();
  });
});
