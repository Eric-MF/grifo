import { beforeEach, describe, expect, it, vi } from "vitest";
import itens from "../src/content/generated/perguntas-itens.json";
import leisTexto from "../content/leis-texto/cpp.json";
import { buildLexico, citacaoAtende, parseDispositivo, type Citacao } from "../src/lib/correcao/citacoes.ts";
import leis from "../src/content/generated/leis.json";
import { artigoDe, codigoDe, dispositivoEscrito, montarErradas, type TeseParaErradas } from "../src/quiz/erradasDoFacil.ts";
import type { PerguntaTese } from "../src/quiz/types.ts";

const lex = buildLexico(leis as unknown as Parameters<typeof buildLexico>[0]);
const ler = (s: string) => parseDispositivo(s, lex)!;
const teses = itens as unknown as PerguntaTese[];

describe("alternativas erradas dos três degraus", () => {
  // passa por todas as teses: com a máquina ocupada, os 5 s de praxe não bastam
  it("nenhuma errada é também uma resposta aceita, em nenhum degrau", () => {
    const ruins: string[] = [];
    for (const p of teses)
      for (const [degrau, lista] of Object.entries(p.erradas))
        for (const e of lista) {
          const certo = ler(p.artigos[0]!);
          // o artigo inteiro aceito por tolerância ("art. 28-A" onde a resposta é o § 2º, IV) não barra as outras divisões dele
          const exatas = p.artigos.map(ler).filter((a, i) => i === 0 || !citacaoAtende(a, certo));
          if (exatas.some((a) => citacaoAtende(a, ler(e)) || citacaoAtende(ler(e), a))) ruins.push(`${p.id} ${degrau} ${e}`);
        }
    expect(ruins).toEqual([]);
  }, 30_000);
  it("Fácil 1: cada alternativa é de um código, ou das súmulas de um tribunal, diferente", () => {
    const ruins = teses.filter((p) => new Set([p.artigos[0]!, ...p.erradas.codigos].map((a) => codigoDe(ler(a)))).size !== p.erradas.codigos.length + 1);
    expect(ruins.map((p) => p.id)).toEqual([]);
    expect(Math.min(...teses.map((p) => p.erradas.codigos.length))).toBeGreaterThanOrEqual(3);
  });

  // a lei que o site ainda não tem não dá os degraus 2 e 3: ficam as do degrau 1
  const comLei = teses.filter((p) => p.erradas.dispositivos.join() !== p.erradas.codigos.join());
  it("Fácil 2: o mesmo código e artigos diferentes, também entre si", () => {
    expect(teses.length - comLei.length).toBeLessThan(10);
    const ruins = comLei.filter((p) => {
      const certo = ler(p.artigos[0]!);
      const cs = p.erradas.artigos.map(ler);
      return cs.length < 3 || cs.some((c) => codigoDe(c) !== codigoDe(certo)) || new Set([certo, ...cs].map(artigoDe)).size !== cs.length + 1;
    });
    expect(ruins.map((p) => `${p.id} ${p.artigos[0]}: ${p.erradas.artigos.join(" · ")}`)).toEqual([]);
  });
  it("Fácil 3: o mesmo artigo; sem divisão que sirva, os números mais próximos", () => {
    const temDivisao = (c: Citacao) => c.tipo === "art" && c.pars.length + c.incs.length + c.als.length > 0;
    const ruins = comLei.filter((p) => {
      const certo = ler(p.artigos[0]!);
      const cs = p.erradas.dispositivos.map(ler);
      if (cs.length < 3 || cs.some((c) => codigoDe(c) !== codigoDe(certo))) return true;
      // sem divisão no gabarito, nenhuma errada é uma divisão do próprio artigo (ela conteria a resposta certa)
      return !temDivisao(certo) && cs.some((c) => artigoDe(c) === artigoDe(certo));
    });
    expect(ruins.map((p) => `${p.id} ${p.artigos[0]}: ${p.erradas.dispositivos.join(" · ")}`)).toEqual([]);
    // com divisão, em regra as quatro são do mesmo artigo (os outros têm só uma ou duas divisões além da certa)
    const divididas = comLei.filter((p) => temDivisao(ler(p.artigos[0]!)));
    const doArtigo = divididas.filter((p) => p.erradas.dispositivos.filter((d) => artigoDe(ler(d)) === artigoDe(ler(p.artigos[0]!))).length >= 3);
    expect(doArtigo.length / divididas.length).toBeGreaterThan(0.75);
  });
});

