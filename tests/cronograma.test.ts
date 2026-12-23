import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { dadosCronograma } from "@/content/cronograma";
import { diaDaSemana, difDias, duracao, intervalo, porExtenso, segundaDe, somarDias } from "@/lib/cronograma/datas";
import { acrescentar, alternar, endereco, marcarSozinho, mudarDia, tirar, validar, type Registros } from "@/lib/cronograma/estado";
import { dataNova, proximosExames } from "@/lib/cronograma/exames";
import { perfilDe } from "@/lib/cronograma/perfil";
import { CONFIG_PADRAO, folgasDoPeriodo, montar, recalcular, TEMPO } from "@/lib/cronograma/plano";
import { avaliar, casasDoMes, mesSeguinte, semanas } from "@/lib/cronograma/resumo";
import type { Config, Cronograma } from "@/lib/cronograma/tipos";

const d = dadosCronograma();
const HOJE = "2026-12-22";
const PROVA = "2027-02-28";
const perfil = perfilDe(d, [], [], { v: 1, dias: {} });
const config = (x: Partial<Config> = {}): Config => ({ ...CONFIG_PADRAO, prova: PROVA, exame: 48, inicio: HOJE, pecas: d.pecas.map((p) => p.tipo), ...x });
const novo = (x: Partial<Config> = {}, hoje = HOJE) => montar(d, config(x), perfil, hoje);
const doDia = (c: Cronograma, dia: string) => c.atividades.filter((a) => a.dia === dia);
const SEM_REGISTROS: Registros = { simulados: [], treino: { v: 1, dias: {} }, videos: {} };

describe("datas", () => {
  it("conta dias sem se perder na virada do ano e no ano bissexto", () => {
    expect(difDias(HOJE, PROVA)).toBe(68);
    expect(somarDias("2028-02-28", 2)).toBe("2028-03-01");
    expect(diaDaSemana(PROVA)).toBe(6);
    expect(segundaDe("2027-01-03")).toBe("2026-12-28");
  });
  it("escreve por extenso", () => {
    expect(porExtenso("2027-02-01")).toBe("1º de fevereiro de 2027");
    expect(intervalo("2027-01-04", "2027-01-10")).toBe("4 a 10 de janeiro");
    expect(intervalo("2026-12-28", "2027-01-03")).toBe("28 de dezembro a 3 de janeiro");
    expect([duracao(40), duracao(120), duracao(125)]).toEqual(["40 min", "2h", "2h05"]);
  });
});

describe("os próximos exames", () => {
  const prox = proximosExames(d.calendario, d.passados, HOJE, 6);
  it("traz as datas do edital e do calendário antes de prever", () => {
    expect(prox.slice(0, 3).map((e) => [e.numero, e.segundaFase, e.certeza])).toEqual([
      [48, "2027-02-28", "edital"],
      [49, "2027-07-04", "calendario"],
      [50, "2027-10-31", "calendario"],
    ]);
  });
  it("prevê os seguintes num domingo, com a 1ª fase antes da 2ª", () => {
    for (const e of prox.slice(3)) {
      expect(e.certeza).toBe("previsao");
      expect([diaDaSemana(e.primeiraFase), diaDaSemana(e.segundaFase)]).toEqual([6, 6]);
      expect(difDias(e.primeiraFase, e.segundaFase)).toBeGreaterThan(30);
    }
    expect(difDias(prox[2]!.segundaFase, prox[3]!.segundaFase)).toBeGreaterThan(100);
  });
  it("no dia da prova ela ainda é a próxima; no dia seguinte, não", () => {
    expect(proximosExames(d.calendario, d.passados, "2027-02-28")[0]!.numero).toBe(48);
    expect(proximosExames(d.calendario, d.passados, "2027-03-01")[0]!.numero).toBe(49);
    expect(proximosExames(d.calendario, d.passados, "2030-01-01")).toHaveLength(4);
    // o plano montado com a data antiga descobre a nova; o do dia escolhido pela pessoa, não
    const prox = proximosExames(d.calendario, d.passados, HOJE);
    expect(dataNova(prox, { exame: 48, prova: "2027-02-21" })?.segundaFase).toBe("2027-02-28");
    expect(dataNova(prox, { exame: 48, prova: "2027-02-28" })).toBeNull();
    expect(dataNova(prox, { exame: null, prova: "2027-02-21" })).toBeNull();
  });
});

