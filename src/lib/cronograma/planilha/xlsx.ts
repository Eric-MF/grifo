// Um escritor de .xlsx (Office Open XML) do tamanho do que a planilha do cronograma usa: estilos, fórmulas com o valor já
// calculado, tabelas, listas, formatação condicional, minigráficos, gráficos, segmentação de dados e links. Não depende do
// navegador: devolve os arquivos do pacote, e quem chama fecha o zip.
import type { EntradaZip } from "@/lib/zip";

export interface Estilo {
  cor?: string;
  fundo?: string;
  negrito?: boolean;
  italico?: boolean;
  sublinhado?: boolean;
  tam?: number;
  fonte?: string;
  alinhar?: "left" | "center" | "right";
  vertical?: "top" | "center" | "bottom";
  quebrar?: boolean;
  recuo?: number;
  /** a cor das quatro linhas, ou só da de baixo */
  caixa?: string;
  baixo?: string;
  num?: string;
}
export interface Celula {
  v?: string | number | null;
  /** a fórmula, sem o "="; `v` é o valor dela na hora em que o arquivo é feito */
  f?: string;
  s?: Estilo;
  /** link para fora: vira =HIPERLINK(), que guarda a cor da célula em todos os programas (o LibreOffice pinta os links
   * nativos de azul-escuro, ilegível no fundo da planilha) */
  link?: string;
  /** link para dentro da planilha: "'Aba'!A1" */
  ir?: string;
}
interface Regra {
  sqref: string;
  /** a fórmula da condição, sem o "=" */
  f: string;
  cor?: string;
  fundo?: string;
  negrito?: boolean;
}
interface Barra {
  sqref: string;
  cor: string;
  max: number | string;
}
export interface Coluna {
  nome: string;
  /** a fórmula da coluna com {Nome} no lugar da célula da mesma linha e {^Nome} no lugar da primeira da coluna */
  calc?: string;
}
interface Tabela {
  id: number;
  nome: string;
  ref: string;
  colunas: Coluna[];
}
interface Validacao {
  sqref: string;
  tipo: "list" | "decimal" | "date" | "whole";
  f1: string;
  f2?: string;
  titulo?: string;
  texto?: string;
  livre?: boolean;
}
interface Mini {
  em: string;
  dados: string;
  tipo: "line" | "column";
  cor: string;
  max?: number;
}
export interface Serie {
  nome: string;
  /** onde o nome está (referência) */
  nomeRef?: string;
  categorias: string;
  valores: string;
  cor: string;
  /** a cor de cada ponto, na ordem */
  cores?: string[];
  cache: { categorias: string[]; valores: number[] };
}
export interface Grafico {
  titulo: string;
  sentido: "bar" | "col";
  series: Serie[];
  rotulos?: boolean;
  formato?: string;
}
/** Um lugar na folha: a coluna e a linha (a partir de 0) e o deslocamento, em pixels. */
interface Ponto {
  c: number;
  l: number;
  dx?: number;
  dy?: number;
}
type Desenho =
  | { tipo: "grafico"; de: Ponto; ate: Ponto; grafico: Grafico }
  | { tipo: "imagem"; de: Ponto; largura: number; altura: number; png: Uint8Array; nome: string }
  | { tipo: "segmentacao"; de: Ponto; ate: Ponto; tabela: Tabela; coluna: string; rotulo: string; colunas: number };

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const PX = 9525;
const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const X14 = "http://schemas.microsoft.com/office/spreadsheetml/2009/9/main";
const X15 = "http://schemas.microsoft.com/office/spreadsheetml/2010/11/main";
const XM = "http://schemas.microsoft.com/office/excel/2006/main";
const MC = "http://schemas.openxmlformats.org/markup-compatibility/2006";
const DRAW = "http://schemas.openxmlformats.org/drawingml/2006/main";

export const esc = (s: string) =>
  s
    // os caracteres de controle não existem em XML
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const cor = (hex: string) => `FF${hex}`;

export const letra = (c: number): string => (c < 26 ? String.fromCharCode(65 + c) : letra(Math.floor(c / 26) - 1) + letra(c % 26));
const partes = (ref: string) => {
  const m = /^([A-Z]+)(\d+)$/.exec(ref)!;
  return { c: [...m[1]!].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1, l: Number(m[2]) };
};

/** O link para fora como fórmula. Um texto dentro de fórmula tem no máximo 255 caracteres: acima disso, fica o link nativo. */
function comoFormula(x: Celula): Celula {
  if (!x.link || x.f || typeof x.v !== "string" || x.link.length > 255 || x.v.length > 255) return x;
  return { v: x.v, s: x.s, f: `HYPERLINK("${x.link.replace(/"/g, "%22")}","${x.v.replace(/"/g, '""')}")` };
}

class Estilos {
  private fontes: string[] = [];
  private fundos: string[] = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  private bordas: string[] = ["<border><left/><right/><top/><bottom/><diagonal/></border>"];
  private numeros: string[] = [];
  private xfs: string[] = [];
  private dxfs: string[] = [];
  private vistos = new Map<string, number>();
  private readonly base: Estilo;

