// O diagnóstico de "Meu desempenho": não só a nota, mas o que a pessoa acerta, o que esquece, por que perde os pontos e o
// que estudar primeiro. Funções puras sobre as correções guardadas dos simulados (retroativo: vale para as antigas) e
// sobre as respostas de tese do treino e dos jogos (grifo:erros).
import type { ResultadoExame } from "@/lib/correcao/grader";
import type { Evento } from "@/lib/erros";
import type { Placar } from "@/lib/atividade";
import { grupoDoTitulo, infoTema, temaDoItem, TEMAS_PECA, type TemaPeca } from "./temas";
import { assuntosNoTexto } from "./teses";
import type { AssuntoInfo, DadosDiagnostico } from "./tipos";

/** O mínimo de itens (ou de respostas) para afirmar alguma coisa sobre uma parte ou um assunto. */
export const MINIMO = 3;

export type EstadoItem = "inteiro" | "parte" | "nada";
/** Por que o ponto não veio. */
export type Causa = "branco" | "ausente" | "artigo" | "incompleto";

export interface ItemFeito {
  tentativa: string;
  exameId: string;
  quando: number;
  /** "peca", "q1"… */
  parte: string;
  n: string;
  /** a parte da peça; null nas questões */
  tema: TemaPeca | null;
  assuntos: string[];
  descricao: string;
  o: number;
  v: number;
  estado: EstadoItem;
  /** a peça ou a questão inteira ficou em branco */
  branco: boolean;
  perdas: Partial<Record<Causa, number>>;
  /** o que a correção não achou (o rótulo de cada componente) */
  faltou: string[];
}

interface TentativaMinima {
  id: string;
  exameId: string;
  criadaEm: number;
  resultado: ResultadoExame;
}

const EPS = 1e-6;
const COM_ASSUNTO: (TemaPeca | null)[] = [null, "preliminares", "principal", "subsidiarias"];

/**
 * Os itens da tabela de pontos de um simulado, classificados. `artigos`: os componentes que cobram só o artigo
 * ("peca:3:b"), que a correção guardada não distingue dos outros.
 */
export function itensDaTentativa(t: TentativaMinima, artigos: Set<string> = new Set()): ItemFeito[] {
  return t.resultado.partes.flatMap((parte) => {
    const branco = parte.aviso?.tipo === "vazia";
    const grupo = grupoDoTitulo(parte.titulo ?? "");
    return parte.itens.map((it): ItemFeito => {
      const tema = parte.parte === "peca" ? temaDoItem(it.secao, it.descricao, grupo) : null;
      const perdido = Math.max(0, it.valor - it.obtido);
      const estado: EstadoItem = perdido <= EPS ? "inteiro" : it.obtido > EPS ? "parte" : "nada";
      const comps = it.componentes ?? [];
      const ehArtigo = (id: string) => artigos.has(`${parte.parte}:${it.n}:${id}`);
      const perdas: ItemFeito["perdas"] = {};
      if (perdido > EPS) {
        if (branco) perdas.branco = perdido;
        else if (estado === "nada") perdas[comps.length > 0 && comps.every((c) => ehArtigo(c.id)) ? "artigo" : "ausente"] = perdido;
        else {
          // o item pontuou em parte: o que se perdeu, repartido entre o artigo e o resto da explicação
          const falta = comps.map((c) => ({ v: Math.max(0, c.valor - c.obtido), artigo: ehArtigo(c.id) })).filter((c) => c.v > EPS);
          const soma = falta.reduce((s, c) => s + c.v, 0);
          const doArtigo = soma ? (falta.filter((c) => c.artigo).reduce((s, c) => s + c.v, 0) / soma) * perdido : 0;
          if (doArtigo > EPS) perdas.artigo = doArtigo;
          if (perdido - doArtigo > EPS) perdas.incompleto = perdido - doArtigo;
        }
      }
      return {
        tentativa: t.id,
        exameId: t.exameId,
        quando: t.criadaEm,
        parte: parte.parte,
        n: String(it.n),
        tema,
        assuntos: COM_ASSUNTO.includes(tema) ? assuntosNoTexto(it.descricao) : [],
        descricao: it.descricao,
        o: it.obtido,
        v: it.valor,
        estado,
        branco,
        perdas,
        faltou: branco ? [] : comps.filter((c) => c.valor - c.obtido > EPS).map((c) => c.rotulo).filter(Boolean),
      };
    });
  });
}

