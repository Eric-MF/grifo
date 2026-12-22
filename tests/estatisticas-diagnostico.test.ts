import { describe, expect, it, vi } from "vitest";
import type { ResultadoExame, ResultadoParte } from "../src/lib/correcao/grader";
import type { Evento } from "../src/lib/erros";
import { diagnosticar, fraseDoDiagnostico, itensDaTentativa, prioridades } from "../src/lib/estatisticas/diagnostico";
import type { DadosDiagnostico } from "../src/lib/estatisticas/tipos";

vi.mock("server-only", () => ({}));
const { dadosEstatisticas } = await import("../src/content/estatisticas");
// fora do teste: a montagem lê as leis e as súmulas e passa do tempo de um teste com a máquina ocupada
const { diagnostico } = dadosEstatisticas();
const { carregarExame } = await import("../src/content/load");
const { default: perguntas } = await import("../src/content/generated/perguntas-itens.json");

type Comp = [id: string, valor: number, obtido: number];
const item = (n: string, secao: string, descricao: string, comps: Comp[]) => ({
  n,
  secao,
  descricao,
  valor: comps.reduce((s, c) => s + c[1], 0),
  obtido: comps.reduce((s, c) => s + c[2], 0),
  componentes: comps.map(([id, valor, obtido]) => ({ id, rotulo: `rótulo ${id}`, valor, obtido, evidencias: [], faltou: [] })),
});
const parte = (id: ResultadoParte["parte"], titulo: string, itens: ReturnType<typeof item>[], aviso?: ResultadoParte["aviso"]): ResultadoParte => {
  const obtido = itens.reduce((s, i) => s + i.obtido, 0);
  return { parte: id, titulo, valor: itens.reduce((s, i) => s + i.valor, 0), obtido, obtidoBruto: obtido, linhasUsadas: 1, itens, aviso };
};
const tentativa = (id: string, criadaEm: number, partes: ResultadoParte[]) => {
  const total = partes.reduce((s, p) => s + p.obtido, 0);
  return { id, exameId: "45", criadaEm, resultado: { exameId: "45", total, maximo: 10, aprovado: total >= 6, partes } satisfies ResultadoExame };
};
const DADOS: DadosDiagnostico = {
  artigos: { "45": "peca:2:b" },
  perguntas: { "p-regime": "subsidiarias:regime", "p-nula": "preliminares:nulidade", "q-erro": ":erro" },
  assuntos: [
    { id: "regime", nome: "Regime inicial", grupo: "pena", caiu: 27 },
    { id: "nulidade", nome: "Nulidades", grupo: "processo", caiu: 26 },
    { id: "erro", nome: "Erro", grupo: "crime", caiu: 10 },
  ],
};
/** Uma peça com o endereçamento inteiro, a tese principal sem o artigo e a subsidiária como vier. */
const peca = (subsidiaria: number, aviso?: ResultadoParte["aviso"]) =>
  parte(
    "peca",
    "Peça: Apelação",
    [
      item("1", "Endereçamento", "Endereçamento: Vara Criminal", [["a", 0.1, 0.1]]),
      item("2", "Mérito", "Absolvição pela atipicidade", [["a", 1, 1], ["b", 0.1, 0]]),
      item("3", "Mérito", "Subsidiariamente, regime inicial aberto", [["a", 0.5, subsidiaria]]),
    ],
    aviso,
  );
const evento = (q: string, r: 0 | 1, x?: 0 | 1): Evento => ({ t: 1, o: "discursiva", d: "cp", a: "33", r, q, ...(x === undefined ? {} : { x }) });

