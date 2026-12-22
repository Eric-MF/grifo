// As alternativas erradas dos três degraus do Fácil (src/quiz/facil.ts), montadas no build (scripts/build-content.ts) com
// o texto das leis do site. Nenhuma pode ser também uma resposta certa: sai o que a tabela aceita, o que o gabarito
// daquele item cita, o que sustenta a mesma tese em outro exame e, nos degraus 1 e 2, o artigo do mesmo assunto.
import { citacaoAtende, extrairCitacoes, parseDispositivo, toRoman, type Citacao, type Lexico } from "../lib/correcao/citacoes.ts";
import { normalize } from "../lib/correcao/normalize.ts";

export interface TeseParaErradas {
  id: string;
  /** o exame e a parte da prova ("20:q2"): as teses irmãs saem primeiro */
  parte: string;
  tese: string;
  aceitos: string[][];
  artigos: string[];
  assuntos: string[];
  gabarito: string;
}
export interface Erradas {
  codigos: string[];
  artigos: string[];
  dispositivos: string[];
}
/** O texto de uma lei: as âncoras em vigor, na ordem ("art593", "art593.i3", "art593.i3.ab"). */
export type AncorasDaLei = readonly string[];
export interface Acervo {
  lex: Lexico;
  /** o apelido de cada lei que a leitura de citações entende ("cpp") */
  apelido: (diploma: string) => string;
  leis: Map<string, AncorasDaLei>;
  /** os números das súmulas em vigor ("stf", "stj", "vinculantes") e quais tratam de matéria penal */
  sumulas: Map<string, { n: number; penal: boolean }[]>;
  /** o texto tem o ponto central da tese */
  temTese: (aceitos: string[][], texto: string) => boolean;
}

/** Quantas erradas guardar em cada degrau (a tela sorteia três). */
const GUARDAR = 6;
/** A ordem dos códigos no degrau 1: os que mais caem primeiro. */
const PRIMEIROS = ["cp", "cpp", "cf", "stj", "stf", "lep", "lei-9099", "lei-11343", "lei-12850", "vinculantes", "lei-11340", "lei-8072"];

type Artigo = Extract<Citacao, { tipo: "art" }>;
const chaveSumula = (c: Extract<Citacao, { tipo: "sumula" }>) => (c.vinculante ? "vinculantes" : (c.tribunal ?? "stj"));
/** A lei, ou o tribunal da súmula: o que muda no degrau 1. */
export const codigoDe = (c: Citacao) => (c.tipo === "sumula" ? chaveSumula(c) : (c.diploma ?? ""));
const numeroDe = (c: Citacao) => (c.tipo === "sumula" ? Number(c.n) : parseInt(c.art, 10) || 0);
/** O artigo inteiro, sem a divisão ("cpp:386"), ou a súmula ("stj:241"). */
export const artigoDe = (c: Citacao) => `${codigoDe(c)}:${c.tipo === "sumula" ? c.n : c.art}`;
const temDivisao = (c: Citacao): c is Artigo => c.tipo === "art" && (c.caput || c.pars.length + c.incs.length + c.als.length > 0);

const sumulaEscrita = (tribunal: string, n: number) => (tribunal === "vinculantes" ? `Súmula Vinculante ${n}` : `Súmula ${n} ${tribunal.toUpperCase()}`);

/** "art593.i3.ab" → "art. 593, III, alínea b, cpp". Null quando a âncora tem algo que a citação não escreve. */
export function dispositivoEscrito(ancora: string, apelido: string): string | null {
  const [art, ...resto] = ancora.split(".");
  const partes = [`art. ${art!.replace(/^art/, "").toUpperCase()}`];
  for (const r of resto) {
    if (r === "pu") partes.push("parágrafo único");
    else if (/^p\d+(-[a-z])?$/.test(r)) partes.push(`§ ${r.slice(1).toUpperCase()}`);
    else if (/^i\d+$/.test(r)) partes.push(toRoman(Number(r.slice(1))));
    // com a palavra: "a" solto é lido como preposição
    else if (/^a[a-h]$/.test(r)) partes.push(`alínea ${r.slice(1)}`);
    else return null;
  }
  return [...partes, apelido].join(", ");
}

/** A âncora do dispositivo citado (o primeiro parágrafo, inciso e alínea). */
function ancoraDe(c: Artigo): string {
  const par = c.pars[0] ? (c.pars[0] === "unico" ? ".pu" : `.p${c.pars[0]}`) : "";
  return `art${c.art.toLowerCase()}${par}${c.incs[0] ? `.i${c.incs[0]}` : ""}${c.als[0] ? `.a${c.als[0]}` : ""}`;
}

/** Os começos das palavras do texto: um filtro barato antes da leitura completa da tese, que é lenta. */
const comecos = (texto: string) => new Set(normalize(texto).split(/[^a-z]+/).filter((p) => p.length >= 4).map((p) => p.slice(0, 4)));