  constructor(base: Estilo) {
    this.base = base;
    // o xf 0 é o "Normal": a fonte dele também mede a largura das colunas
    this.de({ cor: base.cor, fonte: base.fonte, tam: base.tam }, true);
  }
  private ponha(lista: string[], x: string) {
    const i = lista.indexOf(x);
    return i >= 0 ? i : lista.push(x) - 1;
  }
  de(s: Estilo = {}, cru = false): number {
    const e = cru ? s : { ...this.base, ...s };
    const chave = JSON.stringify(e);
    const visto = this.vistos.get(chave);
    if (visto !== undefined) return visto;
    const fonte = this.ponha(
      this.fontes,
      `<font>${e.negrito ? "<b/>" : ""}${e.italico ? "<i/>" : ""}${e.sublinhado ? "<u/>" : ""}<sz val="${e.tam ?? 11}"/><color rgb="${cor(e.cor ?? "000000")}"/><name val="${e.fonte ?? "Calibri"}"/><family val="2"/></font>`,
    );
    const fundo = e.fundo ? this.ponha(this.fundos, `<fill><patternFill patternType="solid"><fgColor rgb="${cor(e.fundo)}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
    const lado = (n: string, c?: string) => (c ? `<${n} style="thin"><color rgb="${cor(c)}"/></${n}>` : `<${n}/>`);
    const borda = e.caixa || e.baixo ? this.ponha(this.bordas, `<border>${lado("left", e.caixa)}${lado("right", e.caixa)}${lado("top", e.caixa)}${lado("bottom", e.caixa ?? e.baixo)}<diagonal/></border>`) : 0;
    const num = e.num ? 164 + this.ponha(this.numeros, e.num) : 0;
    const alinhar = e.alinhar || e.vertical || e.quebrar || e.recuo;
    const xf = `<xf numFmtId="${num}" fontId="${fonte}" fillId="${fundo}" borderId="${borda}" xfId="0"${num ? ' applyNumberFormat="1"' : ""} applyFont="1"${fundo ? ' applyFill="1"' : ""}${borda ? ' applyBorder="1"' : ""}${
      alinhar
        ? ` applyAlignment="1"><alignment${e.alinhar || e.recuo ? ` horizontal="${e.alinhar ?? "left"}"` : ""} vertical="${e.vertical ?? "center"}"${e.quebrar ? ' wrapText="1"' : ""}${e.recuo ? ` indent="${e.recuo}"` : ""}/></xf>`
        : "/>"
    }`;
    const i = this.xfs.push(xf) - 1;
    this.vistos.set(chave, i);
    return i;
  }
  dxf(r: Pick<Regra, "cor" | "fundo" | "negrito">): number {
    return this.ponha(
      this.dxfs,
      `<dxf>${r.cor || r.negrito ? `<font>${r.negrito ? "<b/>" : ""}${r.cor ? `<color rgb="${cor(r.cor)}"/>` : ""}</font>` : ""}${r.fundo ? `<fill><patternFill patternType="solid"><fgColor rgb="${cor(r.fundo)}"/><bgColor rgb="${cor(r.fundo)}"/></patternFill></fill>` : ""}</dxf>`,
    );
  }
  xml(): string {
    const lista = (nome: string, xs: string[]) => `<${nome} count="${xs.length}">${xs.join("")}</${nome}>`;
    return (
      `${XML}<styleSheet xmlns="${MAIN}">` +
      (this.numeros.length ? lista("numFmts", this.numeros.map((n, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(n)}"/>`)) : "") +
      lista("fonts", this.fontes) +
      lista("fills", this.fundos) +
      lista("borders", this.bordas) +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      lista("cellXfs", this.xfs) +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      lista("dxfs", this.dxfs) +
      '<tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/></styleSheet>'
    );
  }
}

export class Aba {
  private celulas = new Map<number, Map<number, Celula>>();
  private colunas = new Map<number, { largura: number; oculta?: boolean }>();
  private alturas = new Map<number, number>();
  private mescladas: string[] = [];
  private regras: Regra[] = [];
  private barras: Barra[] = [];
  private validacoes: Validacao[] = [];
  private minis: Mini[] = [];
  readonly tabelas: Tabela[] = [];
  readonly desenhos: Desenho[] = [];
  /** a primeira linha que rola */
  congelar = 0;
  zoom = 100;

  constructor(
    readonly livro: Livro,
    readonly nome: string,
    readonly corAba: string,
  ) {}

