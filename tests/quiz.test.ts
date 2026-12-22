import { describe, expect, it, vi } from "vitest";

// O quiz usa os JSON gerados; o cliente de correção lê leis/peças de lá.
vi.mock("@/lib/storage", () => ({ lerJSON: (_: string, d: unknown) => d, gravarJSON: () => true }));

const { GERADORES } = await import("../src/quiz/geradores/index.ts");
const { gerarPergunta } = await import("../src/quiz/banco.ts");
const { corrigirResposta, nomePeca } = await import("../src/quiz/verificar.ts");
const { contextoCorrecao } = await import("../src/lib/correcao/cliente.ts");
const { parseDispositivo } = await import("../src/lib/correcao/citacoes.ts");

describe.each(GERADORES.map((g) => g.id))("gerador %s", (id) => {
  const perguntas = Array.from({ length: 30 }, (_, s) => gerarPergunta(id, s * 7919 + 1));

  it("gera casos variados", () => {
    expect(new Set(perguntas.map((p) => p.caso)).size).toBeGreaterThan(5);
  });
  it("peça existe no catálogo e fundamentos são reconhecidos", () => {
    const ctx = contextoCorrecao();
    for (const p of perguntas) {
      expect(ctx.pecas[p.resposta.peca], p.resposta.peca).toBeTruthy();
      for (const f of p.resposta.fundamentos) {
        const c = parseDispositivo(f, ctx.lex);
        expect(c, f).toBeTruthy();
        if (c?.tipo === "art") expect(c.diploma, f).toBeTruthy();
      }
      for (const d of p.distratores ?? []) expect(ctx.pecas[d], d).toBeTruthy();
    }
  });
  it("está completo: sem TODO e com distratores para o nível fácil", () => {
    for (const p of perguntas) {
      expect(JSON.stringify(p), "texto com TODO").not.toMatch(/\bTODO\b/);
      expect(p.distratores?.length ?? 0, "distratores").toBeGreaterThanOrEqual(2);
    }
  });
  it("a resposta esperada, digitada, é aceita no nível difícil", () => {
    for (const p of perguntas.slice(0, 5)) {
      const r = corrigirResposta(p, 3, { peca: nomePeca(p.resposta.peca), fundamento: p.resposta.fundamentos[0] });
      expect(r.acertou, `${p.id} ${p.resposta.fundamentos[0]}`).toBe(true);
    }
  });
});

describe("corrigirResposta", () => {
  const p = gerarPergunta("rese", 12345);
  it("médio aceita só o artigo; difícil exige o inciso", () => {
    expect(corrigirResposta(p, 2, { peca: "RESE", fundamento: "art. 581 do CPP" }).acertou).toBe(true);
    expect(corrigirResposta(p, 3, { peca: "RESE", fundamento: "art. 581 do CPP" }).acertou).toBe(false);
  });
  it("peça errada não passa", () => {
    expect(corrigirResposta(p, 2, { peca: "apelação", fundamento: "art. 581 do CPP" }).acertou).toBe(false);
  });
  it("contrarrazões não é aceita como apelação", () => {
    const a = gerarPergunta("apelacao", 1);
    expect(corrigirResposta(a, 2, { peca: "contrarrazões de apelação", fundamento: "art. 593 CPP" }).acertouPeca).toBe(false);
    expect(corrigirResposta(a, 2, { peca: "recurso de apelação", fundamento: "Art. 593, I, CPP" }).acertou).toBe(true);
  });
  it("sigla HC no campo de peça do quiz (nível 2) conta como habeas corpus", () => {
    const h = gerarPergunta("habeas-corpus", 1);
    expect(corrigirResposta(h, 2, { peca: "HC", fundamento: "art. 648, I, CPP" }).acertouPeca).toBe(true);
  });
});

describe("perguntas fixas (content/perguntas)", async () => {
  const fixas = (await import("../src/content/generated/perguntas.json")).default as { id: string; caso: string; peca: string; fundamentos: string[]; comando: string; explicacao: string; distratores: string[] }[];
  it.each(fixas.map((q) => [q.id, q]))("%s: resposta esperada é aceita no difícil", (_, q) => {
    const p = { formato: "peca" as const, categorias: ["peca" as const], id: q.id, caso: q.caso, comando: q.comando, resposta: { peca: q.peca, fundamentos: q.fundamentos }, explicacao: q.explicacao, fonte: "", distratores: q.distratores };
    expect(corrigirResposta(p, 3, { peca: nomePeca(q.peca), fundamento: q.fundamentos[0] }).acertou).toBe(true);
  });
});