describe("itensDaTentativa", () => {
  it("diz por que cada ponto não veio", () => {
    const [ender, principal, sub] = itensDaTentativa(tentativa("a", 1, [peca(0)]), new Set(["peca:2:b"]));
    expect(ender).toMatchObject({ tema: "enderecamento", estado: "inteiro", perdas: {} });
    expect(principal!.estado).toBe("parte");
    expect(principal!.perdas.artigo).toBeCloseTo(0.1);
    expect(principal!.perdas.incompleto).toBeUndefined();
    expect(principal!.faltou).toEqual(["rótulo b"]);
    expect(sub).toMatchObject({ tema: "subsidiarias", estado: "nada", perdas: { ausente: 0.5 }, assuntos: ["regime"] });
  });

  it("sem o índice dos artigos, a perda é da explicação; a parte vazia é em branco", () => {
    expect(itensDaTentativa(tentativa("a", 1, [peca(0)]))[1]!.perdas.incompleto).toBeCloseTo(0.1);
    const vazia = parte("q1", "Questão 1", [item("1", "", "Nulidade", [["a", 0.65, 0]])], { tipo: "vazia", mensagem: "" });
    expect(itensDaTentativa(tentativa("a", 1, [vazia]))[0]).toMatchObject({ branco: true, tema: null, perdas: { branco: 0.65 } });
  });

  it("uma tentativa antiga, sem componentes, não quebra", () => {
    const antigo = { ...item("1", "Mérito", "Absolvição", []), valor: 1, obtido: 0.4, componentes: [] };
    expect(itensDaTentativa(tentativa("a", 1, [parte("peca", "Peça", [antigo])]))[0]!.perdas.incompleto).toBeCloseTo(0.6);
  });
});

describe("diagnosticar", () => {
  const ts = [1, 2, 3, 4].map((k) => tentativa(`t${k}`, k, [peca(k === 4 ? 0.5 : 0)]));
  const d = diagnosticar(ts, [evento("p-regime", 1, 0), evento("p-regime", 0), evento("p-nula", 1), evento("q-erro", 1), evento("saiu-do-acervo", 0)], DADOS, 46);

  it("soma cada parte da peça e o que ela custa por prova", () => {
    const t = Object.fromEntries(d.temas.map((x) => [x.id, x]));
    expect(t.enderecamento).toMatchObject({ n: 4, inteiros: 4, perdido: 0 });
    expect(t.subsidiarias).toMatchObject({ n: 4, inteiros: 1, nadas: 3 });
    expect(t.subsidiarias!.perdido).toBeCloseTo(0.375);
    expect(t.subsidiarias!.tendencia).toBeCloseTo(0.5);
    // as três causas somam o que faltou para o total
    expect(d.causas.reduce((s, c) => s + c.perdido, 0)).toBeCloseTo(1.7 - d.media!);
  });

  it("o treino conta pela tese, quando a questão a pediu", () => {
    const t = Object.fromEntries(d.temas.map((x) => [x.id, x]));
    expect(t.subsidiarias!.treino).toEqual([0, 2]);
    expect(t.preliminares).toMatchObject({ n: 0, treino: [1, 0] });
    const regime = d.assuntos.find((a) => a.id === "regime")!;
    expect(regime).toMatchObject({ n: 6, nivel: "fraco" });
    expect(regime.taxa).toBeCloseTo(1 / 6);
    expect(d.assuntos.find((a) => a.id === "erro")).toMatchObject({ n: 1, treino: [1, 0], nivel: "forte" });
  });

  it("escreve a frase do que acerta e do que esquece", () => {
    const f = fraseDoDiagnostico(d)!;
    expect(f.trechos.map((t) => t.texto).join("")).toBe("Você acerta 100% dos endereçamentos, mas esquece 75% das teses subsidiárias.");
    expect(f.trechos.filter((t) => t.tom).map((t) => t.tom)).toEqual(["ok", "bad"]);
    expect(f.base).toContain("Em 4 simulados");
  });

  it("põe primeiro o que mais tira pontos, e a peça errada antes de tudo", () => {
    expect(prioridades(d, 46)[0]).toMatchObject({ id: "tema:subsidiarias", acao: { href: "/treino/?parte=subsidiarias" } });
    const aviso = { tipo: "inadequada" as const, mensagem: 'Identificamos "Agravo em Execução", mas a peça cabível é "Apelação". Pelo edital…' };
    const e = diagnosticar([...ts, tentativa("t5", 5, [peca(0, aviso)])], [], DADOS, 46);
    expect(e.inadequadas).toMatchObject({ n: 1, trocas: [{ de: "Agravo em Execução", para: "Apelação", n: 1 }] });
    expect(prioridades(e, 46)[0]).toMatchObject({ id: "inadequada", perdido: null });
  });
});