  /** O nome entre aspas, para as fórmulas de outras abas. */
  get q() {
    return `'${this.nome.replace(/'/g, "''")}'`;
  }
  por(ref: string, x: Celula | string | number, s?: Estilo): this {
    const { c, l } = partes(ref);
    const cel = typeof x === "object" ? x : { v: x };
    if (!this.celulas.has(l)) this.celulas.set(l, new Map());
    this.celulas.get(l)!.set(c, s ? { ...cel, s: { ...cel.s, ...s } } : cel);
    return this;
  }
  /** O mesmo estilo em todas as células do intervalo (sem apagar o que já está nelas). */
  pintar(intervalo: string, s: Estilo): this {
    const [a, b] = intervalo.split(":").map(partes) as [{ c: number; l: number }, { c: number; l: number }];
    for (let l = a.l; l <= b.l; l++)
      for (let c = a.c; c <= b.c; c++) {
        const ref = `${letra(c)}${l}`;
        const atual = this.celulas.get(l)?.get(c) ?? {};
        this.por(ref, { ...atual, s: { ...s, ...atual.s } });
      }
    return this;
  }
  /** Junta as células; o conteúdo e o estilo são os da primeira. */
  juntar(intervalo: string, x: Celula | string | number, s: Estilo = {}): this {
    const primeira = intervalo.split(":")[0]!;
    this.por(primeira, x, s);
    this.pintar(intervalo, this.celulas.get(partes(primeira).l)!.get(partes(primeira).c)!.s ?? s);
    this.mescladas.push(intervalo);
    return this;
  }
  larguras(ls: number[], ocultas: number[] = []): this {
    ls.forEach((largura, i) => this.colunas.set(i, { largura, oculta: ocultas.includes(i) }));
    return this;
  }
  altura(l: number, pontos: number): this {
    this.alturas.set(l, pontos);
    return this;
  }
  regra(r: Regra): this {
    this.regras.push(r);
    return this;
  }
  barra(b: Barra): this {
    this.barras.push(b);
    return this;
  }
  validar(v: Validacao): this {
    this.validacoes.push(v);
    return this;
  }
  mini(m: Mini): this {
    this.minis.push(m);
    return this;
  }
  desenhar(d: Desenho): this {
    this.desenhos.push(d);
    return this;
  }
  /** Uma tabela do Excel com o cabeçalho na linha `l`: escreve o cabeçalho, as linhas e as fórmulas das colunas. */
  tabela(o: { nome: string; l: number; colunas: (Coluna & { cabecalho?: Estilo })[]; linhas: (Celula | string | number | null)[][]; cabecalho: Estilo; corpo: Estilo }): Tabela {
    const n = o.linhas.length;
    const fim = o.l + n;
    const t: Tabela = { id: this.livro.proximaTabela(), nome: o.nome, ref: `A${o.l}:${letra(o.colunas.length - 1)}${fim}`, colunas: o.colunas };
    const onde = new Map(o.colunas.map((c, i) => [c.nome, letra(i)]));
    o.colunas.forEach((c, i) => this.por(`${letra(i)}${o.l}`, c.nome, { ...o.cabecalho, ...c.cabecalho }));
    o.linhas.forEach((linha, k) => {
      const l = o.l + 1 + k;
      linha.forEach((x, i) => {
        const col = o.colunas[i]!;
        const cel: Celula = x === null ? {} : typeof x === "object" ? { ...x } : { v: x };
        if (col.calc) cel.f = col.calc.replace(/\{(\^?)([^}]+)\}/g, (_, primeira: string, nome: string) => (primeira ? `${onde.get(nome)}$${o.l + 1}` : `$${onde.get(nome)}${l}`));
        this.por(`${letra(i)}${l}`, { ...cel, s: { ...o.corpo, ...cel.s } });
      });
    });
    this.tabelas.push(t);
    return t;
  }

  xml(ids: { rel: (tipo: string, alvo: string, externo?: boolean) => string; desenho: string | null; tabelas: string[]; segmentacoes: string | null }, primeira: boolean): string {
    const { estilos, textos } = this.livro;
    const cols = [...this.colunas].sort((a, b) => a[0] - b[0]);
    const ultima = cols.length;
    const base = estilos.de();
    const linhas = [...new Set([...this.celulas.keys(), ...this.alturas.keys()])].sort((a, b) => a - b);
    const links: string[] = [];
    let maxC = 0;
    const corpo = linhas
      .map((l) => {
        const h = this.alturas.get(l);
        const cs = [...(this.celulas.get(l) ?? [])].sort((a, b) => a[0] - b[0]);
        const xml = cs.map(([c, original]) => {
          const x = comoFormula(original);
          maxC = Math.max(maxC, c);
          const ref = `${letra(c)}${l}`;
          if (x.link || x.ir) {
            if (x.ir) links.push(`<hyperlink ref="${ref}" location="${esc(x.ir)}"/>`);
            else {
              // como o próprio Excel grava: o endereço no relacionamento, e o que vem depois do # em location
              const [url, ancora] = x.link!.split("#", 2) as [string, string?];
              links.push(`<hyperlink ref="${ref}" r:id="${ids.rel("hyperlink", url, true)}"${ancora ? ` location="${esc(ancora)}"` : ""}/>`);
            }
          }
          const s = estilos.de(x.s);
          const f = x.f ? `<f>${esc(x.f)}</f>` : "";
          if (x.v === undefined || x.v === null || (x.v === "" && !x.f)) return `<c r="${ref}" s="${s}">${f}</c>`.replace("></c>", "/>");
          if (typeof x.v === "number") return `<c r="${ref}" s="${s}">${f}<v>${x.v}</v></c>`;
          return x.f ? `<c r="${ref}" s="${s}" t="str">${f}<v>${esc(x.v)}</v></c>` : `<c r="${ref}" s="${s}" t="s"><v>${textos.de(x.v)}</v></c>`;
        });
        return `<row r="${l}"${h ? ` ht="${h}" customHeight="1"` : ""}>${xml.join("")}</row>`;
      })
      .join("");

    const regras = this.regras.map((r, i) => `<conditionalFormatting sqref="${r.sqref}"><cfRule type="expression" dxfId="${estilos.dxf(r)}" priority="${i + 1}"><formula>${esc(r.f)}</formula></cfRule></conditionalFormatting>`);
    const guid = (i: number) => `{6F1D0A2E-5B7C-4E19-9C3A-${(this.livro.abas.indexOf(this) * 1000 + i + 1).toString(16).toUpperCase().padStart(12, "0")}}`;
    const cfvo = (v: number | string) => ({ tipo: typeof v === "number" ? "num" : "formula", v: String(v) });
    const barras = this.barras.map(
      (b, i) =>
        `<conditionalFormatting sqref="${b.sqref}"><cfRule type="dataBar" priority="${this.regras.length + i + 1}"><dataBar><cfvo type="num" val="0"/><cfvo type="${cfvo(b.max).tipo}" val="${esc(cfvo(b.max).v)}"/><color rgb="${cor(b.cor)}"/></dataBar><extLst><ext xmlns:x14="${X14}" uri="{B025F937-C7B1-47D3-B67F-A62EFF666E3E}"><x14:id>${guid(i)}</x14:id></ext></extLst></cfRule></conditionalFormatting>`,
    );
    const ext: string[] = [];
    if (this.barras.length)
      ext.push(
        `<ext xmlns:x14="${X14}" uri="{78C0D931-6437-407d-A8EE-F0AAD7539E65}"><x14:conditionalFormattings>${this.barras
          .map(
            (b, i) =>
              `<x14:conditionalFormatting xmlns:xm="${XM}"><x14:cfRule type="dataBar" id="${guid(i)}"><x14:dataBar minLength="0" maxLength="100" gradient="0"><x14:cfvo type="num"><xm:f>0</xm:f></x14:cfvo><x14:cfvo type="${cfvo(b.max).tipo}"><xm:f>${esc(cfvo(b.max).v)}</xm:f></x14:cfvo><x14:negativeFillColor rgb="FFFF0000"/><x14:axisColor rgb="FF000000"/></x14:dataBar></x14:cfRule><xm:sqref>${b.sqref}</xm:sqref></x14:conditionalFormatting>`,
          )
          .join("")}</x14:conditionalFormattings></ext>`,
      );
    if (this.minis.length)
      ext.push(
        `<ext xmlns:x14="${X14}" uri="{05C60535-1F16-4fd2-B633-F4F36F0B64E0}"><x14:sparklineGroups xmlns:xm="${XM}">${this.minis
          .map(
            (m) =>
              `<x14:sparklineGroup${m.max !== undefined ? ` manualMax="${m.max}"` : ""} manualMin="0"${m.tipo === "column" ? ' type="column"' : ' lineWeight="1.75"'} displayEmptyCellsAs="gap"${m.tipo === "line" ? ' last="1"' : ""} minAxisType="custom"${m.max !== undefined ? ' maxAxisType="custom"' : ""}>${["Series", "Negative", "Axis", "Markers", "First", "Last", "High", "Low"].map((n) => `<x14:color${n} rgb="${cor(m.cor)}"/>`).join("")}<x14:sparklines><x14:sparkline><xm:f>${esc(m.dados)}</xm:f><xm:sqref>${m.em}</xm:sqref></x14:sparkline></x14:sparklines></x14:sparklineGroup>`,
          )
          .join("")}</x14:sparklineGroups></ext>`,
      );
    if (ids.segmentacoes) ext.push(`<ext xmlns:x15="${X15}" uri="{3A4CF648-6AED-40f4-86FF-DC5316D8AED3}"><x14:slicerList xmlns:x14="${X14}"><x14:slicer r:id="${ids.segmentacoes}"/></x14:slicerList></ext>`);

    const calculadas = this.tabelas.filter((t) => t.colunas.some((c) => c.calc)).map((t) => t.ref);
    return (
      `${XML}<worksheet xmlns="${MAIN}" xmlns:r="${REL}" xmlns:mc="${MC}" xmlns:x14="${X14}" mc:Ignorable="x14">` +
      `<sheetPr><tabColor rgb="${cor(this.corAba)}"/><pageSetUpPr fitToPage="1"/></sheetPr>` +
      `<dimension ref="A1:${letra(maxC)}${linhas.at(-1) ?? 1}"/>` +
      `<sheetViews><sheetView showGridLines="0"${primeira ? ' tabSelected="1"' : ""} zoomScale="${this.zoom}" zoomScaleNormal="${this.zoom}" workbookViewId="0">${
        this.congelar ? `<pane ySplit="${this.congelar - 1}" topLeftCell="A${this.congelar}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${this.congelar}" sqref="A${this.congelar}"/>` : '<selection activeCell="A1" sqref="A1"/>'
      }</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>` +
      // o fundo escuro vai até o fim da folha
      `<cols>${cols.map(([i, c]) => `<col min="${i + 1}" max="${i + 1}" width="${c.largura}" style="${base}"${c.oculta ? ' hidden="1"' : ""} customWidth="1"/>`).join("")}<col min="${ultima + 1}" max="16384" width="9.140625" style="${base}" customWidth="1"/></cols>` +
      `<sheetData>${corpo}</sheetData>` +
      (this.mescladas.length ? `<mergeCells count="${this.mescladas.length}">${this.mescladas.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>` : "") +
      regras.join("") +
      barras.join("") +
      (this.validacoes.length
        ? `<dataValidations count="${this.validacoes.length}">${this.validacoes
            .map(
              (v) =>
                `<dataValidation type="${v.tipo}"${v.tipo === "list" ? "" : ' operator="between"'} allowBlank="1" showInputMessage="1"${v.livre ? "" : ` showErrorMessage="1" errorTitle="${v.tipo === "list" ? "Valor fora da lista" : "Valor não aceito"}" error="${esc(v.tipo === "list" ? "Escolha um dos valores da lista." : (v.texto ?? "Confira o que você escreveu.").slice(0, 224))}"`}${v.titulo ? ` promptTitle="${esc(v.titulo.slice(0, 32))}"` : ""}${v.texto ? ` prompt="${esc(v.texto.slice(0, 255))}"` : ""} sqref="${v.sqref}"><formula1>${esc(v.f1)}</formula1>${v.f2 ? `<formula2>${esc(v.f2)}</formula2>` : ""}</dataValidation>`,
            )
            .join("")}</dataValidations>`
        : "") +
      (links.length ? `<hyperlinks>${links.join("")}</hyperlinks>` : "") +
      '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/>' +
      (calculadas.length ? `<ignoredErrors>${calculadas.map((r) => `<ignoredError sqref="${r}" formula="1" calculatedColumn="1"/>`).join("")}</ignoredErrors>` : "") +
      (ids.desenho ? `<drawing r:id="${ids.desenho}"/>` : "") +
      (ids.tabelas.length ? `<tableParts count="${ids.tabelas.length}">${ids.tabelas.map((r) => `<tablePart r:id="${r}"/>`).join("")}</tableParts>` : "") +
      (ext.length ? `<extLst>${ext.join("")}</extLst>` : "") +
      "</worksheet>"
    );
  }
}

