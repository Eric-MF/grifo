import { describe, expect, it } from "vitest";
import { citacaoAtende, extrairCitacoes, parseDispositivo } from "../src/lib/correcao/citacoes.ts";
import { normalize } from "../src/lib/correcao/normalize.ts";
import { ctx } from "./helpers.ts";

const cits = (s: string) => extrairCitacoes(normalize(s), ctx.lex);
const atende = (spec: string, texto: string) => {
  const e = parseDispositivo(spec, ctx.lex)!;
  return cits(texto).some((c) => citacaoAtende(e, c));
};

// O artigo citado sem "art.", como se escreve no campo de fundamento dos Jogos: vale também na correção do simulado.
describe("artigo sem a palavra art.", () => {
  it("número, parágrafo e a lei logo depois", () => {
    expect(cits("Memoriais 403, §3º cpp")).toMatchObject([{ art: "403", pars: ["3"], diploma: "cpp" }]);
    expect(atende("art. 403, § 3º, CPP", "memoriais 403, §3º cpp")).toBe(true);
    expect(atende("art. 403, § 3º, CPP", "Memoriais, com fundamento no 403, § 3º, do Código de Processo Penal")).toBe(true);
  });
  it("com inciso romano e alínea", () => {
    expect(atende("art. 107, IV, CP", "extinta a punibilidade (107, IV, do CP)")).toBe(true);
    expect(atende("art. 593, III, d, CPP", "apelação, 593, III, d, CPP")).toBe(true);
  });
  it("o parágrafo continua exigido", () => {
    expect(atende("art. 403, § 3º, CPP", "memoriais 403 cpp")).toBe(false);
  });
  it("número que não é artigo não vira citação", () => {
    for (const t of ["4 anos de reclusão", "1ª Vara Criminal de Florianópolis", "Lei 9.099/95", "Súmula 700 do STF", "em 17 de julho de 2015"])
      expect(cits(t).filter((c) => c.tipo === "art")).toEqual([]);
    expect(cits("art. 44 do CP e 69 da LEP")).toHaveLength(1);
  });
  it("o artigo com art. continua igual", () => {
    expect(cits("art. 403, § 3º, do CPP")).toMatchObject([{ art: "403", pars: ["3"], diploma: "cpp" }]);
  });
});