describe("fraseDoDiagnostico com pouca coisa", () => {
  it("sem dados, não afirma nada", () => {
    const vazio = diagnosticar([], [], DADOS, 46);
    expect(fraseDoDiagnostico(vazio)).toBeNull();
    expect(prioridades(vazio, 46)).toEqual([]);
    // um simulado só tem poucos itens de cada parte
    expect(fraseDoDiagnostico(diagnosticar([tentativa("a", 1, [peca(0)])], [], DADOS, 46))).toBeNull();
  });

  it("com um simulado e dois itens de cada parte, fala com a ressalva", () => {
    const dois = parte("peca", "Peça: Apelação", ["1", "2"].flatMap((n) => [item(n, "Pedidos", "Provimento", [["a", 1, 0]]), item(`e${n}`, "", "Endereçamento: Vara", [["a", 0.1, 0.1]])]));
    const f = fraseDoDiagnostico(diagnosticar([tentativa("a", 1, [dois])], [], DADOS, 46))!;
    expect(f.trechos.map((t) => t.texto).join("")).toBe("Você acerta 100% dos endereçamentos, mas esquece 100% dos pedidos.");
    expect(f.base).toContain("Ainda é pouca coisa");
  });

  it("a parte que só vem incompleta fica pela metade, não esquecida", () => {
    const meias = parte("peca", "Peça: Apelação", ["1", "2", "3"].flatMap((n) => [item(n, "Pedidos", "Provimento", [["a", 1, 0.4]]), item(`e${n}`, "", "Endereçamento: Vara", [["a", 0.1, 0.1]])]));
    const f = fraseDoDiagnostico(diagnosticar([tentativa("a", 1, [meias])], [], DADOS, 46))!;
    expect(f.trechos.map((t) => t.texto).join("")).toBe("Você acerta 100% dos endereçamentos, mas deixa pela metade 100% dos pedidos.");
    expect(f.base).toBe("Em 1 simulado: 3 de 3 itens de endereçamento vieram inteiros; nos pedidos, 3 de 3 renderam só parte.");
  });

  it("só com o treino, fala do treino", () => {
    const evs = [...Array.from({ length: 5 }, () => evento("p-nula", 1)), ...Array.from({ length: 5 }, (_, i) => evento("p-regime", i ? 0 : 1))];
    const d = diagnosticar([], evs, DADOS, 46);
    expect(prioridades(d, 46).map((p) => p.id)).toEqual(["tema:subsidiarias", "assunto:regime"]);
    expect(fraseDoDiagnostico(d)!.trechos.map((t) => t.texto).join("")).toBe(
      "No treino, você acerta 100% das preliminares, mas erra 80% das teses subsidiárias.",
    );
  });

  it("sem nada perdido, diz que está tudo no lugar", () => {
    const cheia = parte("peca", "Peça: Apelação", ["1", "2", "3"].flatMap((n) => [item(n, "Pedidos", "Provimento", [["a", 1, 1]]), item(`e${n}`, "", "Endereçamento: Vara", [["a", 1, 1]])]));
    expect(fraseDoDiagnostico(diagnosticar([tentativa("a", 1, [cheia])], [], DADOS, 46))!.trechos.map((t) => t.texto).join("")).toContain("100% de cada parte da peça");
  });
});

it("o índice do build cobre as perguntas de tese e aponta componentes que existem", () => {
  expect(Object.keys(diagnostico.perguntas).length).toBe(perguntas.length);
  const ex = carregarExame("45");
  const chaves = diagnostico.artigos["45"]!.split(" ");
  expect(chaves.length).toBeGreaterThan(5);
  for (const k of chaves) {
    const [p, n, id] = k.split(":");
    const itens = p === "peca" ? ex.peca.itens : ex.questoes.find((q) => `q${q.n}` === p)!.itens;
    expect(itens.find((i) => String(i.n) === n)?.componentes.find((c) => c.id === id)?.dispositivo, k).toBeTruthy();
  }
  expect(diagnostico.assuntos.find((a) => a.id === "atipicidade")!.caiu).toBeGreaterThan(20);
});