class Textos {
  private lista: string[] = [];
  private indice = new Map<string, number>();
  private usos = 0;
  de(s: string): number {
    this.usos++;
    const i = this.indice.get(s);
    if (i !== undefined) return i;
    this.indice.set(s, this.lista.push(s) - 1);
    return this.lista.length - 1;
  }
  xml() {
    return `${XML}<sst xmlns="${MAIN}" count="${this.usos}" uniqueCount="${this.lista.length}">${this.lista.map((s) => `<si><t${s.trim() === s ? "" : ' xml:space="preserve"'}>${esc(s)}</t></si>`).join("")}</sst>`;
  }
}

const relacoes = () => {
  const lista: string[] = [];
  return {
    novo(tipo: string, alvo: string, externo = false): string {
      const url = tipo.startsWith("http") ? tipo : `${REL}/${tipo}`;
      lista.push(`<Relationship Id="rId${lista.length + 1}" Type="${url}" Target="${esc(alvo)}"${externo ? ' TargetMode="External"' : ""}/>`);
      return `rId${lista.length}`;
    },
    xml: () => `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${lista.join("")}</Relationships>`,
    get vazia() {
      return !lista.length;
    },
  };
};

export class Livro {
  readonly abas: Aba[] = [];
  readonly nomes: [nome: string, ref: string, aba?: number][] = [];
  readonly estilos: Estilos;
  readonly textos = new Textos();
  private tabelas = 0;

