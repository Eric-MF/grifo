import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { carregarExame, listarExames } = await import("../src/content/load");
const { grupoDoTitulo, temaDaPergunta, temaDoItem, TEMAS_PECA } = await import("../src/lib/estatisticas/temas");
const { ASSUNTOS, assuntosNoTexto, TESES } = await import("../src/lib/estatisticas/teses");
const { default: pecas } = await import("../src/content/generated/pecas.json");

describe("temaDoItem", () => {
  it("lê a parte da peça pela seção e pelo texto do item", () => {
    expect(temaDoItem("Petição de interposição", "Endereçamento: 1ª Vara Criminal da Comarca de Flores (0,10).")).toBe("enderecamento");
    expect(temaDoItem("Endereçamento", "Fundamento legal: Art. 396 ou 396-A, ambos do CPP (0,10).")).toBe("cabimento");
    expect(temaDoItem("Petição de interposição", "Pedido de retratação (0,30), com fundamento no Art. 589 do CPP (0,10).")).toBe("cabimento");
    expect(temaDoItem("Endereçamento", "Tempestividade: prazo de cinco dias (0,10).")).toBe("prazo");
    expect(temaDoItem("Prazo e Fechamento", "11. 15 de julho de 2019 (0,10).")).toBe("prazo");
    expect(temaDoItem("Prazo e Fechamento", "Fechamento: local, data, advogado, OAB (0,10).")).toBe("fechamento");
    expect(temaDoItem("Preliminares", "Ilicitude por derivação da prova testemunhal (0,25).")).toBe("preliminares");
    expect(temaDoItem(undefined, "Data, local, assinatura, OAB (0,10).")).toBe("fechamento");
  });

  it("separa a tese principal das subsidiárias, e só nas peças que têm tese de pena", () => {
    expect(temaDoItem("Mérito", "Absolvição por atipicidade da conduta (0,40).")).toBe("principal");
    expect(temaDoItem("Mérito", "Subsidiariamente, aplicação da pena-base no mínimo legal (0,30).")).toBe("subsidiarias");
    expect(temaDoItem("Mérito", "Desclassificação para furto simples (0,50).")).toBe("subsidiarias");
    expect(temaDoItem("Razões", "Manutenção da pena-base no mínimo legal (0,20).", "contrarrazoes")).toBe("principal");
  });

  it("nenhum endereçamento, prazo ou fechamento dos exames cai entre as teses", () => {
    const teses = new Set(["preliminares", "principal", "subsidiarias"]);
    const errados: string[] = [];
    for (const e of listarExames().filter((x) => x.transcrito)) {
      const ex = carregarExame(e.id);
      const grupo = pecas[ex.peca.tipo as keyof typeof pecas]?.grupo as Parameters<typeof temaDoItem>[2];
      for (const i of ex.peca.itens)
        if (/^\s*(\d+[.)]\s*)?(endere[cç]amento|prazo|tempestividade|fechamento|fundamento legal|data)\s*[:(]/i.test(i.descricao) && teses.has(temaDoItem(i.secao, i.descricao, grupo)))
          errados.push(`${e.id}: ${i.descricao}`);
    }
    expect(errados).toEqual([]);
  });

  it("o título da parte dá o mesmo grupo do catálogo nas peças sem tese de pena", () => {
    const sem = (g: string | undefined) => !!g && !["defesa", "recurso", "autonoma"].includes(g);
    for (const e of listarExames().filter((x) => x.transcrito)) {
      const ex = carregarExame(e.id);
      expect(sem(grupoDoTitulo(`Peça: ${ex.peca.nome}`)), `${e.id} ${ex.peca.nome}`).toBe(sem(pecas[ex.peca.tipo as keyof typeof pecas]?.grupo));
    }
  });
});

it("temaDaPergunta usa a seção da pergunta e, no mérito, a tese", () => {
  expect(temaDaPergunta("pedido", "Absolvição", "O que pedir?")).toBe("pedidos");
  expect(temaDaPergunta("merito", "Atenuante da confissão espontânea", "Que atenuante cabe?")).toBe("subsidiarias");
  expect(temaDaPergunta("merito", "Legítima defesa", "Que tese afasta o crime?")).toBe("principal");
  expect(TEMAS_PECA.map((t) => t.de).every((d) => /^d[ao]s /.test(d))).toBe(true);
});

describe("assuntosNoTexto", () => {
  it("fica com o assunto específico", () => {
    expect(assuntosNoTexto("Absolvição sumária, pela atipicidade")).toEqual(["absolvicao-sumaria", "atipicidade"]);
    expect(assuntosNoTexto("Felipe cometeu o crime de furto, art. 155 do CP")).toEqual(["tipificacao"]);
    expect(assuntosNoTexto("Prescrição: a ré era menor de 21 anos")).toEqual(["prescricao"]);
  });

  it("a observação da FGV não vira assunto", () => {
    expect(assuntosNoTexto("Agravo em execução (0,40). Obs.: a mera citação do artigo não pontua.")).toEqual(["recursos"]);
  });

  it("não muda a lista de teses da aba dos exames e não repete id", () => {
    expect(ASSUNTOS.slice(0, TESES.length)).toEqual(TESES);
    expect(new Set(ASSUNTOS.map((a) => a.id)).size).toBe(ASSUNTOS.length);
  });

  it("reconhece o assunto de quase todas as questões dos exames", () => {
    const itens = listarExames()
      .filter((x) => x.transcrito)
      .flatMap((e) => carregarExame(e.id).questoes.flatMap((q) => q.itens));
    const com = itens.filter((i) => assuntosNoTexto(i.descricao).length).length;
    expect(com / itens.length).toBeGreaterThan(0.85);
  });
});