/** Uma ordem que varia de uma questão para outra, mas é sempre a mesma no build. */
function semente(texto: string): number {
  let h = 2166136261;
  for (const ch of texto) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function montarErradas(teses: readonly TeseParaErradas[], acervo: Acervo): Map<string, Erradas> {
  const lidas = new Map<string, Citacao | null>();
  const ler = (spec: string) => {
    if (!lidas.has(spec)) lidas.set(spec, parseDispositivo(spec, acervo.lex));
    return lidas.get(spec)!;
  };
  // quem cita cada artigo: para o assunto dele e para saber se ele sustenta a mesma tese em outra prova
  const citadoPor = new Map<string, TeseParaErradas[]>();
  const escrito = new Map<string, string>();
  for (const t of teses)
    for (const a of t.artigos) {
      const c = ler(a);
      if (!c) continue;
      const k = artigoDe(c);
      citadoPor.set(k, [...(citadoPor.get(k) ?? []), t]);
      if (!escrito.has(k)) escrito.set(k, a);
    }

  const daTese = new Map([...new Set(teses.map((t) => t.tese))].map((x) => [x, comecos(x)]));

  const saida = new Map<string, Erradas>();
  for (const t of teses) {
    const certo = ler(t.artigos[0]!);
    if (!certo) continue;
    const aceitas = t.artigos.map(ler).filter((c): c is Citacao => !!c);
    const noGabarito = extrairCitacoes(normalize(t.gabarito), acervo.lex);
    const doGabarito = new Set(noGabarito.map(artigoDe));
    const assuntos = new Set(t.assuntos);
    const codigo = codigoDe(certo);
    const artigoCerto = artigoDe(certo);

    // a tese `x`, de outra prova, também passaria nesta questão? Cada grupo de termos precisa de uma palavra em comum
    const grupos = t.aceitos.map((g) => comecos(g.join(" ")));
    const vistas = new Map<string, boolean>();
    const igual = (x: TeseParaErradas) => {
      if (!vistas.has(x.tese)) {
        const palavras = daTese.get(x.tese)!;
        vistas.set(x.tese, grupos.some((g) => !g.size || [...g].some((p) => palavras.has(p))) && acervo.temTese(t.aceitos, x.tese));
      }
      return vistas.get(x.tese)!;
    };
    const mesmaTese = (c: Citacao) => (citadoPor.get(artigoDe(c)) ?? []).filter((x) => x !== t && x.artigos.some((a) => ler(a) && citacaoAtende(c, ler(a)!) && citacaoAtende(ler(a)!, c)));
    /** Serve de errada: não atende nem contém o que a tabela aceita, nem sustenta esta tese em outra prova. */
    const errada = (c: Citacao) =>
      !aceitas.some((a) => citacaoAtende(a, c) || citacaoAtende(c, a)) &&
      !noGabarito.some((g) => citacaoAtende(c, g) && citacaoAtende(g, c)) &&
      !mesmaTese(c).some(igual);
    /** Nos degraus 1 e 2, a errada também não pode tratar do mesmo assunto nem estar no gabarito, com qualquer divisão. */
    const deOutroAssunto = (c: Citacao) => {
      const k = artigoDe(c);
      if (k === artigoCerto || doGabarito.has(k) || !errada(c)) return false;
      const quem = citadoPor.get(k) ?? [];
      return !quem.some((x) => x.assuntos.some((a) => assuntos.has(a))) && !quem.some(igual);
    };
    /**
     * No degrau 3, as divisões do artigo da resposta são vizinhas de propósito. Sai a que o gabarito cita, a que a tabela
     * aceita (o artigo inteiro, aceito por tolerância, não conta) e a que sustenta em outra prova uma tese que diz o mesmo.
     */
    const exatas = aceitas.filter((a) => a === aceitas[0] || !citacaoAtende(a, certo));
    const minhas = [...daTese.get(t.tese)!];
    const outraDivisao = (c: Citacao) =>
      !exatas.some((a) => citacaoAtende(a, c) || citacaoAtende(c, a)) &&
      !noGabarito.some((g) => citacaoAtende(c, g) && citacaoAtende(g, c)) &&
      !mesmaTese(c).some((x) => minhas.every((p) => daTese.get(x.tese)!.has(p)));
    const juntar = (lista: string[], specs: Iterable<string | null>, serve: (c: Citacao) => boolean, chave?: (c: Citacao) => string) => {
      for (const s of specs) {
        if (lista.length >= GUARDAR) return lista;
        const c = s && ler(s);
        if (!c || !serve(c)) continue;
        if (lista.some((x) => (chave ? chave(ler(x)!) === chave(c) : citacaoAtende(ler(x)!, c) || citacaoAtende(c, ler(x)!)))) continue;
        lista.push(s);
      }
      return lista;
    };

    // os números mais próximos, na ordem da lei
    const vizinhos = (): string[] => {
      if (certo.tipo === "sumula") {
        const todas = acervo.sumulas.get(codigo) ?? [];
        return [...todas].sort((a, b) => Math.abs(a.n - numeroDe(certo)) - Math.abs(b.n - numeroDe(certo)) || a.n - b.n).slice(0, 14).map((s) => sumulaEscrita(codigo, s.n));
      }
      const arts = (acervo.leis.get(codigo) ?? []).filter((a) => !a.includes("."));
      const i = arts.indexOf(`art${certo.art.toLowerCase()}`);
      if (i < 0) return [];
      return arts
        .map((a, k) => ({ a, d: Math.abs(k - i) }))
        .filter((x) => x.d > 0 && x.d <= 14)
        .sort((x, y) => x.d - y.d)
        .map((x) => dispositivoEscrito(x.a, acervo.apelido(codigo))!);
    };

    // 3: o mesmo artigo. Primeiro as irmãs (mesmo nível, mesmo pai), das mais perto; depois as outras divisões dele
    const dispositivos: string[] = [];
    if (temDivisao(certo)) {
      const raiz = `art${certo.art.toLowerCase()}`;
      const minha = ancoraDe(certo);
      const pai = minha.slice(0, minha.lastIndexOf("."));
      const divisoes = (acervo.leis.get(codigo) ?? []).filter((a) => a.startsWith(`${raiz}.`));
      const meu = divisoes.indexOf(minha);
      const nivel = (a: string) => a.split(".").length;
      const forma = (a: string) => a.split(".").at(-1)![0];
      const ordem = divisoes
        .map((a, k) => ({ a, k, irma: a.slice(0, a.lastIndexOf(".")) === pai && forma(a) === forma(minha), mesma: nivel(a) === nivel(minha) && forma(a) === forma(minha) }))
        .sort((x, y) => Number(y.irma) - Number(x.irma) || Number(y.mesma) - Number(x.mesma) || Math.abs(x.k - meu) - Math.abs(y.k - meu));
      const escritas = ordem.map((x) => dispositivoEscrito(x.a, acervo.apelido(codigo)));
      juntar(dispositivos, escritas, outraDivisao);
      // faltando, valem também as alíneas de um inciso que já entrou ("art. 65, III" e "art. 65, III, alínea b")
      if (dispositivos.length < 3) juntar(dispositivos, escritas, outraDivisao, (c) => (c.tipo === "art" ? ancoraDe(c) : artigoDe(c)));
    }
    // sem divisão, os números mais próximos; com uma ou duas, elas entram sempre e os vizinhos só completam as três
    if (!dispositivos.length) juntar(dispositivos, vizinhos(), errada);
    else if (dispositivos.length < 3) for (const v of vizinhos()) if (dispositivos.length < 3) juntar(dispositivos, [v], errada);

    // 2: o mesmo código. As teses da mesma questão, depois o que mais cai no código, dos números mais perto
    const artigos: string[] = [];
    const irmas = teses.filter((x) => x !== t && x.parte === t.parte).map((x) => x.artigos[0]!);
    const doCodigo = [...escrito.entries()].filter(([k]) => k.startsWith(`${codigo}:`)).map(([, s]) => s);
    const distancia = (s: string) => Math.abs(numeroDe(ler(s)!) - numeroDe(certo));
    const noCodigo = (c: Citacao) => codigoDe(c) === codigo && deOutroAssunto(c);
    juntar(artigos, irmas, noCodigo, artigoDe);
    juntar(artigos, doCodigo.sort((a, b) => distancia(a) - distancia(b) || a.localeCompare(b)), noCodigo, artigoDe);
    if (artigos.length < 3 && certo.tipo === "sumula")
      juntar(artigos, (acervo.sumulas.get(codigo) ?? []).filter((s) => s.penal).sort((a, b) => Math.abs(a.n - numeroDe(certo)) - Math.abs(b.n - numeroDe(certo))).map((s) => sumulaEscrita(codigo, s.n)), noCodigo, artigoDe);
    if (artigos.length < 3) juntar(artigos, vizinhos().reverse(), noCodigo, artigoDe);

    // 1: um artigo de cada um dos outros códigos (o de outra tese da mesma questão, ou um que varia com a questão)
    const codigos: string[] = [];
    const emOutro = (c: Citacao) => codigoDe(c) !== codigo && deOutroAssunto(c);
    const giro = semente(t.id);
    const porCodigo = new Map<string, string[]>();
    for (const [k, s] of escrito) porCodigo.set(k.slice(0, k.indexOf(":")), [...(porCodigo.get(k.slice(0, k.indexOf(":"))) ?? []), s]);
    juntar(codigos, irmas, emOutro, codigoDe);
    const ordemCodigos = [...PRIMEIROS, ...[...porCodigo.keys()].filter((k) => !PRIMEIROS.includes(k)).sort()];
    for (const k of ordemCodigos) {
      const xs = porCodigo.get(k) ?? [];
      const inicio = xs.length ? giro % xs.length : 0;
      juntar(codigos, [...xs.slice(inicio), ...xs.slice(0, inicio)], emOutro, codigoDe);
    }

    // a lei que o site ainda não tem: os degraus 2 e 3 ficam com o que houver do degrau anterior
    if (artigos.length < 3) juntar(artigos, codigos, errada);
    if (dispositivos.length < 3) juntar(dispositivos, artigos, errada);
    saida.set(t.id, { codigos, artigos, dispositivos });
  }
  return saida;
}