  constructor(
    readonly base: Estilo,
    private readonly meta: { titulo: string; autor: string; quando: string; acento: string; graficos: { fundo: string; texto: string; grade: string } },
  ) {
    this.estilos = new Estilos(base);
  }
  proximaTabela() {
    return ++this.tabelas;
  }
  aba(nome: string, corAba: string): Aba {
    const a = new Aba(this, nome, corAba);
    this.abas.push(a);
    return a;
  }
  nome(n: string, ref: string) {
    this.nomes.push([n, ref]);
  }
  /** As linhas que se repetem no alto de cada página impressa. */
  repetir(aba: Aba, de: number, ate: number) {
    this.nomes.push(["_xlnm.Print_Titles", `${aba.q}!$${de}:$${ate}`, this.abas.indexOf(aba)]);
  }

  arquivos(): EntradaZip[] {
    const saida = new Map<string, string | Uint8Array>();
    const tipos: string[] = [];
    const parte = (caminho: string, xml: string, tipo: string) => {
      saida.set(caminho, xml);
      tipos.push(`<Override PartName="/${caminho}" ContentType="${tipo}"/>`);
    };
    const OX = "application/vnd.openxmlformats-officedocument";
    const livro = relacoes();
    const caches: { nome: string; id: string }[] = [];
    let nDesenho = 0;
    let nGrafico = 0;
    let nImagem = 0;
    let nSegm = 0;

    const folhas = this.abas.map((aba, i) => {
      const rel = relacoes();
      let desenho: string | null = null;
      let segmentacoes: string | null = null;
      const tabelas = aba.tabelas.map((t) => {
        parte(`xl/tables/table${t.id}.xml`, tabelaXml(t), `${OX}.spreadsheetml.table+xml`);
        return rel.novo("table", `../tables/table${t.id}.xml`);
      });
      if (aba.desenhos.length) {
        const relD = relacoes();
        const segm: string[] = [];
        const itens = aba.desenhos.map((d, k) => {
          if (d.tipo === "imagem") {
            saida.set(`xl/media/image${++nImagem}.png`, d.png);
            return imagemXml(d, k + 2, relD.novo("image", `../media/image${nImagem}.png`));
          }
          if (d.tipo === "grafico") {
            parte(`xl/charts/chart${++nGrafico}.xml`, graficoXml(d.grafico, this.meta.graficos), `${OX}.drawingml.chart+xml`);
            return graficoNaFolha(d, k + 2, relD.novo("chart", `../charts/chart${nGrafico}.xml`));
          }
          const nome = `Slicer_${d.coluna.normalize("NFD").replace(/[^A-Za-z0-9]/g, "")}`;
          const col = d.tabela.colunas.findIndex((c) => c.nome === d.coluna) + 1;
          parte(
            `xl/slicerCaches/slicerCache${caches.length + 1}.xml`,
            `${XML}<slicerCacheDefinition xmlns="${X14}" xmlns:mc="${MC}" xmlns:x="${MAIN}" mc:Ignorable="x" name="${nome}" sourceName="${esc(d.coluna)}"><extLst><x:ext xmlns:x15="${X15}" uri="{2F2917AC-EB37-4324-AD4E-5DD8C200BD13}"><x15:tableSlicerCache tableId="${d.tabela.id}" column="${col}"/></x:ext></extLst></slicerCacheDefinition>`,
            "application/vnd.ms-excel.slicerCache+xml",
          );
          caches.push({ nome, id: livro.novo("http://schemas.microsoft.com/office/2007/relationships/slicerCache", `slicerCaches/slicerCache${caches.length + 1}.xml`) });
          segm.push(`<slicer name="${esc(d.coluna)}" cache="${nome}" caption="${esc(d.rotulo)}" columnCount="${d.colunas}" style="SlicerStyleDark1" rowHeight="209550"/>`);
          return segmentacaoNaFolha(d, k + 2);
        });
        parte(
          `xl/drawings/drawing${++nDesenho}.xml`,
          `${XML}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="${DRAW}">${itens.join("")}</xdr:wsDr>`,
          `${OX}.drawing+xml`,
        );
        if (!relD.vazia) saida.set(`xl/drawings/_rels/drawing${nDesenho}.xml.rels`, relD.xml());
        desenho = rel.novo("drawing", `../drawings/drawing${nDesenho}.xml`);
        if (segm.length) {
          parte(`xl/slicers/slicer${++nSegm}.xml`, `${XML}<slicers xmlns="${X14}" xmlns:mc="${MC}" xmlns:x="${MAIN}" mc:Ignorable="x">${segm.join("")}</slicers>`, "application/vnd.ms-excel.slicer+xml");
          segmentacoes = rel.novo("http://schemas.microsoft.com/office/2007/relationships/slicer", `../slicers/slicer${nSegm}.xml`);
        }
      }
      parte(`xl/worksheets/sheet${i + 1}.xml`, aba.xml({ rel: rel.novo, desenho, tabelas, segmentacoes }, i === 0), `${OX}.spreadsheetml.worksheet+xml`);
      if (!rel.vazia) saida.set(`xl/worksheets/_rels/sheet${i + 1}.xml.rels`, rel.xml());
      return `<sheet name="${esc(aba.nome)}" sheetId="${i + 1}" r:id="${livro.novo("worksheet", `worksheets/sheet${i + 1}.xml`)}"/>`;
    });

    parte("xl/theme/theme1.xml", temaXml(this.meta.acento, this.base.fonte ?? "Calibri"), `${OX}.theme+xml`);
    livro.novo("theme", "theme/theme1.xml");
    parte("xl/styles.xml", this.estilos.xml(), `${OX}.spreadsheetml.styles+xml`);
    livro.novo("styles", "styles.xml");
    parte("xl/sharedStrings.xml", this.textos.xml(), `${OX}.spreadsheetml.sharedStrings+xml`);
    livro.novo("sharedStrings", "sharedStrings.xml");
    const nomes = [...this.nomes, ...caches.map((c): [string, string, number?] => [c.nome, "#N/A"])].sort((a, b) => (a[0].toLowerCase() < b[0].toLowerCase() ? -1 : 1));
    parte(
      "xl/workbook.xml",
      `${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}" xmlns:mc="${MC}" mc:Ignorable="x15" xmlns:x15="${X15}"><workbookPr defaultThemeVersion="164011"/><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="15000" tabRatio="850"/></bookViews><sheets>${folhas.join("")}</sheets>` +
        `<definedNames>${nomes.map(([n, r, i]) => `<definedName name="${n}"${i === undefined ? "" : ` localSheetId="${i}"`}>${esc(r)}</definedName>`).join("")}</definedNames>` +
        // recalcula ao abrir: "hoje" é o dia em que a pessoa abre o arquivo
        `<calcPr calcId="191029" fullCalcOnLoad="1"/>` +
        (caches.length ? `<extLst><ext xmlns:x15="${X15}" uri="{46BE6895-7355-4a93-B00E-2C351335B9C9}"><x15:slicerCaches xmlns:x14="${X14}">${caches.map((c) => `<x14:slicerCache r:id="${c.id}"/>`).join("")}</x15:slicerCaches></ext></extLst>` : "") +
        "</workbook>",
      `${OX}.spreadsheetml.sheet.main+xml`,
    );
    saida.set("xl/_rels/workbook.xml.rels", livro.xml());
    parte(
      "docProps/core.xml",
      `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(this.meta.titulo)}</dc:title><dc:creator>${esc(this.meta.autor)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${this.meta.quando}</dcterms:created></cp:coreProperties>`,
      "application/vnd.openxmlformats-package.core-properties+xml",
    );
    const raiz = relacoes();
    raiz.novo("officeDocument", "xl/workbook.xml");
    raiz.novo("http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties", "docProps/core.xml");
    const enc = new TextEncoder();
    const bytes = (x: string | Uint8Array) => (typeof x === "string" ? enc.encode(x) : x);
    return [
      {
        nome: "[Content_Types].xml",
        dados: bytes(`${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${tipos.join("")}</Types>`),
      },
      { nome: "_rels/.rels", dados: bytes(raiz.xml()) },
      ...[...saida].map(([nome, x]) => ({ nome, dados: bytes(x) })),
    ];
  }
}

