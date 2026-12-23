// A planilha do cronograma: sete abas ligadas por fórmulas, no retrato do plano no momento do download. A pessoa mexe nas
// colunas douradas (status, nota, anotações, o que domina), e o resto se refaz: painel, semanas, peças, teses e exames.
// Cada fórmula vai com o valor já calculado (os visualizadores e o Modo de Exibição Protegido do Excel não calculam), e o
// teste confere esses valores com os do LibreOffice. Datas em TEXTO() só com dia e mês: o código do ano muda com o idioma.
import { SITE } from "@/config/site";
import type { EntradaZip } from "@/lib/zip";
import type { Tentativa } from "@/lib/tentativas";
import { DIAS_CURTOS, diaDaSemana, difDias, porExtenso, segundaDe } from "../datas";
import { NOME_CERTEZA, proximosExames } from "../exames";
import { semanas } from "../resumo";
import { MATERIAIS, nomeMaterial, type Atividade, type Cronograma, type DadosCronograma } from "../tipos";
import { type Celula, type Coluna, type Estilo, letra, Livro } from "./xlsx";

export interface EntradaPlanilha {
  dados: DadosCronograma;
  crono: Cronograma;
  hoje: string;
  tentativas: Pick<Tentativa, "exameId" | "criadaEm" | "resultado">[];
  /** o grifo em PNG, para o alto das abas */
  logo?: Uint8Array | null;
}

const C = {
  fundo: "07122B",
  cartao: "0D2038",
  linha: "1E3A5F",
  topo: "1B4F66",
  texto: "E8EEF7",
  fraco: "9DB0C9",
  verde: "5FC98A",
  ambar: "F2B544",
  ciano: "43D9EE",
  ouro: "D69C45",
  vermelho: "F28B82",
  link: "7CC4F5",
} as const;
/** O fundo da célula de cada peça (texto branco) e o tom claro dela, para o gráfico. */
const PECA: Record<string, [string, string]> = {
  apelacao: ["1D5FD1", "4C8DF5"],
  memoriais: ["15803D", "34B26B"],
  "resposta-acusacao": ["0F766E", "2BB8A8"],
  rese: ["4338CA", "8B7CF6"],
  "contrarrazoes-apelacao": ["7E22CE", "B36BEA"],
  "agravo-execucao": ["92600A", "D99A2B"],
  "queixa-crime": ["B93832", "EF6B63"],
  "revisao-criminal": ["BE185D", "EC5A9A"],
  "relaxamento-prisao": ["0E7490", "3BB4CF"],
};
export const ABAS = {
  painel: "📊 Painel",
  crono: "📅 Cronograma",
  semanas: "📆 Semanas",
  pecas: "⚖️ Peças e Teses",
  exames: "📈 Exames",
  artigos: "📖 Vade Mecum",
  config: "⚙️ Configurações",
} as const;
export const STATUS = ["✅ Concluído", "⏳ Em andamento", "⚪ Pendente"] as const;
const DOMINIO = ["🟢 Domino", "🟡 Estudando", "⚪ Não estudei"] as const;
const LEITURA = ["✅ Lido", "🔁 Reler", "⚪ Por ler"] as const;
const CATEGORIAS = [...MATERIAIS.map((m) => nomeMaterial(m.id)), nomeMaterial("livre")];
const CORTE = 6;

const serie = (dia: string) => difDias("1899-12-30", dia);
const url = (href: string) => (href.startsWith("/") ? SITE.url + href : href);
const soma = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const media = (xs: number[]) => (xs.length ? soma(xs) / xs.length : null);
const dois = (n: number) => String(n).padStart(2, "0");
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

const TITULO: Estilo = { fonte: "Georgia", tam: 18, negrito: true, cor: "FFFFFF", vertical: "center" };
const SUB: Estilo = { cor: C.fraco, tam: 10, vertical: "center" };
const SECAO: Estilo = { fonte: "Georgia", tam: 13, negrito: true, cor: "FFFFFF", vertical: "center" };
const CABECALHO: Estilo = { fundo: C.topo, cor: "FFFFFF", negrito: true, tam: 10, caixa: C.linha, alinhar: "center", vertical: "center", quebrar: true };
/** As colunas que são da pessoa. */
const SEU: Estilo = { fundo: C.ouro, cor: "03112C" };
const CORPO: Estilo = { caixa: C.linha, fundo: C.cartao, tam: 10, vertical: "center" };
const MEIO: Estilo = { alinhar: "center" };
const QUEBRA: Estilo = { quebrar: true };
const LINK: Estilo = { cor: C.link, sublinhado: true };
/** O link para outra aba: fundo claro, porque o LibreOffice o pinta de azul-escuro. */
const IR: Estilo = { fundo: "CFE3F5", cor: "0B2A4A", negrito: true, tam: 10, alinhar: "center" };
const DATA: Estilo = { num: "dd/mm/yyyy", alinhar: "center" };
const PCT: Estilo = { num: "0%", alinhar: "center" };
const NOTA: Estilo = { num: "0.0", alinhar: "center" };
const HORAS: Estilo = { num: '0.0"h"', alinhar: "center" };