describe("montarErradas", () => {
  const cpp = [...new Set(leisTexto.blocos.filter((b) => "disp" in b && b.disp && !b.superada).map((b) => (b as { disp: string }).disp))];
  const base = { aceitos: [["zzz"]], assuntos: [], gabarito: "" };
  const tese = (id: string, artigo: string, m: Partial<TeseParaErradas> = {}): TeseParaErradas => ({ id, parte: id, tese: id, artigos: [artigo], ...base, ...m });
  const acervo = { lex, apelido: (d: string) => d, leis: new Map([["cpp", cpp]]), sumulas: new Map([["stj", [231, 232, 233, 234, 235].map((n) => ({ n, penal: true }))]]), temTese: () => false };

  it("escreve a âncora da lei como citação", () => {
    expect(dispositivoEscrito("art593.i3.ab", "cpp")).toBe("art. 593, III, alínea b, cpp");
    expect(dispositivoEscrito("art386.pu.i1", "cpp")).toBe("art. 386, parágrafo único, I, cpp");
    expect(dispositivoEscrito("art28-a.p2", "cpp")).toBe("art. 28-A, § 2, cpp");
    expect(dispositivoEscrito("art1.x9", "cpp")).toBeNull();
  });
  it("no degrau 3, as irmãs mais próximas vêm primeiro", () => {
    const e = montarErradas([tese("a", "art. 593, III, d, CPP")], acervo).get("a")!;
    expect(e.dispositivos.slice(0, 3)).toEqual(["art. 593, III, alínea c, cpp", "art. 593, III, alínea b, cpp", "art. 593, III, alínea a, cpp"]);
    // a súmula e o artigo citado inteiro: os números mais próximos
    const outros = montarErradas([tese("s", "Súmula 231 STJ"), tese("c", "art. 414, CPP")], acervo);
    expect(outros.get("s")!.dispositivos.slice(0, 2)).toEqual(["Súmula 232 STJ", "Súmula 233 STJ"]);
    expect(outros.get("c")!.dispositivos.slice(0, 2)).toEqual(["art. 413, cpp", "art. 415, cpp"]);
  });
  it("o que o gabarito cita e o que trata do mesmo assunto ficam de fora", () => {
    const e = montarErradas(
      [
        tese("a", "art. 593, III, d, CPP", { gabarito: "Cabe também o art. 593, III, c, do CPP, e o art. 600 do CPP.", assuntos: ["apelacao"] }),
        tese("b", "art. 600, CPP"),
        tese("d", "art. 599, CPP", { assuntos: ["apelacao"] }),
        tese("e", "art. 581, IV, CPP"),
      ],
      acervo,
    ).get("a")!;
    expect(e.dispositivos).not.toContain("art. 593, III, alínea c, cpp");
    expect(e.artigos).toContain("art. 581, IV, CPP");
    expect(e.artigos.join()).not.toMatch(/art\. (599|600)\b/);
  });
});

describe("degraus fora do modo automático", () => {
  const guardado = new Map<string, string>();
  beforeEach(() => {
    guardado.clear();
    vi.stubGlobal("localStorage", { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v), removeItem: (k: string) => void guardado.delete(k) });
    vi.stubGlobal("window", { localStorage });
    return () => vi.unstubAllGlobals();
  });
  it("sobem com 4 acertos em 5, descem com 3 erros em 5 e cada tipo guarda o seu", async () => {
    const { anotarNoDegrau, lerDegrau } = await import("../src/quiz/facil.ts");
    const n = (c: "peca-detalhe" | "discursiva", xs: boolean[]) => xs.map((x) => anotarNoDegrau(c, x)).at(-1);
    expect(n("discursiva", [true, true, false, true, true])).toEqual({ sub: 2, passo: 1 });
    expect(lerDegrau("peca-detalhe").sub).toBe(1);
    expect(n("discursiva", [false, false, false])).toEqual({ sub: 1, passo: -1 });
    expect(n("discursiva", [false, false, false, false])).toEqual({ sub: 1, passo: 0 });
    expect(n("discursiva", Array(8).fill(true))).toEqual({ sub: 3, passo: 1 });
    // no 3, os acertos não levam a lugar nenhum
    expect(n("discursiva", Array(9).fill(true))).toEqual({ sub: 3, passo: 0 });
  });
});