function tabelaXml(t: Tabela): string {
  // nas linhas que a pessoa acrescentar, o Excel usa esta fórmula: a mesma da célula, com os nomes das colunas
  const calc = (f: string) => f.replace(/\{(\^?)([^}]+)\}/g, (_, primeira: string, nome: string) => (primeira ? `INDEX(${t.nome}[${nome}],1)` : `${t.nome}[[#This Row],[${nome}]]`));
  return `${XML}<table xmlns="${MAIN}" id="${t.id}" name="${t.nome}" displayName="${t.nome}" ref="${t.ref}" totalsRowShown="0"><autoFilter ref="${t.ref}"/><tableColumns count="${t.colunas.length}">${t.colunas
    .map((c, i) => `<tableColumn id="${i + 1}" name="${esc(c.nome)}"${c.calc ? `><calculatedColumnFormula>${esc(calc(c.calc))}</calculatedColumnFormula></tableColumn>` : "/>"}`)
    .join("")}</tableColumns><tableStyleInfo showFirstColumn="0" showLastColumn="0" showRowStripes="0" showColumnStripes="0"/></table>`;
}

const ponto = (nome: "from" | "to", p: Ponto) => `<xdr:${nome}><xdr:col>${p.c}</xdr:col><xdr:colOff>${(p.dx ?? 0) * PX}</xdr:colOff><xdr:row>${p.l}</xdr:row><xdr:rowOff>${(p.dy ?? 0) * PX}</xdr:rowOff></xdr:${nome}>`;
const ZERO = '<a:off x="0" y="0"/><a:ext cx="0" cy="0"/>';

