import { describe, expect, it } from "vitest";
import { candidatosAoSorteio, sortear } from "../src/lib/sorteio-simulado";

const exames = [
  { id: "a", corrigivel: true },
  { id: "b", corrigivel: true },
  { id: "c", corrigivel: false },
  { id: "d", corrigivel: true },
];

describe("simulado aleatório: candidatos", () => {
  it("só os corrigíveis não feitos, por padrão", () => {
    expect(candidatosAoSorteio(exames, new Set(["a"]), false).map((e) => e.id)).toEqual(["b", "d"]);
  });
  it("incluindo os feitos, todos os corrigíveis", () => {
    expect(candidatosAoSorteio(exames, new Set(["a"]), true).map((e) => e.id)).toEqual(["a", "b", "d"]);
  });
  it("com todos feitos, sorteia entre todos (refazer)", () => {
    expect(candidatosAoSorteio(exames, new Set(["a", "b", "d"]), false).map((e) => e.id)).toEqual(["a", "b", "d"]);
  });
  it("o exame sem gabarito nunca entra", () => {
    expect(candidatosAoSorteio(exames, new Set(), true).some((e) => e.id === "c")).toBe(false);
  });
});

describe("simulado aleatório: sortear", () => {
  const itens = [{ id: "a" }, { id: "b" }, { id: "c" }];
  it("usa o número aleatório para escolher, sem sair da lista", () => {
    expect(sortear(itens, () => 0)?.id).toBe("a");
    expect(sortear(itens, () => 0.5)?.id).toBe("b");
    expect(sortear(itens, () => 0.9999)?.id).toBe("c");
    expect(sortear(itens, () => 1)?.id).toBe("c");
  });
  it("não repete o último sorteado, a menos que seja o único", () => {
    for (const r of [0, 0.3, 0.6, 0.99]) expect(sortear(itens, () => r, "b")?.id).not.toBe("b");
    expect(sortear([{ id: "b" }], () => 0, "b")?.id).toBe("b");
  });
  it("lista vazia não sorteia nada", () => {
    expect(sortear([], () => 0.5)).toBeUndefined();
  });
  it("todos os itens podem sair", () => {
    const saiu = new Set<string>();
    for (let i = 0; i < 30; i++) saiu.add(sortear(itens, () => i / 30)!.id);
    expect([...saiu].sort()).toEqual(["a", "b", "c"]);
  });
});