describe("o plano", () => {
  const c = novo();
  it("não repete atividade e fica entre hoje e a véspera", () => {
    expect(new Set(c.atividades.map((a) => a.id)).size).toBe(c.atividades.length);
    expect(c.atividades.every((a) => a.dia >= HOJE && a.dia < PROVA)).toBe(true);
  });
  it("usa todos os materiais, e cada atividade tem para onde ir", () => {
    expect(new Set(c.atividades.map((a) => a.tipo))).toEqual(new Set(["video", "lei", "peca", "questoes", "simulado", "revisao"]));
    for (const a of c.atividades) {
      expect(a.links.length, a.id).toBeGreaterThan(0);
      for (const l of a.links) expect(l.href).toMatch(/^(\/|https:\/\/)/);
    }
  });
  it("respeita o tempo de cada dia, e domingo é livre", () => {
    for (const dia of new Set(c.atividades.map((a) => a.dia))) {
      const t = doDia(c, dia).reduce((s, a) => s + a.minutos, 0);
      expect(t, dia).toBeLessThanOrEqual(CONFIG_PADRAO.minutos[diaDaSemana(dia)]! + 15);
      expect(diaDaSemana(dia)).not.toBe(6);
    }
  });
  it("todas as peças são escritas, e a mais cobrada é a que mais aparece", () => {
    const vezes = (t: string) => c.atividades.filter((a) => (a.tipo === "peca" || a.tipo === "simulado") && a.peca === t).length;
    for (const p of d.pecas) expect(vezes(p.tipo), p.nome).toBeGreaterThan(0);
    for (const p of d.pecas) expect(vezes("apelacao")).toBeGreaterThanOrEqual(vezes(p.tipo));
  });
  it("as discursivas nunca vêm antes da peça do mesmo exame", () => {
    for (const a of c.atividades.filter((x) => x.id.startsWith("disc:"))) {
      const peca = c.atividades.find((x) => x.id === a.id.replace("disc:", "peca:"))!;
      expect(peca.dia <= a.dia, a.id).toBe(true);
    }
  });
  it("um simulado por semana no máximo, só depois do primeiro terço, e o mais recente por último", () => {
    const sims = c.atividades.filter((a) => a.tipo === "simulado");
    expect(sims.length).toBeGreaterThanOrEqual(5);
    expect(new Set(sims.map((a) => segundaDe(a.dia))).size).toBe(sims.length);
    expect(difDias(HOJE, sims[0]!.dia)).toBeGreaterThanOrEqual(68 / 3);
    expect(sims.at(-1)!.exame).toBe("47");
    // o exame do simulado não aparece antes como peça avulsa
    for (const s of sims) expect(c.atividades.some((a) => a.id === `peca:${s.exame}`)).toBe(false);
  });
  it("a reta final só revê, e a véspera é leve", () => {
    const fim = c.atividades.filter((a) => difDias(a.dia, PROVA) <= 6);
    expect(fim.every((a) => a.id.startsWith("fim:"))).toBe(true);
    expect(doDia(c, "2027-02-27").map((a) => a.id)).toEqual(["fim:vespera"]);
  });
  it("com pouco tempo, ficam só as peças mais prováveis", () => {
    const curto = montar(d, config({ prova: "2027-01-01", minutos: [90, 90, 90, 90, 90, 0, 0] }), perfil, HOJE);
    const pecas = new Set(curto.atividades.filter((a) => a.id.startsWith("lei:peca:")).map((a) => a.peca));
    expect(pecas.has("apelacao")).toBe(true);
    expect(pecas.has("queixa-crime")).toBe(false);
  });
  it("com dias curtos, a peça e as discursivas se dividem", () => {
    const x = novo({ minutos: [45, 45, 45, 45, 45, 0, 0] });
    expect(x.atividades.some((a) => a.tipo === "simulado")).toBe(false);
    const a = x.atividades.find((y) => y.id.endsWith(":a") && y.tipo === "peca")!;
    const b = x.atividades.find((y) => y.id === a.id.replace(/a$/, "b"))!;
    expect(a.minutos + b.minutos).toBe(TEMPO.peca);
    expect(a.dia <= b.dia).toBe(true);
    expect(x.atividades.some((y) => y.id.startsWith("disc:"))).toBe(true);
  });
  it("o material desligado não entra, e a peça desmarcada também não", () => {
    const x = novo({ materiais: { ...CONFIG_PADRAO.materiais, video: false, simulado: false }, pecas: ["apelacao", "rese"] });
    expect(x.atividades.some((a) => a.tipo === "video" || a.tipo === "simulado")).toBe(false);
    expect(new Set(x.atividades.filter((a) => a.tipo === "peca").map((a) => a.peca))).toEqual(new Set(["apelacao", "rese"]));
  });
  it("folga não tem estudo; Natal e Ano-Novo entram sozinhos", () => {
    expect(folgasDoPeriodo(HOJE, PROVA)).toEqual(["2026-12-25", "2027-01-01"]);
    expect(doDia(novo({ folgas: ["2026-12-25"] }), "2026-12-25")).toEqual([]);
  });
  it("um plano até o exame de outubro também se enche, até o fim", () => {
    const longo = novo({ prova: "2027-10-31", exame: 50 });
    const dias = [...new Set(longo.atividades.map((a) => a.dia))];
    expect(dias.length).toBeGreaterThan(250);
    expect(new Set(longo.atividades.map((a) => a.id)).size).toBe(longo.atividades.length);
    expect(longo.atividades.filter((a) => a.dia > "2027-10-01" && a.tipo === "peca").length).toBeGreaterThan(3);
  });
  it("sem peça e sem tempo nenhum, não trava", () => {
    expect(novo({ pecas: [] }).atividades.length).toBeGreaterThan(20);
    expect(novo({ minutos: [0, 0, 0, 0, 0, 0, 0] }).atividades.map((a) => a.id)).toEqual(["fim:vespera"]);
    expect(novo({ prova: HOJE }).atividades).toEqual([]);
  });
});