function imagemXml(d: Extract<Desenho, { tipo: "imagem" }>, id: number, rel: string): string {
  const tam = `cx="${d.largura * PX}" cy="${d.altura * PX}"`;
  return `<xdr:oneCellAnchor>${ponto("from", d.de)}<xdr:ext ${tam}/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${id}" name="${esc(d.nome)}" descr="${esc(d.nome)}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip xmlns:r="${REL}" r:embed="${rel}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${tam}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`;
}
function graficoNaFolha(d: Extract<Desenho, { tipo: "grafico" }>, id: number, rel: string): string {
  return `<xdr:twoCellAnchor>${ponto("from", d.de)}${ponto("to", d.ate)}<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${id}" name="Gráfico ${id}" descr="${esc(d.grafico.titulo)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm>${ZERO}</xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="${REL}" r:id="${rel}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`;
}
function segmentacaoNaFolha(d: Extract<Desenho, { tipo: "segmentacao" }>, id: number): string {
  // fora do Excel os botões não existem: no lugar deles, a caixa diz como filtrar
  const reserva = `<xdr:sp macro="" textlink=""><xdr:nvSpPr><xdr:cNvPr id="${id}" name="${esc(d.coluna)}"/><xdr:cNvSpPr txBox="1"/></xdr:nvSpPr><xdr:spPr><a:xfrm>${ZERO}</a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="0D2038"/></a:solidFill><a:ln w="9525"><a:solidFill><a:srgbClr val="1E3A5F"/></a:solidFill></a:ln></xdr:spPr><xdr:txBody><a:bodyPr vertOverflow="clip" horzOverflow="clip" anchor="ctr"/><a:lstStyle/><a:p><a:r><a:rPr lang="pt-BR" sz="900"><a:solidFill><a:srgbClr val="9DB0C9"/></a:solidFill></a:rPr><a:t>${esc(d.rotulo)}: use a seta do cabeçalho da coluna para filtrar</a:t></a:r></a:p></xdr:txBody></xdr:sp>`;
  return `<xdr:twoCellAnchor editAs="absolute">${ponto("from", d.de)}${ponto("to", d.ate)}<mc:AlternateContent xmlns:mc="${MC}"><mc:Choice xmlns:sle15="http://schemas.microsoft.com/office/drawing/2012/slicer" Requires="sle15"><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${id}" name="${esc(d.coluna)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm>${ZERO}</xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/drawing/2010/slicer"><sle:slicer xmlns:sle="http://schemas.microsoft.com/office/drawing/2010/slicer" name="${esc(d.coluna)}"/></a:graphicData></a:graphic></xdr:graphicFrame></mc:Choice><mc:Fallback>${reserva}</mc:Fallback></mc:AlternateContent><xdr:clientData/></xdr:twoCellAnchor>`;
}