export interface Contagem {
  n: number;
  inteiros: number;
  partes: number;
  nadas: number;
}
export interface TemaDiag extends Contagem {
  id: TemaPeca;
  /** pontos perdidos por prova nesta parte (sem contar a peça em branco) */
  perdido: number;
  /** a fração dos pontos da parte que veio */
  pontos: number;
  /** a mudança de `pontos` da primeira metade dos simulados para a segunda (null com menos de 4) */
  tendencia: number | null;
  treino: Placar;
  /** os itens que não vieram inteiros, do mais recente para o mais antigo */
  perdidos: ItemFeito[];
}
export interface ParteDiag {
  id: string;
  nome: string;
  o: number;
  v: number;
  /** em quantas provas ficou em branco */
  brancos: number;
  perdido: number;
}
export type NivelAssunto = "forte" | "medio" | "fraco" | "novo";
export interface AssuntoDiag extends AssuntoInfo {
  /** itens dos simulados e respostas do treino somados */
  n: number;
  /** a fração acertada (o item conta pelos pontos que rendeu); null sem nada feito */
  taxa: number | null;
  simulados: Contagem;
  treino: Placar;
  nivel: NivelAssunto;
  /** quanto vale estudar: o que mais cai e a pessoa menos acerta */
  prioridade: number;
  perdidos: ItemFeito[];
}
export interface Troca {
  de: string;
  para: string;
  n: number;
}
export interface Diagnostico {
  /** quantos simulados entraram */
  provas: number;
  media: number | null;
  temas: TemaDiag[];
  causas: { id: Causa; perdido: number; itens: number }[];
  partes: ParteDiag[];
  assuntos: AssuntoDiag[];
  /** simulados com a peça errada (na prova, a peça valeria zero) e quanto ela rendeu, em média, neles */
  inadequadas: { n: number; pontos: number; trocas: Troca[] };
}

const contar = (itens: ItemFeito[]): Contagem => ({
  n: itens.length,
  inteiros: itens.filter((i) => i.estado === "inteiro").length,
  partes: itens.filter((i) => i.estado === "parte").length,
  nadas: itens.filter((i) => i.estado === "nada").length,
});
const soma = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
const fracao = (itens: ItemFeito[]) => {
  const v = soma(itens.map((i) => i.v));
  return v ? soma(itens.map((i) => i.o)) / v : 0;
};
const recentes = (itens: ItemFeito[]) => itens.filter((i) => i.estado !== "inteiro").sort((a, b) => b.quando - a.quando);