describe("categorias e formatos novos", async () => {
  const { sortearPergunta, tamanhoAcervo } = await import("../src/quiz/banco.ts");
  const { corrigirTese, corrigirObjetiva } = await import("../src/quiz/verificar.ts");
  const { mascaraCategorias, categoriasDaMascara } = await import("../src/quiz/categorias.ts");
  const { limiteSeg } = await import("../src/quiz/pontuacao.ts");
  type PerguntaTese = import("../src/quiz/types.ts").PerguntaTese;
  type PerguntaObjetiva = import("../src/quiz/types.ts").PerguntaObjetiva;

  const pTese: PerguntaTese = {
    formato: "tese", id: "t-tese", categorias: ["peca-detalhe"], caso: "Caso.", enunciado: "Caso completo.", comando: "?", explicacao: "", fonte: "",
    tese: "Desclassificação para furto simples", aceitos: [["furto simples"]], artigos: ["art. 155, CP"], valor: 0.5,
    erradas: { codigos: ["art. 386, III, CPP", "art. 5, LV, CRFB", "Súmula 444 STJ", "Súmula 611 STF"], artigos: ["art. 157, CP", "art. 171, CP", "art. 180, CP"], dispositivos: ["art. 154, CP", "art. 156, CP", "art. 153, CP"] },
  };
  const pObj: PerguntaObjetiva = {
    formato: "objetiva", id: "t-obj", categorias: ["objetiva"], caso: "", comando: "", explicacao: "", fonte: "", dispositivos: [],
    alternativas: { A: "a", B: "b", C: "c", D: "d" }, correta: "C",
  };

  it("tese no nível fácil é corrigida pela alternativa", () => {
    expect(corrigirTese(pTese, 1, { alternativa: { texto: "art. 155 do CP", correta: true } })).toMatchObject({
      acertou: true,
      acertouArtigo: true,
      acertouTese: null,
    });
    expect(corrigirTese(pTese, 1, { alternativa: { texto: "art. 157 do CP", correta: false } }).acertou).toBe(false);
  });

  it("tese no nível médio: basta o ponto central", () => {
    expect(corrigirTese(pTese, 2, { tese: "cabe a desclassificação para furto simples" })).toMatchObject({
      acertou: true,
      acertouTese: true,
      acertouArtigo: null,
    });
    expect(corrigirTese(pTese, 2, { tese: "" }).acertou).toBe(false);
    expect(corrigirTese(pTese, 2, { tese: "legítima defesa" }).acertou).toBe(false);
  });

  it("no médio que pede o artigo, só ele conta, com a lei e sem exigir o parágrafo", () => {
    const p: PerguntaTese = { ...pTese, artigos: ["art. 33, § 2º, c, CP"], noMedio: "artigo" };
    expect(corrigirTese(p, 2, { artigo: "art. 33 do CP" })).toMatchObject({ acertou: true, acertouTese: null, acertouArtigo: true });
    expect(corrigirTese(p, 2, { artigo: "33, § 2º, c, CP" }).acertou).toBe(true);
    expect(corrigirTese(p, 2, { artigo: "art. 33" }).acertou).toBe(false);
    const errada = corrigirTese(p, 2, { artigo: "art. 44 do CP" });
    expect(errada).toMatchObject({ acertou: false, acertouTese: null, acertouArtigo: false });
    expect(errada.respondida.tese).toBeUndefined();
    expect(errada.respondida.artigos).toHaveLength(1);
    // o difícil não muda: os dois, com o artigo inteiro
    expect(corrigirTese(p, 3, { tese: "furto simples", artigo: "art. 33 do CP" })).toMatchObject({ acertou: false, acertouTese: true, acertouArtigo: false });
  });

  it("o que o médio pede e o degrau do fácil saem no sorteio, em “Por dentro da peça” e nas discursivas", async () => {
    const { sortearForma } = await import("../src/quiz/banco.ts");
    const { pedeDaTese, comandoDoArtigo } = await import("../src/quiz/verificar.ts");
    const tese = sortearForma(pTese, { aleatorio: () => 0.2 }) as PerguntaTese;
    const artigo = sortearForma(pTese, { aleatorio: () => 0.8 }) as PerguntaTese;
    expect([pedeDaTese(tese, 2), pedeDaTese(artigo, 2), pedeDaTese(artigo, 3), pedeDaTese(pTese, 2)]).toEqual(["tese", "artigo", "ambos", "tese"]);
    expect(sortearForma({ ...pTese, categorias: ["discursiva"] }, { aleatorio: () => 0.8 })).toMatchObject({ noMedio: "artigo", noFacil: 1 });
    expect(sortearForma(pTese, { facil: 3 })).toMatchObject({ noFacil: 3 });
    expect(sortearForma(pObj)).toBe(pObj);
    expect(comandoDoArtigo(pTese)).toContain(pTese.tese);
    for (let i = 0; i < 20; i++) {
      expect(sortearPergunta({ categorias: ["peca-detalhe"], facil: 2 })).toMatchObject({ noFacil: 2 });
      expect(sortearPergunta({ categorias: ["discursiva"] })).toHaveProperty("noMedio");
    }
  });

  it("tese no nível difícil: o ponto central e o artigo", () => {
    expect(corrigirTese(pTese, 3, { tese: "furto simples", artigo: "art. 155 do CP" }).acertou).toBe(true);
    expect(corrigirTese(pTese, 3, { tese: "furto simples", artigo: "art. 157 do CP" })).toMatchObject({
      acertou: false,
      acertouTese: true,
      acertouArtigo: false,
    });
  });

  it("objetiva compara a letra", () => {
    expect(corrigirObjetiva(pObj, "C").acertou).toBe(true);
    expect(corrigirObjetiva(pObj, "A")).toMatchObject({ acertou: false, correta: "C" });
  });

  it("categoria sem acervo cai para peça e fundamento", () => {
    if (tamanhoAcervo("objetiva") > 0) return;
    expect(sortearPergunta({ categorias: ["objetiva"] }).formato).toBe("peca");
  });

  it("máscara das categorias faz ida e volta", () => {
    expect(categoriasDaMascara(mascaraCategorias(["peca", "objetiva"]))).toEqual(["peca", "objetiva"]);
  });

  it("objetiva tem menos tempo nos níveis altos; tese digitada, mais", () => {
    expect(limiteSeg(pObj, 3)).toBeLessThan(limiteSeg(pObj, 1));
    expect(limiteSeg(pTese, 2)).toBeGreaterThan(limiteSeg(pTese, 1));
  });
});