function graficoXml(g: Grafico, t: { fundo: string; texto: string; grade: string }): string {
  const cheio = (c: string) => `<a:solidFill><a:srgbClr val="${c}"/></a:solidFill>`;
  const texto = (tam: number, negrito = false) => `<a:defRPr sz="${tam}" b="${negrito ? 1 : 0}">${cheio(t.texto)}</a:defRPr>`;
  const txPr = (tam: number) => `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr>${texto(tam)}</a:pPr><a:endParaRPr lang="pt-BR"/></a:p></c:txPr>`;
  const n = (s: Serie) => s.cache.valores.length;
  const series = g.series
    .map(
      (s, i) =>
        `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx>${s.nomeRef ? `<c:strRef><c:f>${esc(s.nomeRef)}</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>${esc(s.nome)}</c:v></c:pt></c:strCache></c:strRef>` : `<c:v>${esc(s.nome)}</c:v>`}</c:tx><c:spPr>${cheio(s.cor)}</c:spPr><c:invertIfNegative val="0"/>${(s.cores ?? [])
          .map((c, k) => `<c:dPt><c:idx val="${k}"/><c:invertIfNegative val="0"/><c:bubble3D val="0"/><c:spPr>${cheio(c)}</c:spPr></c:dPt>`)
          .join("")}${
          g.rotulos ? `<c:dLbls><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${txPr(1000)}<c:dLblPos val="outEnd"/><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>` : ""
        }<c:cat><c:strRef><c:f>${esc(s.categorias)}</c:f><c:strCache><c:ptCount val="${n(s)}"/>${s.cache.categorias.map((v, k) => `<c:pt idx="${k}"><c:v>${esc(v)}</c:v></c:pt>`).join("")}</c:strCache></c:strRef></c:cat><c:val><c:numRef><c:f>${esc(s.valores)}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${n(s)}"/>${s.cache.valores.map((v, k) => `<c:pt idx="${k}"><c:v>${v}</c:v></c:pt>`).join("")}</c:numCache></c:numRef></c:val></c:ser>`,
    )
    .join("");
  const deitado = g.sentido === "bar";
  const linha = `<c:spPr><a:ln w="9525">${cheio(t.grade)}</a:ln></c:spPr>`;
  return (
    `${XML}<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="${DRAW}" xmlns:r="${REL}"><c:roundedCorners val="0"/><c:chart>` +
    `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr>${texto(1200, true)}</a:pPr><a:r><a:rPr lang="pt-BR" sz="1200" b="1">${cheio(t.texto)}</a:rPr><a:t>${esc(g.titulo)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>` +
    `<c:plotArea><c:layout/><c:barChart><c:barDir val="${g.sentido}"/><c:grouping val="clustered"/><c:varyColors val="0"/>${series}<c:gapWidth val="${deitado ? 45 : 60}"/>${g.series.length > 1 ? '<c:overlap val="0"/>' : ""}<c:axId val="111111111"/><c:axId val="222222222"/></c:barChart>` +
    `<c:catAx><c:axId val="111111111"/><c:scaling><c:orientation val="${deitado ? "maxMin" : "minMax"}"/></c:scaling><c:delete val="0"/><c:axPos val="${deitado ? "l" : "b"}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>${linha}${txPr(1000)}<c:crossAx val="222222222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>` +
    `<c:valAx><c:axId val="222222222"/><c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling><c:delete val="0"/><c:axPos val="${deitado ? "t" : "l"}"/><c:majorGridlines>${linha}</c:majorGridlines><c:numFmt formatCode="${esc(g.formato ?? "0")}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="${g.rotulos ? "none" : "nextTo"}"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${txPr(900)}<c:crossAx val="111111111"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>` +
    `<c:spPr><a:noFill/></c:spPr></c:plotArea>${g.series.length > 1 ? `<c:legend><c:legendPos val="b"/><c:overlay val="0"/>${txPr(1000)}</c:legend>` : ""}<c:plotVisOnly val="0"/><c:dispBlanksAs val="gap"/></c:chart>` +
    `<c:spPr>${cheio(t.fundo)}<a:ln w="9525">${cheio(t.grade)}</a:ln></c:spPr>${`<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr>${texto(1000)}</a:pPr><a:endParaRPr lang="pt-BR"/></a:p></c:txPr>`}</c:chartSpace>`
  );
}

function temaXml(acento: string, fonte: string): string {
  const c = (nome: string, v: string) => `<a:${nome}><a:srgbClr val="${v}"/></a:${nome}>`;
  const f = (nome: string) => `<a:${nome}><a:latin typeface="${fonte}"/><a:ea typeface=""/><a:cs typeface=""/></a:${nome}>`;
  const cheio = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const linha = (w: number) => `<a:ln w="${w}" cap="flat" cmpd="sng" algn="ctr">${cheio}<a:prstDash val="solid"/></a:ln>`;
  const efeito = "<a:effectStyle><a:effectLst/></a:effectStyle>";
  return (
    `${XML}<a:theme xmlns:a="${DRAW}" name="Grifo"><a:themeElements><a:clrScheme name="Grifo">` +
    `<a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>${c("dk2", "03112C")}${c("lt2", "E8EEF7")}${c("accent1", acento)}${c("accent2", "D69C45")}${c("accent3", "5FC98A")}${c("accent4", "4C8DF5")}${c("accent5", "8B7CF6")}${c("accent6", "EF6B63")}${c("hlink", "7CC4F5")}${c("folHlink", "B9A6F2")}` +
    `</a:clrScheme><a:fontScheme name="Grifo">${f("majorFont")}${f("minorFont")}</a:fontScheme><a:fmtScheme name="Grifo"><a:fillStyleLst>${cheio.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${linha(6350)}${linha(12700)}${linha(19050)}</a:lnStyleLst><a:effectStyleLst>${efeito.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${cheio.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`
  );
}