export function livroDoCronograma({ dados: d, crono, hoje, tentativas, logo }: EntradaPlanilha): EntradaZip[] {
  const { config } = crono;
  const nomePeca = new Map(d.pecas.map((p) => [p.tipo, p]));
  const numeral = new Map(d.exames.map((e) => [e.id, e.numeral]));
  const { prova, inicio } = config;
  const as = crono.atividades;
  const livro = new Livro(
    { cor: C.texto, fundo: C.fundo, tam: 11, fonte: "Calibri" },
    {
      titulo: "Grifo: cronograma de estudos, 2ª fase da OAB em Direito Penal",
      autor: "Grifo (grifo.net.br)",
      quando: `${hoje}T12:00:00Z`,
      acento: "2E8BA8",
      graficos: { fundo: C.cartao, texto: C.texto, grade: C.linha },
    },
  );
  const painel = livro.aba(ABAS.painel, C.verde);
  const aba = livro.aba(ABAS.crono, C.ciano);
  const abaSem = livro.aba(ABAS.semanas, C.ciano);
  const abaPecas = livro.aba(ABAS.pecas, C.ouro);
  const abaEx = livro.aba(ABAS.exames, C.ouro);
  const abaArt = livro.aba(ABAS.artigos, C.ouro);
  const conf = livro.aba(ABAS.config, C.fraco);
  const faltam = difDias(hoje, prova);
  const nomeProva = config.exame ? `${config.exame}º Exame de Ordem` : "sua prova";

  // ---------------------------------------------------------------- Configurações
  const CFG = conf.q;
  const inicioSemana = segundaDe(as[0] && as[0].dia < inicio ? as[0].dia : inicio);
  const nSem = semanas(crono, d, hoje);
  const prox = proximosExames(d.calendario, d.passados, hoje, 4);
  const L_DIAS = 15; // a linha do cabeçalho "Seu tempo"
  const L_EXAMES = 26;
  const L_COMO = 33;
  conf
    .larguras([30, 18, 16, 14, 26, 22, 20, 18, 40])
    .altura(1, 32)
    .por("A1", "Configurações", TITULO)
    .por("A2", "As células douradas são suas: mude e as outras abas se refazem.", SUB)
    .por("A4", "A prova", SECAO);
  const linhasConf: [string, Celula, string?][] = [
    ["Dia da prova (2ª fase)", { v: serie(prova), s: { ...DATA, ...SEU, negrito: true } }, "Se a data mudar, troque aqui."],
    ["Exame", { v: config.exame ? `${config.exame}º Exame` : "Data escolhida por você", s: { ...MEIO, ...SEU } }],
    ["Começo do estudo", { v: serie(inicio), s: { ...DATA, ...SEU } }],
    ["Nota de aprovação", { v: CORTE, s: { ...NOTA, ...SEU } }, "6,0 de 10, pelo edital."],
    ["Primeira segunda-feira do plano", { f: "MIN(inicio,c_data)-WEEKDAY(MIN(inicio,c_data),2)+1", v: serie(inicioSemana), s: DATA }],
    ["Dias até a prova", { f: "prova-TODAY()", v: faltam, s: { ...MEIO, negrito: true, cor: C.ciano } }],
    ["Cronograma como estava em", { v: serie(hoje), s: DATA }, "O dia em que você baixou esta planilha."],
  ];
  linhasConf.forEach(([rotulo, cel, nota], i) => {
    conf.por(`A${5 + i}`, rotulo, CORPO).por(`B${5 + i}`, { ...cel, s: { ...CORPO, ...cel.s } });
    if (nota) conf.por(`C${5 + i}`, nota, SUB);
  });
  const nomes: [string, string][] = [
    ["prova", "$B$5"],
    ["inicio", "$B$7"],
    ["corte", "$B$8"],
    ["inicio_semana", "$B$9"],
    ["faltam", "$B$10"],
  ];

  conf.por(`A${L_DIAS - 1}`, "Seu tempo e as listas", SECAO);
  (["Dia da semana", "Minutos", null, null, "Status", "Categoria", "Situação da tese", "Leitura"] as const).forEach((n, i) => n && conf.por(`${letra(i)}${L_DIAS}`, n, { ...CABECALHO, ...(n === "Minutos" ? SEU : {}) }));
  DIAS_CURTOS.forEach((n, i) => conf.por(`A${L_DIAS + 1 + i}`, n, CORPO).por(`B${L_DIAS + 1 + i}`, { v: config.minutos[i]!, s: { ...CORPO, ...MEIO, ...SEU, num: '0" min"' } }));
  const totalMin = L_DIAS + 8;
  conf.por(`A${totalMin}`, "Por semana", { ...CORPO, negrito: true }).por(`B${totalMin}`, { f: `SUM(B${L_DIAS + 1}:B${L_DIAS + 7})/60`, v: soma(config.minutos) / 60, s: { ...CORPO, ...HORAS, negrito: true } });
  const lista = (col: string, xs: readonly string[]) => {
    xs.forEach((x, i) => conf.por(`${col}${L_DIAS + 1 + i}`, x, CORPO));
    return `${CFG}!$${col}$${L_DIAS + 1}:$${col}$${L_DIAS + xs.length}`;
  };
  const LISTAS = { status: lista("E", STATUS), categoria: lista("F", CATEGORIAS), dominio: lista("G", DOMINIO), leitura: lista("H", LEITURA) };
  nomes.push(["dias", `$A$${L_DIAS + 1}:$A$${L_DIAS + 7}`], ["semana_h", `$B$${totalMin}`], ["feito", `$E$${L_DIAS + 1}`], ["andando", `$E$${L_DIAS + 2}`], ["domino", `$G$${L_DIAS + 1}`], ["estudando", `$G$${L_DIAS + 2}`], ["lido", `$H$${L_DIAS + 1}`]);
  for (const [n, r] of nomes) livro.nome(n, `${CFG}!${r}`);

  conf.por(`A${L_EXAMES - 1}`, "Os próximos exames", SECAO);
  ["Exame", "1ª fase", "2ª fase", "Faltam", "De onde vem a data"].forEach((n, i) => conf.por(`${letra(i)}${L_EXAMES}`, n, CABECALHO));
  prox.forEach((e, i) => {
    const l = L_EXAMES + 1 + i;
    conf
      .por(`A${l}`, `${e.numero}º Exame`, CORPO)
      .por(`B${l}`, { v: serie(e.primeiraFase), s: { ...CORPO, ...DATA } })
      .por(`C${l}`, { v: serie(e.segundaFase), s: { ...CORPO, ...DATA } })
      .por(`D${l}`, { f: `C${l}-TODAY()`, v: difDias(hoje, e.segundaFase), s: { ...CORPO, ...MEIO, num: '0" dias"' } })
      .por(`E${l}`, { v: NOME_CERTEZA[e.certeza], ...(e.fonte ? { link: e.fonte } : {}), s: { ...CORPO, ...(e.fonte ? LINK : {}) } });
  });

  conf.por(`A${L_COMO - 1}`, "Como usar", SECAO);
  [
    "1. Na aba Cronograma, troque o Status de cada atividade ao terminar (a célula abre uma lista). O Painel, as Semanas e as Peças se refazem.",
    "2. A Nota do simulado também se digita lá, de 0 a 10: ela aparece na aba Exames e entra na média da peça.",
    "3. Para mudar uma atividade de dia, troque a Data. A semana e o dia se ajustam; depois, ordene a tabela pela Data.",
    "4. Para acrescentar uma atividade, escreva na primeira linha vazia embaixo da tabela: no Excel, ela cresce e traz as fórmulas.",
    "5. Os textos em azul e as atividades são links: abrem o vídeo, o artigo no Vade Mecum, o simulado ou o treino.",
    "6. No Excel, os botões do alto da aba Cronograma filtram por semana, status e categoria. Nos outros programas, use a seta do cabeçalho.",
    "7. A planilha é um retrato: para refazer o plano com o que mudou, use Recalcular em grifo.net.br/cronograma e baixe outra vez.",
  ].forEach((t, i) => conf.por(`A${L_COMO + i}`, t, { tam: 10.5 }));
  conf.por(`A${L_COMO + 8}`, { v: "Abrir o cronograma no site", link: url("/cronograma/"), s: LINK });
  conf
    .validar({ sqref: "B5 B7", tipo: "date", f1: "36526", f2: "73050", titulo: "Data", texto: "Escreva como 28/02/2027." })
    .validar({ sqref: "B8", tipo: "decimal", f1: "0", f2: "10" })
    .validar({ sqref: `B${L_DIAS + 1}:B${L_DIAS + 7}`, tipo: "whole", f1: "0", f2: "1440", titulo: "Minutos", texto: "Quanto você estuda neste dia da semana. O plano só muda no site; aqui, muda a comparação da aba Semanas." });

  // ---------------------------------------------------------------- Cronograma
  const L0 = 9; // a primeira linha de dados
  const LF = L0 + as.length - 1;
  // as contas alcançam as linhas que a pessoa acrescentar
  const LR = LF + 300;
  const melhorNota = (id: string, desde?: string) => {
    const ns = tentativas.filter((t) => t.exameId === id && (!desde || new Date(t.criadaEm).toLocaleDateString("en-CA") >= desde)).map((t) => t.resultado.total);
    return ns.length ? Math.round(Math.max(...ns) * 10) / 10 : null;
  };
  const ehLei = (h: string) => /^\/leis\//.test(h);
  const abrir = (a: Atividade) =>
    ({ video: "Assistir", lei: "Abrir a lei", peca: "Escrever a peça", questoes: a.id.startsWith("disc:") ? "Responder" : "Treinar", simulado: "Fazer o simulado", revisao: "Rever", livre: "Abrir" })[a.tipo];
  const meta = (a: Atividade) =>
    a.meta ? `${a.meta} questões` : a.tipo === "peca" ? "1 peça, com a correção" : a.id.startsWith("disc:") ? (/:[ab]$/.test(a.id) ? "2 discursivas" : "4 discursivas") : a.tipo === "simulado" ? "Peça e 4 questões, em 5h" : a.tipo === "lei" ? plural(a.links.length, "leitura", "leituras") : a.tipo === "video" ? "1 vídeo" : "";
  const linhas = as.map((a, k) => {
    const peca = a.peca ? nomePeca.get(a.peca) : undefined;
    const comNota = (a.tipo === "peca" && !a.id.endsWith(":a")) || a.tipo === "simulado";
    // os links de lei: os da própria leitura (com três ou mais, o primeiro já é o de "Abrir"); na peça, os artigos dela
    const leis = a.tipo === "lei" ? (a.links.length > 2 ? a.links.slice(1) : a.links) : a.tipo === "peca" || a.id.startsWith("fim:peca:") ? (peca?.leituras ?? []) : a.links.slice(1).filter((l) => ehLei(l.href));
    const semana = Math.floor(difDias(inicioSemana, a.dia) / 7) + 1;
    const progresso = a.feito ? 1 : 0;
    const situacao = a.feito ? "Feita" : a.dia < hoje ? "Atrasada" : a.dia === hoje ? "Hoje" : "No prazo";
    return { a, peca, leis, semana, progresso, situacao, nota: comNota && a.feito && a.exame ? melhorNota(a.exame, inicio) : null, exame: a.exame ? (numeral.get(a.exame) ?? "") : "", k };
  });
  const diaAlvo = as.find((a) => a.dia >= hoje)?.dia ?? as.at(-1)?.dia ?? hoje;
  const col = (nome: string, calc?: string, cabecalho?: Estilo): Coluna & { cabecalho?: Estilo } => ({ nome, calc, cabecalho });
  const colunas = [
    col("Semana", 'IF({Data}="","","S"&TEXT(INT(({Data}-inicio_semana)/7)+1,"00"))'),
    col("Dia", 'IF({Data}="","",INDEX(dias,WEEKDAY({Data},2)))'),
    col("Data", undefined, SEU),
    col("Peça prática / Atividade"),
    col("Categoria"),
    col("Peça"),
    col("Fundamentação legal"),
    col("Principais teses", 'IF({Peça}="","",IFERROR(INDEX(p_teses,MATCH({Peça},p_nome,0)),""))'),
    col("Meta"),
    col("Tempo"),
    col("Status", undefined, SEU),
    col("Progresso", "IF({Status}=feito,1,IF({Status}=andando,0.5,0))"),
    col("Nota", undefined, SEU),
    col("Situação", 'IF({Data}="","",IF({Status}=feito,"Feita",IF({Data}<TODAY(),"Atrasada",IF({Data}=TODAY(),"Hoje","No prazo"))))'),
    col("Abrir"),
    col("Vade Mecum"),
    col("Vade Mecum (2)"),
    col("Anotações", undefined, SEU),
    col("Exame"),
    col("Endereço"),
    col("Nº no dia", 'IF({Data}=dia_alvo,COUNTIF({^Data}:{Data},dia_alvo),"")'),
  ];
  const vazio: Celula = {};
  livro.repetir(aba, L0 - 1, L0 - 1);
  const doDia = new Map<string, number>();
  const tabelaCrono = aba.tabela({
    nome: "Cronograma",
    l: L0 - 1,
    colunas,
    cabecalho: CABECALHO,
    corpo: CORPO,
    linhas: linhas.map(({ a, peca, leis, semana, progresso, situacao, nota, exame }) => {
      const cheia = (a.tipo === "peca" || a.tipo === "simulado") && peca;
      const link = a.links[0] && url(a.links[0].href);
      const lei = (i: number): Celula => (leis[i] ? { v: leis[i].texto, link: url(leis[i].href), s: { ...LINK, ...QUEBRA } } : vazio);
      const n = a.dia === diaAlvo ? (doDia.get(a.dia) ?? 0) + 1 : 0;
      if (n) doDia.set(a.dia, n);
      return [
        { v: `S${dois(semana)}`, s: { ...MEIO, negrito: true } },
        { v: DIAS_CURTOS[diaDaSemana(a.dia)]!, s: { ...MEIO, cor: C.fraco } },
        { v: serie(a.dia), s: DATA },
        { v: a.titulo, ...(link ? { link } : {}), s: { ...QUEBRA, negrito: true, ...(cheia ? { fundo: PECA[peca.tipo]?.[0] ?? C.topo, cor: "FFFFFF" } : {}) } },
        { v: nomeMaterial(a.tipo), s: MEIO },
        peca ? { v: peca.nome, s: QUEBRA } : vazio,
        { v: a.tipo === "peca" || a.tipo === "simulado" || a.id.startsWith("fim:peca:") ? (peca?.fundamento ?? null) : a.tipo === "lei" ? a.links.map((l) => l.texto).join("; ") : null, s: QUEBRA },
        { v: peca ? peca.teses.join("; ") : "", s: { ...QUEBRA, cor: C.fraco } },
        { v: meta(a) || null, s: QUEBRA },
        { v: a.minutos, s: { ...MEIO, num: '0" min"' } },
        { v: a.feito ? STATUS[0] : STATUS[2], s: { negrito: true } },
        { v: progresso, s: PCT },
        { v: nota, s: NOTA },
        { v: situacao, s: MEIO },
        link ? { v: abrir(a), link, s: { ...LINK, ...MEIO } } : vazio,
        lei(0),
        lei(1),
        { v: a.detalhe && a.tipo === "livre" ? a.detalhe : null, s: QUEBRA },
        exame ? { v: exame } : vazio,
        link ? { v: link } : vazio,
        { v: n || "" },
      ];
    }),
  });
  const ABA = aba.q;
  const nomesCrono: [string, string][] = [
    ["c_semana", "A"],
    ["c_data", "C"],
    ["c_atividade", "D"],
    ["c_categoria", "E"],
    ["c_peca", "F"],
    ["c_tempo", "J"],
    ["c_status", "K"],
    ["c_progresso", "L"],
    ["c_nota", "M"],
    ["c_exame", "S"],
    ["c_link", "T"],
    ["c_nodia", "U"],
  ];
  for (const [n, c] of nomesCrono) livro.nome(n, `${ABA}!$${c}$${L0}:$${c}$${LR}`);
  const ate = (c: string) => `${c}${L0}:${c}${LR}`;
  aba.congelar = L0;
  aba
    .larguras([10, 7, 12, 40, 14, 23, 32, 58, 20, 10, 18, 12, 9, 12, 17, 26, 26, 34, 9, 30, 9], [18, 19, 20])
    .altura(1, 30)
    .altura(2, 16)
    .altura(3, 20)
    .altura(4, 20)
    .altura(5, 20)
    .altura(6, 5)
    .altura(7, 18)
    .altura(8, 30)
    .por("C1", `Cronograma até o dia da prova`, TITULO)
    .por("C2", { f: `"${nomeProva.charAt(0).toUpperCase() + nomeProva.slice(1)}, 2ª fase em "&TEXT(prova,"dd/mm")&"/"&YEAR(prova)&IF(faltam>1," • faltam "&faltam&" dias","")`, v: `${nomeProva.charAt(0).toUpperCase() + nomeProva.slice(1)}, 2ª fase em ${prova.slice(8)}/${prova.slice(5, 7)}/${prova.slice(0, 4)}${faltam > 1 ? ` • faltam ${faltam} dias` : ""}`, s: SUB });
  linhas.forEach(({ a }, i) => aba.altura(L0 + i, a.links.length > 2 ? 44 : 30));
  // a linha de cima do cabeçalho resume o que o filtro deixou à mostra
  const TOT: Estilo = { tam: 10, negrito: true, cor: C.ciano, alinhar: "center" };
  const notas = linhas.flatMap((x) => (x.nota === null ? [] : [x.nota]));
  aba
    .por("C7", "À mostra:", { ...TOT, cor: C.fraco, alinhar: "right", negrito: false })
    .por("D7", { f: `SUBTOTAL(103,${ate("D")})&IF(SUBTOTAL(103,${ate("D")})=1," atividade"," atividades")`, v: plural(as.length, "atividade", "atividades"), s: { ...TOT, alinhar: "left" } })
    .por("J7", { f: `SUBTOTAL(109,${ate("J")})/60`, v: soma(as.map((a) => a.minutos)) / 60, s: { ...TOT, num: '0.0"h"' } })
    .por("L7", { f: `IFERROR(SUBTOTAL(101,${ate("L")}),0)`, v: soma(linhas.map((x) => x.progresso)) / Math.max(1, as.length), s: { ...TOT, num: "0%" } })
    .por("M7", { f: `IFERROR(SUBTOTAL(101,${ate("M")}),"")`, v: media(notas) ?? "", s: { ...TOT, num: "0.0" } });
  if (logo) aba.desenhar({ tipo: "imagem", de: { c: 0, l: 0, dx: 14, dy: 3 }, largura: 54, altura: 54, png: logo, nome: "Grifo" });
  const segm = (coluna: string, rotulo: string, c: number, dx: number, ateC: number, ateDx: number, n: number) =>
    aba.desenhar({ tipo: "segmentacao", de: { c, l: 2, dx, dy: 1 }, ate: { c: ateC, l: 5, dx: ateDx, dy: 2 }, tabela: tabelaCrono, coluna, rotulo, colunas: n });
  segm("Semana", "SEMANA", 2, 0, 5, 150, Math.min(12, nSem.length));
  segm("Status", "STATUS", 6, 0, 7, 200, 3);
  segm("Categoria", "CATEGORIA", 7, 212, 12, 60, 7);
  aba
    .validar({ sqref: ate("K"), tipo: "list", f1: LISTAS.status, titulo: "Status", texto: "Escolha na lista. O progresso, o painel e as semanas mudam na hora." })
    .validar({ sqref: ate("E"), tipo: "list", f1: LISTAS.categoria })
    .validar({ sqref: ate("M"), tipo: "decimal", f1: "0", f2: "10", titulo: "Nota", texto: "De 0 a 10. Vai para a aba Exames e para a média da peça." })
    .validar({ sqref: ate("C"), tipo: "date", f1: "36526", f2: "73050", titulo: "Data", texto: "Mude o dia, e a semana se ajusta. Depois, ordene pela Data." })
    .barra({ sqref: ate("L"), cor: "2F9E68", max: 1 })
    .regra({ sqref: ate("N"), f: `$N${L0}="Atrasada"`, cor: C.ambar, negrito: true })
    .regra({ sqref: ate("N"), f: `$N${L0}="Hoje"`, cor: C.ciano, negrito: true })
    .regra({ sqref: `A${L0}:C${LR}`, f: `$N${L0}="Hoje"`, cor: "03112C", fundo: C.ciano, negrito: true })
    .regra({ sqref: ate("K"), f: `$K${L0}=feito`, cor: C.verde })
    .regra({ sqref: ate("K"), f: `$K${L0}=andando`, cor: C.ambar })
    .regra({ sqref: `A${L0}:C${LR}`, f: `$K${L0}=feito`, cor: C.verde })
    .regra({ sqref: ate("M"), f: `AND(ISNUMBER($M${L0}),$M${L0}>=corte)`, cor: C.verde, negrito: true })
    .regra({ sqref: ate("M"), f: `AND(ISNUMBER($M${L0}),$M${L0}<corte)`, cor: C.vermelho, negrito: true });

  // ---------------------------------------------------------------- Semanas
  const S0 = 5;
  const SF = S0 + nSem.length - 1;
  const contas = nSem.map((s) => {
    const x = linhas.filter((y) => y.semana === s.n);
    const feitas = x.filter((y) => y.progresso === 1);
    const pecas = x.filter((y) => y.a.tipo === "peca");
    return {
      s,
      total: x.length,
      feitas: feitas.length,
      previsto: soma(x.map((y) => y.a.minutos)) / 60,
      feito: soma(feitas.map((y) => y.a.minutos)) / 60,
      pecas: pecas.length,
      pecasFeitas: pecas.filter((y) => y.progresso === 1).length,
      simulados: x.filter((y) => y.a.tipo === "simulado").length,
      nota: media(x.flatMap((y) => (y.nota === null ? [] : [y.nota]))),
      progresso: x.length ? soma(x.map((y) => y.progresso)) / x.length : 0,
    };
  });
  abaSem.tabela({
    nome: "Semanas",
    l: S0 - 1,
    cabecalho: CABECALHO,
    corpo: CORPO,
    colunas: [
      col("Semana"),
      col("De", "inicio_semana+7*(ROW()-ROW({^Semana}))"),
      col("Até", "{De}+6"),
      col("Foco"),
      col("Atividades", "COUNTIFS(c_semana,{Semana})"),
      col("Feitas", "COUNTIFS(c_semana,{Semana},c_status,feito)"),
      col("Horas no plano", "SUMIFS(c_tempo,c_semana,{Semana})/60"),
      col("Horas feitas", "SUMIFS(c_tempo,c_semana,{Semana},c_status,feito)/60"),
      col("Tempo livre", "semana_h-{Horas no plano}"),
      col("Progresso", "IFERROR(SUMIFS(c_progresso,c_semana,{Semana})/{Atividades},0)"),
      col("Peças", 'COUNTIFS(c_semana,{Semana},c_categoria,"Peça")'),
      col("Peças feitas", 'COUNTIFS(c_semana,{Semana},c_categoria,"Peça",c_status,feito)'),
      col("Simulados", 'COUNTIFS(c_semana,{Semana},c_categoria,"Simulado")'),
      col("Média das notas", 'IFERROR(AVERAGEIFS(c_nota,c_semana,{Semana}),"")'),
      col("O que faltou, o que funcionou", undefined, SEU),
    ],
    linhas: contas.map((c) => [
      { v: `S${dois(c.s.n)}`, s: { ...MEIO, negrito: true } },
      { v: serie(c.s.de), s: DATA },
      { v: serie(c.s.ate), s: DATA },
      { v: c.s.foco, s: { negrito: true, ...QUEBRA } },
      { v: c.total, s: MEIO },
      { v: c.feitas, s: MEIO },
      { v: c.previsto, s: HORAS },
      { v: c.feito, s: HORAS },
      { v: soma(config.minutos) / 60 - c.previsto, s: HORAS },
      { v: c.progresso, s: PCT },
      { v: c.pecas, s: MEIO },
      { v: c.pecasFeitas, s: MEIO },
      { v: c.simulados, s: MEIO },
      { v: c.nota ?? "", s: NOTA },
      { s: QUEBRA },
    ]),
  });
  const totS = SF + 1;
  const T: Estilo = { ...CORPO, fundo: C.topo, negrito: true, ...MEIO };
  abaSem.congelar = S0;
  abaSem
    .larguras([10, 13, 13, 38, 12, 10, 12, 12, 12, 16, 10, 10, 12, 12, 50])
    .altura(1, 32)
    .altura(S0 - 1, 30)
    .por("A1", "Semana a semana", TITULO)
    .por("A2", "Tudo aqui vem da aba Cronograma. A última coluna é sua.", SUB)
    .pintar(`A${totS}:N${totS}`, T)
    .por(`A${totS}`, "Total", T)
    .por(`E${totS}`, { f: `SUM(E${S0}:E${SF})`, v: as.length, s: T })
    .por(`F${totS}`, { f: `SUM(F${S0}:F${SF})`, v: linhas.filter((x) => x.progresso === 1).length, s: T })
    .por(`G${totS}`, { f: `SUM(G${S0}:G${SF})`, v: soma(contas.map((c) => c.previsto)), s: { ...T, ...HORAS } })
    .por(`H${totS}`, { f: `SUM(H${S0}:H${SF})`, v: soma(contas.map((c) => c.feito)), s: { ...T, ...HORAS } })
    .por(`J${totS}`, { f: `IFERROR(H${totS}/G${totS},0)`, v: soma(contas.map((c) => c.previsto)) ? soma(contas.map((c) => c.feito)) / soma(contas.map((c) => c.previsto)) : 0, s: { ...T, ...PCT } })
    .por(`K${totS}`, { f: `SUM(K${S0}:K${SF})`, v: soma(contas.map((c) => c.pecas)), s: T })
    .por(`L${totS}`, { f: `SUM(L${S0}:L${SF})`, v: soma(contas.map((c) => c.pecasFeitas)), s: T })
    .por(`M${totS}`, { f: `SUM(M${S0}:M${SF})`, v: soma(contas.map((c) => c.simulados)), s: T })
    .barra({ sqref: `J${S0}:J${SF}`, cor: "2F9E68", max: 1 })
    .regra({ sqref: `A${S0}:D${SF}`, f: `AND(TODAY()>=$B${S0},TODAY()<=$C${S0})`, cor: C.ciano, negrito: true })
    .regra({ sqref: `A${S0}:D${SF}`, f: `AND($E${S0}>0,$F${S0}=$E${S0})`, cor: C.verde })
    .regra({ sqref: `A${S0}:D${SF}`, f: `AND($C${S0}<TODAY(),$F${S0}<$E${S0})`, cor: C.ambar })
    .regra({ sqref: `I${S0}:I${SF}`, f: `$I${S0}<-1`, cor: C.ambar, negrito: true });

  // ---------------------------------------------------------------- Exames
  const E0 = 5;
  const EF = E0 + d.exames.length - 1;
  const doExame = d.exames.map((e) => {
    const xs = linhas.filter((x) => x.exame === e.numeral);
    const site = melhorNota(e.id);
    const plan = xs.flatMap((x) => (x.nota === null ? [] : [x.nota]));
    const planilha: number | "" = plan.length ? Math.max(...plan) || "" : "";
    const melhor: number | "" = site === null && planilha === "" ? "" : Math.max(site ?? 0, planilha || 0);
    return { e, primeiro: xs[0], site, planilha, melhor, resultado: melhor === "" ? "" : melhor >= CORTE ? "Aprovação" : "Abaixo do corte" };
  });
  abaEx.tabela({
    nome: "Exames",
    l: E0 - 1,
    cabecalho: CABECALHO,
    corpo: CORPO,
    colunas: [
      col("Exame"),
      col("Data"),
      col("Peça"),
      col("Banca"),
      col("Simulado"),
      col("Prova e gabarito"),
      col("No cronograma", 'IFERROR(INDEX(c_data,MATCH({Exame},c_exame,0)),"")'),
      col("Status", 'IFERROR(INDEX(c_status,MATCH({Exame},c_exame,0)),"")'),
      col("Nota no site"),
      col("Nota na planilha", 'IFERROR(1/(1/SUMPRODUCT(MAX((c_exame={Exame})*c_nota))),"")'),
      col("Melhor nota", 'IF(COUNT({Nota no site},{Nota na planilha})=0,"",MAX({Nota no site},{Nota na planilha}))'),
      col("Resultado", 'IF({Melhor nota}="","",IF({Melhor nota}>=corte,"Aprovação","Abaixo do corte"))'),
      col("Anotações", undefined, SEU),
    ],
    linhas: doExame.map(({ e, primeiro, site, planilha, melhor, resultado }) => [
      { v: e.numeral, s: { ...MEIO, negrito: true } },
      { v: e.data ? serie(e.data) : null, s: DATA },
      { v: nomePeca.get(e.peca)?.nome ?? "", s: { fundo: PECA[e.peca]?.[0] ?? C.cartao, cor: "FFFFFF", negrito: true } },
      { v: e.fgv ? "FGV" : "Cespe", s: MEIO },
      e.simulado ? { v: "Fazer o simulado", link: url(e.simulado), s: { ...LINK, ...MEIO } } : vazio,
      e.prova ? { v: "Ver a prova", link: url(e.prova), s: { ...LINK, ...MEIO } } : vazio,
      { v: primeiro ? serie(primeiro.a.dia) : "", s: DATA },
      { v: primeiro ? (primeiro.a.feito ? STATUS[0] : STATUS[2]) : "" },
      { v: site, s: NOTA },
      { v: planilha, s: NOTA },
      { v: melhor, s: { ...NOTA, negrito: true } },
      { v: resultado, s: MEIO },
      { s: QUEBRA },
    ]),
  });
  const EX = abaEx.q;
  const exame = (n: string, c: string) => livro.nome(n, `${EX}!$${c}$${E0}:$${c}$${EF}`);
  exame("e_peca", "C");
  exame("e_banca", "D");
  exame("e_melhor", "K");
  abaEx.congelar = E0;
  abaEx
    .larguras([10, 13, 28, 9, 18, 17, 15, 18, 11, 12, 11, 17, 40])
    .altura(1, 32)
    .altura(E0 - 1, 30)
    .por("A1", "Histórico de exames", TITULO)
    .por("A2", "A peça de cada exame, quando ela está no seu cronograma e a sua melhor nota (a do site, até o download, ou a que você digitar na aba Cronograma).", SUB)
    .regra({ sqref: `K${E0}:L${EF}`, f: `AND(ISNUMBER($K${E0}),$K${E0}>=corte)`, cor: C.verde, negrito: true })
    .regra({ sqref: `K${E0}:L${EF}`, f: `AND(ISNUMBER($K${E0}),$K${E0}<corte)`, cor: C.vermelho, negrito: true })
    .regra({ sqref: `H${E0}:H${EF}`, f: `$H${E0}=feito`, cor: C.verde })
    .barra({ sqref: `K${E0}:K${EF}`, cor: "2B5C8F", max: 10 });

  // ---------------------------------------------------------------- Peças e teses
  const P0 = 5;
  const PF = P0 + d.pecas.length - 1;
  const totalFgv = d.exames.filter((e) => e.fgv).length;
  const vezes = (tipo: string) => d.exames.filter((e) => e.fgv && e.peca === tipo).length;
  const pecas = [...d.pecas].sort((a, b) => vezes(b.tipo) - vezes(a.tipo) || b.chance - a.chance);
  const daPeca = (tipo: string) => {
    const xs = linhas.filter((x) => x.a.peca === tipo && (x.a.tipo === "peca" || x.a.tipo === "simulado"));
    return { total: xs.length, feitas: xs.filter((x) => x.progresso === 1).length, nota: media(doExame.flatMap((x) => (x.e.peca === tipo && x.melhor !== "" ? [x.melhor] : []))) };
  };
  abaPecas.tabela({
    nome: "Pecas",
    l: P0 - 1,
    cabecalho: CABECALHO,
    corpo: CORPO,
    colunas: [
      col("Peça"),
      col("Fundamentação legal"),
      col("Prazo"),
      col("Quando cabe"),
      col("Vezes na FGV", 'COUNTIFS(e_peca,{Peça},e_banca,"FGV")'),
      col("% dos exames", '{Vezes na FGV}/COUNTIFS(e_banca,"FGV")'),
      col("Última vez"),
      col("Chance no próximo"),
      col("No cronograma", 'COUNTIFS(c_peca,{Peça},c_categoria,"Peça")+COUNTIFS(c_peca,{Peça},c_categoria,"Simulado")'),
      col("Feitas", 'COUNTIFS(c_peca,{Peça},c_categoria,"Peça",c_status,feito)+COUNTIFS(c_peca,{Peça},c_categoria,"Simulado",c_status,feito)'),
      col("Sua média", 'IFERROR(AVERAGEIFS(e_melhor,e_peca,{Peça}),"")'),
      col("Principais teses"),
      col("Vade Mecum"),
      col("Anotações", undefined, SEU),
    ],
    linhas: pecas.map((p) => {
      const c = daPeca(p.tipo);
      const n = vezes(p.tipo);
      return [
        { v: p.nome, s: { fundo: PECA[p.tipo]?.[0] ?? C.topo, cor: "FFFFFF", negrito: true, ...QUEBRA } },
        { v: p.fundamento, s: QUEBRA },
        { v: p.prazo, s: QUEBRA },
        { v: p.cabimento, s: { ...QUEBRA, cor: C.fraco } },
        { v: n, s: { ...MEIO, negrito: true } },
        { v: n / totalFgv, s: PCT },
        { v: p.ultima, s: MEIO },
        { v: Math.round(p.chance * 1000) / 1000, s: PCT },
        { v: c.total, s: MEIO },
        { v: c.feitas, s: MEIO },
        { v: c.nota ?? "", s: NOTA },
        { v: p.teses.join("; "), s: QUEBRA },
        p.leituras[0] ? { v: p.leituras[0].texto, link: url(p.leituras[0].href), s: { ...LINK, ...QUEBRA } } : vazio,
        { s: QUEBRA },
      ];
    }),
  });
  const PE = abaPecas.q;
  livro.nome("p_nome", `${PE}!$A$${P0}:$A$${PF}`);
  livro.nome("p_teses", `${PE}!$L$${P0}:$L$${PF}`);
  pecas.forEach((_, i) => abaPecas.altura(P0 + i, 58));
  const T0 = PF + 5;
  const TF = T0 + d.teses.length - 1;
  abaPecas.tabela({
    nome: "Teses",
    l: T0 - 1,
    cabecalho: CABECALHO,
    corpo: CORPO,
    colunas: [col("Tese"), col("Grupo"), col("Situação", undefined, SEU), col("Fundamento e precedente (anote)", undefined, SEU), col("Em quantos exames"), col("% dos exames da FGV", `{Em quantos exames}/COUNTIFS(e_banca,"FGV")`)],
    linhas: d.teses.map((t) => [{ v: t.nome, s: { negrito: true, ...QUEBRA } }, { v: t.grupo }, { v: DOMINIO[2] }, { s: QUEBRA }, { v: t.exames, s: MEIO }, { v: t.exames / totalFgv, s: PCT }]),
  });
  livro.nome("t_situacao", `${PE}!$C$${T0}:$C$${TF}`);
  livro.nome("t_nome", `${PE}!$A$${T0}:$A$${TF}`);
  abaPecas.congelar = 3;
  abaPecas
    .larguras([28, 24, 24, 44, 12, 14, 10, 13, 13, 10, 10, 44, 22, 40])
    .altura(1, 32)
    .altura(P0 - 1, 30)
    .altura(T0 - 1, 30)
    .por("A1", "Banco de peças e teses", TITULO)
    .por("A2", "“Chance no próximo” é a estimativa do Grifo pelo histórico, não uma promessa. A média usa a sua melhor nota em cada exame.", SUB)
    .por(`A${T0 - 2}`, "As teses que a FGV mais cobrou", SECAO)
    .barra({ sqref: `F${P0}:F${PF}`, cor: "2B5C8F", max: `MAX($F$${P0}:$F$${PF})` })
    .barra({ sqref: `H${P0}:H${PF}`, cor: "8A6A2E", max: `MAX($H$${P0}:$H$${PF})` })
    .barra({ sqref: `F${T0}:F${TF}`, cor: "2B5C8F", max: `MAX($F$${T0}:$F$${TF})` })
    .validar({ sqref: `C${T0}:C${TF}`, tipo: "list", f1: LISTAS.dominio, titulo: "Situação", texto: "Escolha na lista: o Painel conta as teses que você domina." })
    .regra({ sqref: `C${T0}:C${TF}`, f: `$C${T0}=domino`, cor: C.verde, negrito: true })
    .regra({ sqref: `C${T0}:C${TF}`, f: `$C${T0}=estudando`, cor: C.ambar })
    .regra({ sqref: `K${P0}:K${PF}`, f: `AND(ISNUMBER($K${P0}),$K${P0}>=corte)`, cor: C.verde, negrito: true })
    .regra({ sqref: `K${P0}:K${PF}`, f: `AND(ISNUMBER($K${P0}),$K${P0}<corte)`, cor: C.vermelho, negrito: true });

  // ---------------------------------------------------------------- Vade Mecum
  const A0 = 5;
  const AF = A0 + d.artigos.length - 1;
  abaArt.tabela({
    nome: "Artigos",
    l: A0 - 1,
    cabecalho: CABECALHO,
    corpo: CORPO,
    colunas: [col("Artigo"), col("O que diz"), col("Em quantos exames"), col("% dos exames da FGV", '{Em quantos exames}/COUNTIFS(e_banca,"FGV")'), col("Leitura", undefined, SEU), col("Lido em", undefined, SEU), col("Anotações", undefined, SEU)],
    linhas: d.artigos.map((a) => [
      { v: a.rotulo, ...(a.href ? { link: url(a.href) } : {}), s: { ...(a.href ? LINK : {}), negrito: true } },
      { v: a.resumo, s: QUEBRA },
      { v: a.exames, s: MEIO },
      { v: a.exames / totalFgv, s: PCT },
      { v: LEITURA[2] },
      { s: DATA },
      { s: QUEBRA },
    ]),
  });
  livro.nome("a_leitura", `${abaArt.q}!$E$${A0}:$E$${AF}`);
  abaArt.congelar = A0;
  abaArt
    .larguras([22, 70, 12, 16, 14, 13, 50])
    .altura(1, 32)
    .altura(A0 - 1, 30)
    .por("A1", "Os artigos mais cobrados", TITULO)
    .por("A2", { v: `Os ${d.artigos.length} artigos que mais aparecem nos gabaritos da FGV. O nome abre o artigo no Vade Mecum do Grifo.`, s: SUB })
    .barra({ sqref: `D${A0}:D${AF}`, cor: "2B5C8F", max: `MAX($D$${A0}:$D$${AF})` })
    .validar({ sqref: `E${A0}:E${AF}`, tipo: "list", f1: LISTAS.leitura })
    .validar({ sqref: `F${A0}:F${AF}`, tipo: "date", f1: "36526", f2: "73050" })
    .regra({ sqref: `E${A0}:E${AF}`, f: `$E${A0}=lido`, cor: C.verde })
    .regra({ sqref: `E${A0}:E${AF}`, f: `LEFT($E${A0},1)<>LEFT("${LEITURA[2]}",1)`, cor: C.ambar });

  // ---------------------------------------------------------------- Painel
  const P = {
    feitas: linhas.filter((x) => x.progresso === 1).length,
    fracao: soma(linhas.map((x) => x.progresso)) / Math.max(1, as.length),
    pecas: soma(contas.map((c) => c.pecas + c.simulados)),
    pecasFeitas: linhas.filter((x) => (x.a.tipo === "peca" || x.a.tipo === "simulado") && x.progresso === 1).length,
    simulados: soma(contas.map((c) => c.simulados)),
    simuladosFeitos: linhas.filter((x) => x.a.tipo === "simulado" && x.progresso === 1).length,
    media: media(doExame.flatMap((x) => (x.melhor === "" ? [] : [x.melhor]))),
    hoje: linhas.filter((x) => x.a.dia === hoje),
    atrasadas: linhas.filter((x) => x.situacao === "Atrasada").length,
    adiantadas: linhas.filter((x) => x.a.dia > hoje && x.progresso === 1).length,
  };
  const minHoje = soma(P.hoje.map((x) => x.a.minutos));
  const SEM = abaSem.q;
  painel
    .larguras([4, 34, 15, 2, 34, 15, 2, 34, 15, 2, 14, 14, 14, 14, 14])
    .altura(1, 34)
    .altura(2, 20)
    .altura(3, 4)
    .altura(4, 10)
    .pintar("A3:O3", { fundo: "2E8BA8" })
    .por("C1", "GRIFO — CRONOGRAMA DE ESTUDOS • 2ª FASE OAB (DIREITO PENAL)", TITULO)
    .por("C2", {
      f: `"${nomeProva.charAt(0).toUpperCase() + nomeProva.slice(1)}: 2ª fase em "&TEXT(prova,"dd/mm")&"/"&YEAR(prova)&IF(faltam>1," • faltam "&faltam&" dias",IF(faltam=1," • é amanhã",IF(faltam=0," • é hoje","")))`,
      v: `${nomeProva.charAt(0).toUpperCase() + nomeProva.slice(1)}: 2ª fase em ${prova.slice(8)}/${prova.slice(5, 7)}/${prova.slice(0, 4)}${faltam > 1 ? ` • faltam ${faltam} dias` : faltam === 1 ? " • é amanhã" : faltam === 0 ? " • é hoje" : ""}`,
      s: { ...SUB, tam: 11 },
    })
    .por("H2", { v: `Retrato de ${porExtenso(hoje)}`, s: { ...SUB, alinhar: "left" } });
  if (logo) painel.desenhar({ tipo: "imagem", de: { c: 1, l: 0, dx: 160, dy: 4 }, largura: 62, altura: 62, png: logo, nome: "Grifo" });
  const cartao = (i: number, rotulo: string, valor: Celula, barra: { f: string; v: number } | null, nota: Celula, mini?: { dados: string; cor: string; tipo: "line" | "column"; max?: number }) => {
    const [c, m] = [["B", "C"], ["E", "F"], ["H", "I"]][i % 3]!;
    const l = i < 3 ? 5 : 10;
    painel
      .pintar(`${c}${l}:${m}${l + 3}`, { fundo: C.cartao })
      .por(`${c}${l}`, rotulo, { fundo: C.cartao, cor: C.fraco, tam: 10, recuo: 1 })
      .por(`${c}${l + 1}`, { ...valor, s: { fundo: C.cartao, tam: 20, negrito: true, cor: "FFFFFF", recuo: 1, alinhar: "left", ...valor.s } })
      .por(`${c}${l + 3}`, { ...nota, s: { fundo: C.cartao, cor: C.fraco, tam: 9, recuo: 1, ...nota.s } })
      .altura(l, 20)
      .altura(l + 1, 30)
      .altura(l + 2, 9)
      .altura(l + 3, 20);
    if (barra) painel.por(`${c}${l + 2}`, { ...barra, s: { fundo: C.linha, num: ";;;" } }).barra({ sqref: `${c}${l + 2}`, cor: "3FBF8A", max: 1 });
    if (mini) painel.mini({ em: `${m}${l + 1}`, dados: mini.dados, cor: mini.cor, tipo: mini.tipo, max: mini.max });
  };
  painel.altura(9, 8).altura(14, 12);
  cartao(
    0,
    "Progresso geral",
    { f: "IFERROR(SUM(c_progresso)/COUNTA(c_atividade),0)", v: P.fracao, s: { num: '0%" concluído"', cor: C.verde } },
    { f: "B6", v: P.fracao },
    { f: 'COUNTIFS(c_status,feito)&" de "&COUNTA(c_atividade)&" atividades"', v: `${P.feitas} de ${as.length} atividades` },
    { dados: `${SEM}!J${S0}:J${SF}`, cor: C.verde, tipo: "column", max: 1 },
  );
  const PEC = 'COUNTIFS(c_categoria,"Peça",c_status,feito)+COUNTIFS(c_categoria,"Simulado",c_status,feito)';
  const PEC_T = 'COUNTIFS(c_categoria,"Peça")+COUNTIFS(c_categoria,"Simulado")';
  cartao(
    1,
    "Peças praticadas",
    { f: `${PEC}&" / "&(${PEC_T})`, v: `${P.pecasFeitas} / ${P.pecas}` },
    { f: `IFERROR((${PEC})/(${PEC_T}),0)`, v: P.pecas ? P.pecasFeitas / P.pecas : 0 },
    { v: "Contando as dos simulados completos" },
    { dados: `${SEM}!L${S0}:L${SF}`, cor: C.ciano, tipo: "line" },
  );
  cartao(
    2,
    "Teses que você domina",
    { f: 'COUNTIFS(t_situacao,domino)&" / "&COUNTA(t_nome)', v: `0 / ${d.teses.length}` },
    { f: "IFERROR(COUNTIFS(t_situacao,domino)/COUNTA(t_nome),0)", v: 0 },
    { f: 'COUNTIFS(t_situacao,estudando)&" em estudo • marque na aba Peças e Teses"', v: "0 em estudo • marque na aba Peças e Teses" },
  );
  const mediaTexto = P.media === null ? "Sem nota ainda" : `Média das notas: ${(Math.round(P.media * 10) / 10).toFixed(1).replace(".", ",")}`;
  cartao(
    3,
    "Simulados completos",
    { f: 'COUNTIFS(c_categoria,"Simulado",c_status,feito)&" / "&COUNTIFS(c_categoria,"Simulado")', v: `${P.simuladosFeitos} / ${P.simulados}` },
    { f: 'IFERROR(COUNTIFS(c_categoria,"Simulado",c_status,feito)/COUNTIFS(c_categoria,"Simulado"),0)', v: P.simulados ? P.simuladosFeitos / P.simulados : 0 },
    { f: 'IF(COUNT(e_melhor)=0,"Sem nota ainda","Média das notas: "&FIXED(AVERAGE(e_melhor),1))', v: mediaTexto },
    { dados: `${SEM}!N${S0}:N${SF}`, cor: C.ambar, tipo: "line", max: 10 },
  );
  cartao(
    4,
    "Meta de hoje",
    { f: 'IF(COUNTIFS(c_data,TODAY())=0,"Dia livre",SUMIFS(c_tempo,c_data,TODAY())&" min")', v: P.hoje.length ? `${minHoje} min` : "Dia livre" },
    { f: "IFERROR(SUMIFS(c_progresso,c_data,TODAY())/COUNTIFS(c_data,TODAY()),0)", v: P.hoje.length ? soma(P.hoje.map((x) => x.progresso)) / P.hoje.length : 0 },
    { f: 'COUNTIFS(c_data,TODAY(),c_status,feito)&" de "&COUNTIFS(c_data,TODAY())&" feitas"', v: `${P.hoje.filter((x) => x.progresso === 1).length} de ${P.hoje.length} feitas` },
  );
  const atrasadas = 'COUNTIFS(c_data,"<"&TODAY(),c_status,"<>"&feito)';
  cartao(
    5,
    "Situação da preparação",
    { f: `IF(${atrasadas}=0,"Em dia",${atrasadas}&IF(${atrasadas}=1," atrasada"," atrasadas"))`, v: P.atrasadas ? `${P.atrasadas} ${P.atrasadas === 1 ? "atrasada" : "atrasadas"}` : "Em dia" },
    null,
    { f: `IF(${atrasadas}>0,HYPERLINK("${url("/cronograma/")}","Recalcule em grifo.net.br/cronograma"),COUNTIFS(c_data,">"&TODAY(),c_status,feito)&" adiantadas")`, v: P.atrasadas ? "Recalcule em grifo.net.br/cronograma" : `${P.adiantadas} adiantadas` },
  );
  painel.regra({ sqref: "H11", f: '$H$11="Em dia"', cor: C.verde }).regra({ sqref: "H11", f: '$H$11<>"Em dia"', cor: C.ambar });

  // o dia: a lista muda com a data da célula dourada
  const D0 = 17;
  const NA_LISTA = 10;
  livro.nome("dia_alvo", `${painel.q}!$H$15`);
  painel
    .altura(15, 24)
    .por("B15", "O que estudar no dia", SECAO)
    .por("H15", {
      f: 'IFERROR(IF(COUNTIFS(c_data,">="&TODAY())=0,MAX(c_data),SMALL(c_data,COUNTIFS(c_data,"<"&TODAY())+1)),TODAY())',
      v: serie(diaAlvo),
      s: { ...SEU, num: "dd/mm/yyyy", negrito: true, alinhar: "center", caixa: C.linha },
    })
    .por("E15", { v: "Troque a data para ver outro dia  →", s: { ...SUB, alinhar: "right" } })
    .validar({ sqref: "H15", tipo: "date", f1: "36526", f2: "73050", titulo: "Que dia mostrar?", texto: "Sem mexer, é hoje (ou o próximo dia de estudo). Escreva outra data para ver o dia dela." });
  painel.juntar(`B${D0 - 1}:C${D0 - 1}`, "Atividade", CABECALHO);
  for (const [c, n] of [["E", "O que ler"], ["F", "Categoria"], ["H", "Peça"], ["I", "Tempo"]] as const) painel.por(`${c}${D0 - 1}`, n, CABECALHO);
  painel.altura(D0 - 1, 20);
  const alvo = linhas.filter((x) => x.a.dia === diaAlvo);
  livro.nome("c_leitura", `${ABA}!$G$${L0}:$G$${LR}`);
  for (let i = 0; i < NA_LISTA; i++) {
    const l = D0 + i;
    const x = alvo[i];
    const m = `MATCH($A${l},c_nodia,0)`;
    const texto = (nome: string) => `IFERROR(INDEX(${nome},${m})&"","")`;
    const linkDe = x?.a.links[0] ? url(x.a.links[0].href) : null;
    painel
      .altura(l, 20)
      .por(`A${l}`, i + 1, { cor: C.fraco, tam: 9, alinhar: "center" })
      .juntar(`B${l}:C${l}`, { f: `IFERROR(IF(INDEX(c_link,${m})="",INDEX(c_atividade,${m}),HYPERLINK(INDEX(c_link,${m}),INDEX(c_atividade,${m}))),"")`, v: x ? x.a.titulo : "" }, { ...CORPO, ...(linkDe ? LINK : {}), negrito: true })
      .por(`E${l}`, { f: texto("c_leitura"), v: x?.a.tipo === "lei" ? x.a.links.map((k) => k.texto).join("; ") : x?.peca && (x.a.tipo === "peca" || x.a.tipo === "simulado" || x.a.id.startsWith("fim:peca:")) ? x.peca.fundamento : "", s: { ...CORPO, cor: C.fraco } })
      .por(`F${l}`, { f: texto("c_categoria"), v: x ? nomeMaterial(x.a.tipo) : "", s: { ...CORPO, ...MEIO } })
      .por(`H${l}`, { f: texto("c_peca"), v: x?.peca?.nome ?? "", s: CORPO })
      .por(`I${l}`, { f: `IFERROR(INDEX(c_tempo,${m}),"")`, v: x ? x.a.minutos : "", s: { ...CORPO, ...MEIO, num: '0" min"' } });
  }
  painel.regra({ sqref: `B${D0}:I${D0 + NA_LISTA - 1}`, f: `IFERROR(INDEX(c_status,MATCH($A${D0},c_nodia,0))=feito,FALSE)`, cor: C.verde });

  // por material
  const M0 = D0 + NA_LISTA + 3;
  painel.por(`B${M0 - 2}`, "Por material", SECAO).altura(M0 - 2, 24);
  for (const [c, n] of [["B", "Material"], ["C", "Feitas"], ["E", "Progresso"], ["F", "No plano"], ["H", "Horas no plano"], ["I", "Horas feitas"]] as const) painel.por(`${c}${M0 - 1}`, n, CABECALHO);
  CATEGORIAS.forEach((n, i) => {
    const l = M0 + i;
    const xs = linhas.filter((x) => nomeMaterial(x.a.tipo) === n);
    const ok = xs.filter((x) => x.progresso === 1);
    painel
      .altura(l, 19)
      .por(`B${l}`, n, { ...CORPO, negrito: true })
      .por(`C${l}`, { f: `COUNTIFS(c_categoria,$B${l},c_status,feito)`, v: ok.length, s: { ...CORPO, ...MEIO } })
      .por(`E${l}`, { f: `IFERROR(SUMIFS(c_progresso,c_categoria,$B${l})/F${l},0)`, v: xs.length ? soma(xs.map((x) => x.progresso)) / xs.length : 0, s: { ...CORPO, ...PCT } })
      .por(`F${l}`, { f: `COUNTIFS(c_categoria,$B${l})`, v: xs.length, s: { ...CORPO, ...MEIO } })
      .por(`H${l}`, { f: `SUMIFS(c_tempo,c_categoria,$B${l})/60`, v: soma(xs.map((x) => x.a.minutos)) / 60, s: { ...CORPO, ...HORAS } })
      .por(`I${l}`, { f: `SUMIFS(c_tempo,c_categoria,$B${l},c_status,feito)/60`, v: soma(ok.map((x) => x.a.minutos)) / 60, s: { ...CORPO, ...HORAS } });
  });
  const MF = M0 + CATEGORIAS.length - 1;
  painel.barra({ sqref: `E${M0}:E${MF}`, cor: "2F9E68", max: 1 });
  painel
    .altura(MF + 2, 22)
    .juntar(`B${MF + 2}:C${MF + 2}`, { v: "Marcar o que fez, na aba Cronograma", ir: `${ABA}!K${L0}` }, IR)
    .por(`E${MF + 2}`, { v: "Como usar esta planilha", ir: `${CFG}!A${L_COMO - 1}`, s: IR })
    .por(`H${MF + 2}`, { v: "Recalcular no site", link: url("/cronograma/"), s: LINK });

  painel
    .desenhar({
      tipo: "grafico",
      de: { c: 10, l: 4 },
      ate: { c: 15, l: 13 + 5 },
      grafico: {
        titulo: "Quantas vezes a FGV cobrou cada peça",
        sentido: "bar",
        rotulos: true,
        series: [
          {
            nome: "Vezes na FGV",
            nomeRef: `${PE}!$E$${P0 - 1}`,
            categorias: `${PE}!$A$${P0}:$A$${PF}`,
            valores: `${PE}!$E$${P0}:$E$${PF}`,
            cor: "2E8BA8",
            cores: pecas.map((p) => PECA[p.tipo]?.[1] ?? "2E8BA8"),
            cache: { categorias: pecas.map((p) => p.nome), valores: pecas.map((p) => vezes(p.tipo)) },
          },
        ],
      },
    })
    .desenhar({
      tipo: "grafico",
      de: { c: 10, l: 13 + 6 },
      ate: { c: 15, l: MF + 1 },
      grafico: {
        titulo: "Horas por semana: no plano e feitas",
        sentido: "col",
        formato: "0",
        series: (
          [
            ["Horas no plano", "G", "4C8DF5", contas.map((c) => c.previsto)],
            ["Horas feitas", "H", "5FC98A", contas.map((c) => c.feito)],
          ] as const
        ).map(([nome, c, cor, valores]) => ({
          nome,
          nomeRef: `${SEM}!$${c}$${S0 - 1}`,
          categorias: `${SEM}!$A$${S0}:$A$${SF}`,
          valores: `${SEM}!$${c}$${S0}:$${c}$${SF}`,
          cor,
          cache: { categorias: contas.map((x) => `S${dois(x.s.n)}`), valores: [...valores] },
        })),
      },
    });

  return livro.arquivos();
}