/** "Identificamos "Apelação", mas a peça cabível é "RESE"": a troca, lida do aviso da correção. */
function trocaDoAviso(mensagem: string): [string, string] | null {
  const m = /Identificamos "([^"]+)", mas a peça cabível é "([^"]+)"/.exec(mensagem);
  return m ? [m[1]!, m[2]!] : null;
}

/** O índice das perguntas de tese ("subsidiarias:regime,atenuantes"), desmontado. */
function lerIndice(s: string | undefined): { tema: TemaPeca | null; assuntos: string[] } | null {
  if (s === undefined) return null;
  const [tema, assuntos] = s.split(":") as [string, string | undefined];
  return { tema: (tema || null) as TemaPeca | null, assuntos: assuntos ? assuntos.split(",") : [] };
}

export function diagnosticar(tentativas: TentativaMinima[], eventos: Evento[], dados: DadosDiagnostico, totalExames: number): Diagnostico {
  const provas = tentativas.length;
  const ordem = [...tentativas].sort((a, b) => a.criadaEm - b.criadaEm);
  const itens = ordem.flatMap((t) => itensDaTentativa(t, new Set(dados.artigos[t.exameId]?.split(" "))));
  const feitos = itens.filter((i) => !i.branco);
  const porProva = (x: number) => (provas ? x / provas : 0);
  const perdaDe = (xs: ItemFeito[]) => porProva(soma(xs.map((i) => i.v - i.o)));

  // o treino e os jogos: as respostas de tese, pelo acerto dela (`x`) ou, sem ela, do artigo que a questão pediu
  const treinoTema = new Map<TemaPeca, Placar>();
  const treinoAssunto = new Map<string, Placar>();
  const mais = <K,>(m: Map<K, Placar>, k: K, certo: boolean) => {
    const p = m.get(k) ?? [0, 0];
    m.set(k, certo ? [p[0] + 1, p[1]] : [p[0], p[1] + 1]);
  };
  for (const e of eventos) {
    if (e.o !== "discursiva" || !e.q) continue;
    const q = lerIndice(dados.perguntas[e.q]);
    if (!q) continue;
    const certo = (e.x ?? e.r) === 1;
    if (q.tema) mais(treinoTema, q.tema, certo);
    for (const a of q.assuntos) mais(treinoAssunto, a, certo);
  }

  const metade = Math.floor(ordem.length / 2);
  const antes = new Set(ordem.slice(0, metade).map((t) => t.id));
  const temas = TEMAS_PECA.map(({ id }): TemaDiag => {
    const xs = feitos.filter((i) => i.tema === id);
    const velhos = xs.filter((i) => antes.has(i.tentativa));
    const novos = xs.filter((i) => !antes.has(i.tentativa));
    return {
      id,
      ...contar(xs),
      perdido: perdaDe(xs),
      pontos: fracao(xs),
      tendencia: ordem.length >= 4 && velhos.length >= 2 && novos.length >= 2 ? fracao(novos) - fracao(velhos) : null,
      treino: treinoTema.get(id) ?? [0, 0],
      perdidos: recentes(xs),
    };
  }).filter((t) => t.n > 0 || t.treino[0] + t.treino[1] > 0);

  const causas = (["ausente", "incompleto", "artigo", "branco"] as Causa[]).map((id) => {
    const xs = itens.filter((i) => i.perdas[id]);
    return { id, perdido: porProva(soma(xs.map((i) => i.perdas[id]!))), itens: xs.length };
  });

  const idsPartes = [...new Set(ordem.flatMap((t) => t.resultado.partes.map((p) => p.parte as string)))].sort((a, b) =>
    a === "peca" ? -1 : b === "peca" ? 1 : a.localeCompare(b),
  );
  const partes = idsPartes.map((id): ParteDiag => {
    const xs = ordem.flatMap((t) => t.resultado.partes.filter((p) => p.parte === id));
    const o = soma(xs.map((p) => p.obtido));
    const v = soma(xs.map((p) => p.valor));
    return {
      id,
      nome: id === "peca" ? "Peça" : `Questão ${id.slice(1)}`,
      o,
      v,
      brancos: xs.filter((p) => p.aviso?.tipo === "vazia").length,
      perdido: porProva(v - o),
    };
  });

  const assuntos = dados.assuntos.map((info): AssuntoDiag => {
    const xs = feitos.filter((i) => i.assuntos.includes(info.id));
    const treino = treinoAssunto.get(info.id) ?? ([0, 0] as Placar);
    const n = xs.length + treino[0] + treino[1];
    const certos = soma(xs.map((i) => (i.v ? i.o / i.v : 0))) + treino[0];
    const taxa = n ? certos / n : null;
    return {
      ...info,
      n,
      taxa,
      simulados: contar(xs),
      treino,
      nivel: taxa === null ? "novo" : taxa >= 0.75 ? "forte" : taxa >= 0.45 ? "medio" : "fraco",
      // a taxa puxada para a metade enquanto há pouca resposta: um erro só não passa na frente do que se erra sempre
      prioridade: (info.caiu / Math.max(1, totalExames)) * (1 - (certos + 1) / (n + 2)),
      perdidos: recentes(xs),
    };
  });

  const erradas = ordem.map((t) => t.resultado.partes.find((p) => p.parte === "peca")).filter((p) => p?.aviso?.tipo === "inadequada");
  const trocas = new Map<string, Troca>();
  for (const p of erradas) {
    const x = trocaDoAviso(p!.aviso!.mensagem);
    if (!x) continue;
    const k = x.join(">");
    trocas.set(k, { de: x[0], para: x[1], n: (trocas.get(k)?.n ?? 0) + 1 });
  }

  return {
    provas,
    media: provas ? soma(ordem.map((t) => t.resultado.total)) / provas : null,
    temas,
    causas,
    partes,
    assuntos,
    inadequadas: { n: erradas.length, pontos: erradas.length ? soma(erradas.map((p) => p!.obtido)) / erradas.length : 0, trocas: [...trocas.values()].sort((a, b) => b.n - a.n) },
  };
}

/** Um pedaço da frase do diagnóstico; `tom` marca o número que vai em destaque. */
export interface Trecho {
  texto: string;
  tom?: "ok" | "bad";
}
export interface Frase {
  trechos: Trecho[];
  /** as contas por trás da frase */
  base: string;
  /** a parte mais forte e a que mais tira pontos (para os cartões não repetirem) */
  forte?: TemaPeca;
  fraca?: TemaPeca;
}

const porcento = (x: number) => `${Math.round(x * 100)}%`;
const taxaTreino = (p: Placar) => p[0] / (p[0] + p[1]);
const minusculo = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * "Você acerta 90% dos endereçamentos, mas esquece 60% das teses subsidiárias": a parte que mais sai inteira contra a que
 * mais tira pontos. Sem simulados bastantes, as respostas do treino; sem elas, null (ainda é cedo para dizer).
 */
export function fraseDoDiagnostico(d: Diagnostico): Frase | null {
  const comItens = (n: number) => d.temas.filter((t) => t.n >= n);
  // com um simulado só, dois itens de uma parte já servem, com o aviso de que ainda é pouco
  const pouco = comItens(MINIMO).length < 2;
  const temas = pouco ? comItens(2) : comItens(MINIMO);
  if (temas.length >= 2) {
    const ressalva = pouco ? " Ainda é pouca coisa: com mais simulados, a conta fica mais segura." : "";
    const fraca = [...temas].filter((t) => t.perdido > 0.005).sort((a, b) => b.perdido - a.perdido)[0];
    const forte = [...temas].filter((t) => t.id !== fraca?.id).sort((a, b) => b.inteiros / b.n - a.inteiros / a.n || b.n - a.n)[0]!;
    const taxaForte = forte.inteiros / forte.n;
    const simulados = `Em ${d.provas} ${d.provas === 1 ? "simulado" : "simulados"}`;
    const inteiros = `${forte.inteiros} de ${forte.n} itens de ${minusculo(infoTema(forte.id).nome)} vieram inteiros`;
    if (!fraca) return { trechos: [{ texto: "Você acerta " }, { texto: porcento(1), tom: "ok" }, { texto: " de cada parte da peça. É manter o ritmo." }], base: `${simulados}: ${inteiros}.${ressalva}`, forte: forte.id };
    const esquece = fraca.nadas / fraca.n;
    const contas = [
      fraca.nadas && `${fraca.nadas} de ${fraca.n} não ${fraca.nadas === 1 ? "rendeu" : "renderam"} nada`,
      fraca.partes && `${fraca.partes}${fraca.nadas ? "" : ` de ${fraca.n}`} ${fraca.partes === 1 ? "rendeu" : "renderam"} só parte`,
    ].filter(Boolean);
    const base = `${simulados}: ${inteiros}; ${infoTema(fraca.id).de.replace(/^d/, "n")}, ${contas.join(" e ")}.${ressalva}`;
    const de = infoTema(fraca.id).de;
    const fim: Trecho[] =
      esquece >= 0.25
        ? [{ texto: "esquece " }, { texto: porcento(esquece), tom: "bad" }, { texto: ` ${de}.` }]
        : [{ texto: "deixa pela metade " }, { texto: porcento(fraca.partes / fraca.n), tom: "bad" }, { texto: ` ${de}.` }];
    // com a parte mais forte ainda fraca, não há elogio a fazer
    const comeco: Trecho[] =
      taxaForte >= 0.5 ? [{ texto: "Você acerta " }, { texto: porcento(taxaForte), tom: "ok" }, { texto: ` ${infoTema(forte.id).de}, mas ` }] : [{ texto: "Você " }];
    return { trechos: [...comeco, ...fim], base, forte: taxaForte >= 0.5 ? forte.id : undefined, fraca: fraca.id };
  }
  const treinados = d.temas.filter((t) => t.treino[0] + t.treino[1] >= 5).sort((a, b) => taxaTreino(b.treino) - taxaTreino(a.treino));
  if (treinados.length < 2) return null;
  const forte = treinados[0]!;
  const fraca = treinados.at(-1)!;
  const conta = (t: TemaDiag) => `${t.treino[0]} de ${t.treino[0] + t.treino[1]} em ${minusculo(infoTema(t.id).nome)}`;
  return {
    trechos: [
      { texto: "No treino, você acerta " },
      { texto: porcento(taxaTreino(forte.treino)), tom: "ok" },
      { texto: ` ${infoTema(forte.id).de}, mas erra ` },
      { texto: porcento(1 - taxaTreino(fraca.treino)), tom: "bad" },
      { texto: ` ${infoTema(fraca.id).de}.` },
    ],
    base: `Respostas certas: ${conta(forte)}; ${conta(fraca)}.`,
    forte: forte.id,
    fraca: fraca.id,
  };
}

export interface Prioridade {
  id: string;
  titulo: string;
  texto: string;
  /** pontos por prova em jogo; null quando não dá para dizer (só o treino mostrou, ou a peça errada, que zeraria) */
  perdido: number | null;
  acao: { texto: string; href: string };
}

/** As partes da peça que têm perguntas de "Por dentro da peça" bastantes para um treino só delas. */
export const TEMAS_COM_TREINO: TemaPeca[] = ["preliminares", "principal", "subsidiarias", "pedidos"];
const ACAO_DO_TEMA: Partial<Record<TemaPeca, Prioridade["acao"]>> = {
  cabimento: { texto: "Treinar peça e fundamento", href: "/treino/?tipo=peca" },
  prazo: { texto: "Ler como se conta o prazo (art. 798 do CPP)", href: "/leis/cpp/#art798" },
};
export const acaoDoTema = (id: TemaPeca): Prioridade["acao"] =>
  TEMAS_COM_TREINO.includes(id)
    ? { texto: `Treinar só ${infoTema(id).de.slice(1)}`, href: `/treino/?parte=${id}` }
    : (ACAO_DO_TEMA[id] ?? { texto: "Fazer outro simulado", href: "/simulados/" });

const vezes = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** O que estudar primeiro, do que mais tira pontos para o que menos tira. As contas de cartões diferentes podem se sobrepor. */
export function prioridades(d: Diagnostico, totalExames: number): Prioridade[] {
  const lista: Prioridade[] = [];
  const causa = (id: Causa) => d.causas.find((c) => c.id === id)!;
  for (const t of d.temas) {
    const info = infoTema(t.id);
    const respostas = t.treino[0] + t.treino[1];
    // sem simulado que mostre a parte, o que se erra no treino dela já é um aviso
    if (t.n < MINIMO && respostas >= 5 && taxaTreino(t.treino) < 0.6)
      lista.push({
        id: `tema:${t.id}`,
        titulo: info.nome,
        texto: `No treino, ${t.treino[0]} de ${respostas} certas. ${info.dica}`,
        perdido: null,
        acao: acaoDoTema(t.id),
      });
    if (t.n < MINIMO || t.perdido < 0.05) continue;
    lista.push({
      id: `tema:${t.id}`,
      titulo: info.nome,
      texto: `${t.nadas ? `${t.nadas} de ${vezes(t.n, "item", "itens")} sem nenhum ponto. ` : `${t.partes} de ${vezes(t.n, "item", "itens")} pela metade. `}${info.dica}`,
      perdido: t.perdido,
      acao: acaoDoTema(t.id),
    });
  }
  const artigo = causa("artigo");
  if (artigo.itens >= MINIMO && artigo.perdido >= 0.1)
    lista.push({
      id: "artigo",
      titulo: "O artigo que faltou",
      texto: `Em ${vezes(artigo.itens, "item", "itens")}, o ponto que faltou era o do artigo. Feche cada tese com o dispositivo, com parágrafo e inciso.`,
      perdido: artigo.perdido,
      acao: { texto: "Treinar as teses com o artigo", href: "/treino/?tipo=peca-detalhe" },
    });
  const brancos = d.partes.filter((p) => p.brancos > 0).sort((a, b) => b.brancos - a.brancos);
  const branco = causa("branco");
  if (brancos.length && branco.perdido >= 0.1) {
    const nomes = brancos.map((p) => (d.provas > 1 ? `${p.nome} (${vezes(p.brancos, "vez", "vezes")})` : p.nome));
    const quais = nomes.length > 1 ? `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}` : nomes[0]!;
    lista.push({
      id: "branco",
      titulo: "Resposta em branco",
      texto: `Em ${vezes(d.provas, "simulado", "simulados")}, ficaram sem resposta: ${quais}. Separe um tempo para cada questão e escreva o que souber: a resposta incompleta também pontua.`,
      perdido: branco.perdido,
      acao: { texto: "Treinar questões discursivas", href: "/treino/?tipo=discursiva" },
    });
  }
  const assunto = d.assuntos
    .filter((a) => a.n >= MINIMO && a.nivel === "fraco" && a.caiu > 0)
    .sort((a, b) => b.prioridade - a.prioridade)[0];
  if (assunto) {
    const xs = assunto.perdidos;
    lista.push({
      id: `assunto:${assunto.id}`,
      titulo: assunto.nome,
      texto: `Você acerta ${porcento(assunto.taxa!)} do que cai sobre o assunto, que apareceu em ${assunto.caiu} dos ${totalExames} exames da FGV.`,
      perdido: xs.length && d.provas ? soma(xs.map((i) => i.v - i.o)) / d.provas : null,
      acao: { texto: "Treinar só este assunto", href: `/treino/?assunto=${assunto.id}` },
    });
  }
  lista.sort((a, b) => (b.perdido ?? 0) - (a.perdido ?? 0));
  if (d.inadequadas.n) {
    const t = d.inadequadas.trocas[0];
    lista.unshift({
      id: "inadequada",
      titulo: "A escolha da peça",
      texto: `${vezes(d.inadequadas.n, "simulado", "simulados")} de ${d.provas} com a peça errada${t ? ` (${t.de} no lugar de ${t.para})` : ""}. Na prova, isso zera a peça: os ${d.inadequadas.pontos.toFixed(2).replace(".", ",")} pontos que ela rendeu${d.inadequadas.n > 1 ? ", em média," : ""} não contariam.`,
      perdido: null,
      acao: { texto: "Treinar peça e fundamento", href: "/treino/?tipo=peca" },
    });
  }
  return lista;
}
