import { beforeEach, describe, expect, it } from "vitest";
import { CHAVE_RECENTES, esquecerSala, haQuanto, lembrarSala, lerRecentes } from "../src/games/multi/recentes";

// um localStorage de mentira (o vitest roda sem navegador)
const dados = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => dados.get(k) ?? null,
  setItem: (k: string, v: string) => void dados.set(k, v),
  removeItem: (k: string) => void dados.delete(k),
  clear: () => dados.clear(),
  key: () => null,
  length: 0,
} as Storage;

describe("salas recentes do jogo online", () => {
  beforeEach(() => dados.clear());
  it("guarda as 3 últimas, a mais recente primeiro, sem repetir", () => {
    lembrarSala({ chave: "AAA-AAA", host: "Ana", sua: false }, 1);
    lembrarSala({ chave: "BBB-BBB", host: "", sua: true }, 2);
    lembrarSala({ chave: "CCC-CCC", host: "Caio", sua: false }, 3);
    lembrarSala({ chave: "AAA-AAA", host: "Ana", sua: false }, 4);
    lembrarSala({ chave: "DDD-DDD", host: "Davi", sua: false }, 5);
    expect(lerRecentes().map((r) => r.chave)).toEqual(["DDD-DDD", "AAA-AAA", "CCC-CCC"]);
  });
  it("esquece uma sala", () => {
    lembrarSala({ chave: "AAA-AAA", host: "Ana", sua: false }, 1);
    lembrarSala({ chave: "BBB-BBB", host: "", sua: true }, 2);
    expect(esquecerSala("BBB-BBB").map((r) => r.chave)).toEqual(["AAA-AAA"]);
    expect(lerRecentes().map((r) => r.chave)).toEqual(["AAA-AAA"]);
  });
  it("ignora o que foi mexido no navegador", () => {
    dados.set(CHAVE_RECENTES, JSON.stringify([{ chave: "<script>", em: 1 }, { chave: "aaa aaa", host: "Ana‮", em: 2 }, "lixo", null, { chave: "BBB-BBB" }]));
    expect(lerRecentes()).toEqual([{ chave: "AAA-AAA", host: "Ana", sua: false, em: 2 }]);
    dados.set(CHAVE_RECENTES, "{quebrado");
    expect(lerRecentes()).toEqual([]);
  });
  it("diz há quanto tempo", () => {
    const h = 3600000;
    expect(haQuanto(0, 5 * 60000)).toBe("agora há pouco");
    expect(haQuanto(0, 25 * 60000)).toBe("há 25 min");
    expect(haQuanto(0, 3 * h)).toBe("há 3 h");
    expect(haQuanto(0, 30 * h)).toBe("ontem");
    expect(haQuanto(0, 100 * h)).toBe("há 4 dias");
  });
});