describe("opcoesDaTese", async () => {
  const { opcoesDaTese } = await import("../src/quiz/banco.ts");
  const { artigoLegivel } = await import("../src/quiz/verificar.ts");
  type PerguntaTese = import("../src/quiz/types.ts").PerguntaTese;
  const p: PerguntaTese = {
    formato: "tese", id: "t-tese", categorias: ["peca-detalhe"], caso: "Caso.", enunciado: "Caso completo.", comando: "?", explicacao: "", fonte: "",
    tese: "Desclassificação para furto simples", aceitos: [["furto simples"]], artigos: ["art. 155, CP"], valor: 0.5,
    erradas: { codigos: ["art. 386, III, CPP", "art. 5, LV, CRFB", "Súmula 444 STJ", "Súmula 611 STF"], artigos: ["art. 157, CP", "art. 171, CP", "art. 180, CP"], dispositivos: ["art. 154, CP", "art. 156, CP", "art. 153, CP"] },
  };

  it("a correta é o artigo da tese, com três erradas do degrau da questão", () => {
    for (const [sub, lista] of [[1, p.erradas.codigos], [2, p.erradas.artigos], [3, p.erradas.dispositivos]] as const) {
      for (let i = 0; i < 20; i++) {
        const { opcoes } = opcoesDaTese({ ...p, noFacil: sub });
        expect(opcoes).toHaveLength(4);
        expect(opcoes.filter((x) => x.correta).map((x) => x.texto)).toEqual([artigoLegivel("art. 155, CP")]);
        const erradas = opcoes.filter((x) => !x.correta).map((x) => x.texto);
        expect(lista.map(artigoLegivel)).toEqual(expect.arrayContaining(erradas));
      }
    }
  });
});

describe("perguntas de itens das provas (content/perguntas/discursivas)", async () => {
  const { corrigirTese, artigoLegivel } = await import("../src/quiz/verificar.ts");
  const { opcoesDaTese } = await import("../src/quiz/banco.ts");
  const teses = (await import("../src/content/generated/perguntas-itens.json")).default as unknown as import("../src/quiz/types.ts").PerguntaTese[];
  it.each(teses.map((p) => [p.id, p]))("%s: a tese e o artigo esperados passam", (_, p) => {
    expect(p.artigos.length).toBeGreaterThan(0);
    expect(corrigirTese(p, 2, { tese: p.tese }).acertou).toBe(true);
    expect(corrigirTese({ ...p, noMedio: "artigo" }, 2, { artigo: artigoLegivel(p.artigos[0]!) }).acertou).toBe(true);
    expect(corrigirTese(p, 3, { tese: p.tese, artigo: artigoLegivel(p.artigos[0]!) }).acertou).toBe(true);
    for (const noFacil of [1, 2, 3] as const) {
      const { opcoes } = opcoesDaTese({ ...p, noFacil });
      expect(new Set(opcoes.map((o) => o.texto)).size).toBe(4);
      expect(opcoes.filter((o) => o.correta)).toHaveLength(1);
    }
  });
});