describe("recalcular", () => {
  const c = novo();
  const primeiras = c.atividades.filter((a) => a.dia <= "2026-12-23");
  const feitas = primeiras.slice(0, 3).reduce((x, a) => alternar(x, a.id, HOJE), c);
  it("guarda o feito e traz o atrasado para a frente", () => {
    const { crono, relato } = recalcular(d, feitas, perfil, "2026-12-26");
    expect(relato.atrasadas).toBe(feitas.atividades.filter((a) => !a.feito && a.dia < "2026-12-26").length);
    expect(crono.atividades.filter((a) => a.feito).map((a) => a.id)).toEqual(primeiras.slice(0, 3).map((a) => a.id));
    expect(crono.atividades.every((a) => a.feito || a.dia >= "2026-12-26")).toBe(true);
    // a peça que ficou para trás volta logo nos primeiros dias
    const perdida = feitas.atividades.find((a) => a.tipo === "peca" && a.dia < "2026-12-26")!;
    const volta = crono.atividades.find((a) => a.id === perdida.id)!;
    expect(difDias("2026-12-26", volta.dia)).toBeLessThanOrEqual(7);
    expect(new Set(crono.atividades.map((a) => a.id)).size).toBe(crono.atividades.length);
  });
  it("sem nada novo, o plano de hoje em diante não muda", () => {
    const { crono } = recalcular(d, c, perfil, HOJE);
    expect(crono.atividades).toEqual(c.atividades);
  });
  it("respeita o que a pessoa fixou, tirou e escreveu", () => {
    const a = c.atividades.find((x) => x.tipo === "peca" && x.dia > "2027-01-10")!;
    const t = c.atividades.find((x) => x.id === "lei:peca:rese")!;
    let x = mudarDia(c, a.id, "2027-01-03");
    x = tirar(x, t.id);
    x = acrescentar(x, { dia: "2026-12-23", titulo: "Aula do cursinho", minutos: 60, href: "https://exemplo.com/aula" }, 1);
    const { crono } = recalcular(d, x, perfil, "2026-12-26");
    expect(crono.atividades.find((y) => y.id === a.id)!.dia).toBe("2027-01-03");
    expect(crono.atividades.some((y) => y.id === t.id)).toBe(false);
    expect(crono.atividades.find((y) => y.tipo === "livre")!.dia).toBe("2026-12-26");
  });
  it("quem vai mal numa peça a encontra mais vezes", () => {
    const fraco = { ...perfil, fraqueza: { "agravo-execucao": 1, apelacao: 0.05 } };
    const conta = (p: typeof perfil) => montar(d, config(), p, HOJE).atividades.filter((a) => a.tipo === "peca" && a.peca === "agravo-execucao").length;
    expect(conta(fraco)).toBeGreaterThanOrEqual(conta(perfil));
    const temaFraco = { ...perfil, temas: { ...perfil.temas, execucao: 9 } };
    const primeiroTema = montar(d, config(), temaFraco, HOJE).atividades.find((a) => a.id.startsWith("lei:tema:"))!;
    expect(primeiroTema.id).toBe("lei:tema:execucao");
  });
});

describe("o que o site marca sozinho", () => {
  const c = novo();
  it("o simulado corrigido faz a peça e as discursivas do exame", () => {
    const a = c.atividades.find((x) => x.id.startsWith("peca:"))!;
    const x = marcarSozinho(c, { ...SEM_REGISTROS, simulados: [{ exame: a.exame!, dia: "2026-12-24" }] }, "2026-12-24");
    expect(x.atividades.filter((y) => y.exame === a.exame && !y.id.startsWith("fim:")).map((y) => y.feito)).toEqual(["2026-12-24", "2026-12-24"]);
    // um simulado de antes do começo do plano não conta
    expect(marcarSozinho(c, { ...SEM_REGISTROS, simulados: [{ exame: a.exame!, dia: "2026-10-01" }] }, HOJE)).toBe(c);
  });
  it("as respostas do dia pagam as questões na ordem, e a sobra não basta para a seguinte", () => {
    const dia = c.atividades.find((a) => a.meta && doDia(c, a.dia).filter((x) => x.meta).length >= 2)!.dia;
    const treino = { v: 1 as const, dias: { [dia]: { a: 12, e: 8, ms: 0, c: {}, p: {} } } };
    const x = marcarSozinho(c, { ...SEM_REGISTROS, treino }, dia);
    expect(doDia(x, dia).filter((a) => a.meta).map((a) => !!a.feito).slice(0, 2)).toEqual([true, false]);
  });
  it("o que a pessoa desmarca fica desmarcado", () => {
    const v = c.atividades.find((a) => a.tipo === "video")!;
    const r = { ...SEM_REGISTROS, videos: { [v.id.slice(6)]: { vistos: 420, duracao: 423 } } };
    const x = marcarSozinho(c, r, HOJE);
    expect(x.atividades.find((a) => a.id === v.id)!.feito).toBe(HOJE);
    const y = alternar(x, v.id, HOJE);
    expect(marcarSozinho(y, r, HOJE).atividades.find((a) => a.id === v.id)!.feito).toBeUndefined();
  });
});

describe("o que se guarda e o que se mostra", () => {
  const c = novo();
  it("lê de volta o que gravou, e recusa o que não entende", () => {
    expect(validar(JSON.parse(JSON.stringify(c)))).toEqual(c);
    for (const x of [null, 3, {}, { v: 2 }, { ...c, config: { ...c.config, prova: "2027-13-40" } }]) expect(validar(x)).toBeNull();
  });
  it("a atividade escrita só aceita endereço da web ou do site", () => {
    const link = (href: string) => acrescentar(c, { dia: "2026-12-23", titulo: "x", minutos: 30, href }, 1).atividades.find((a) => a.tipo === "livre")!.links.length;
    expect([link("https://a.com/b"), link("/leis/cp/"), link("javascript:alert(1)"), link("//mal.com"), link("")]).toEqual([1, 1, 0, 0, 0]);
    // sem o "https://", completa; o que não é endereço não passa
    expect(["exemplo.com/sala?x=1", " www.site.com.br ", "meet.google.com"].map(endereco)).toEqual(["https://exemplo.com/sala?x=1", "https://www.site.com.br", "https://meet.google.com"]);
    expect(["sala 3", "javascript:alert(1)", "data:text/html,x", "nada", "a..b", "https://"].map(endereco)).toEqual([null, null, null, null, null, null]);
    expect(acrescentar(c, { dia: PROVA, titulo: "x", minutos: 30 }, 1)).toBe(c);
  });
  it("diz se a pessoa está em dia, adiantada ou atrasada", () => {
    expect(avaliar(c, HOJE).situacao).toBe("comecando");
    expect(avaliar(c, "2026-12-24")).toMatchObject({ situacao: "atrasado", dias: 2, passados: { feitas: 0, total: 2 } });
    const marcar = (dias: string[]) => c.atividades.filter((a) => dias.includes(a.dia)).reduce((x, a) => alternar(x, a.id, a.dia), c);
    expect(avaliar(marcar(["2026-12-22", "2026-12-23"]), "2026-12-24").situacao).toBe("em-dia");
    expect(avaliar(marcar(["2026-12-22", "2026-12-23", "2026-12-26"]), "2026-12-24")).toMatchObject({ situacao: "adiantado", dias: 1 });
  });
  it("divide o plano em semanas até a da prova", () => {
    const s = semanas(c, d, HOJE);
    expect(s).toHaveLength(10);
    expect([s[0]!.estado, s[1]!.estado, s.at(-1)!.foco]).toEqual(["agora", "proxima", "Reta final"]);
    expect(s.flatMap((x) => x.atividades)).toHaveLength(c.atividades.length);
  });
  it("o mês sempre tem semanas inteiras", () => {
    const casas = casasDoMes("2027-02");
    expect([casas.length, casas[0], casas.at(-1)]).toEqual([28, "2027-02-01", "2027-02-28"]);
    expect(casasDoMes("2027-01")).toHaveLength(35);
    expect([mesSeguinte("2026-12", 1), mesSeguinte("2027-01", -1)]).toEqual(["2027-01", "2026-12"]);
  });
});
