import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { dadosCronograma } from "@/content/cronograma";
import { acrescentar, alternar } from "@/lib/cronograma/estado";
import { perfilDe } from "@/lib/cronograma/perfil";
import { ABAS, livroDoCronograma, STATUS } from "@/lib/cronograma/planilha/livro";
import { CONFIG_PADRAO, montar } from "@/lib/cronograma/plano";
import type { EntradaPlanilha } from "@/lib/cronograma/planilha/livro";

const d = dadosCronograma();
const INICIO = "2026-12-08";
const HOJE = "2026-12-22";
const base = montar(d, { ...CONFIG_PADRAO, prova: "2027-02-28", exame: 48, inicio: INICIO, pecas: d.pecas.map((p) => p.tipo) }, perfilDe(d, [], [], { v: 1, dias: {} }), INICIO);
const peca = base.atividades.find((a) => a.tipo === "peca")!;
const crono = acrescentar(alternar(base, peca.id, INICIO), { dia: HOJE, titulo: '=1+1 <b>"Aula" & grupo', href: "https://exemplo.com/a?b=1&c=2#d", minutos: 50 }, 7);
const tentativas = [{ exameId: peca.exame!, criadaEm: Date.parse("2026-12-10T15:00:00"), resultado: { total: 7.25 } }] as unknown as EntradaPlanilha["tentativas"];
const partes = new Map(livroDoCronograma({ dados: d, crono, hoje: HOJE, tentativas, logo: new Uint8Array([1]) }).map((p) => [p.nome, new TextDecoder().decode(p.dados)]));
const parte = (n: string) => partes.get(n)!;
const folha = (nome: string) => parte(`xl/worksheets/sheet${Object.values(ABAS).indexOf(nome as never) + 1}.xml`);
const textos = [...parte("xl/sharedStrings.xml").matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((m) => m[1]!);
/** As células de uma folha: a fórmula e o valor. */
const celulas = (xml: string) =>
  new Map([...xml.matchAll(/<c r="([A-Z]+\d+)"[^>]*?(?: t="(\w+)")?>(?:<f>([^<]*)<\/f>)?(?:<v>([^<]*)<\/v>)?<\/c>/g)].map((m) => [m[1]!, { f: m[3] ?? null, v: m[2] === "s" ? textos[Number(m[4])]! : (m[4] ?? "") }]));

describe("a planilha do cronograma", () => {
  it("tem todas as partes que declara, e nenhuma conta quebrada", () => {
    for (const [, nome] of parte("[Content_Types].xml").matchAll(/PartName="\/([^"]+)"/g)) expect(partes.has(nome!), nome).toBe(true);
    for (const [nome, xml] of partes) {
      if (nome.endsWith(".png")) continue;
      expect(xml, nome).not.toMatch(/undefined|NaN|\[object|Infinity/);
      // cada relacionamento interno aponta para uma parte que existe
      if (nome.endsWith(".rels"))
        for (const [, alvo, externo] of xml.matchAll(/Target="([^"]+)"( TargetMode="External")?/g))
          if (!externo) {
            const pasta = nome.replace(/_rels\/[^/]+$/, "");
            expect(partes.has(new URL(alvo!, `file:///${pasta}`).pathname.slice(1)), `${nome}: ${alvo}`).toBe(true);
          }
    }
  });

  it("o cabeçalho de cada tabela é igual ao nome das colunas, sem repetir", () => {
    const folhas = Object.values(ABAS).map((n) => ({ xml: celulas(folha(n)), rels: parte(`xl/worksheets/_rels/sheet${Object.values(ABAS).indexOf(n) + 1}.xml.rels`) ?? "" }));
    let n = 0;
    for (const { xml, rels } of folhas)
      for (const [, arq] of rels.matchAll(/tables\/(table\d+\.xml)/g)) {
        const t = parte(`xl/tables/${arq}`);
        const linha = /ref="A(\d+):/.exec(t)![1];
        const nomes = [...t.matchAll(/<tableColumn id="(\d+)" name="([^"]+)"/g)].map((m) => m[2]!);
        expect(new Set(nomes).size).toBe(nomes.length);
        nomes.forEach((nome, i) => expect(xml.get(`${String.fromCharCode(65 + i)}${linha}`)!.v).toBe(nome));
        n++;
      }
    expect(n).toBe(6);
  });

  it("mostra o plano como está na hora do download", () => {
    const c = celulas(folha(ABAS.crono));
    const linhas = crono.atividades.map((a, i) => ({ a, l: 9 + i }));
    for (const { a, l } of linhas) expect(c.get(`K${l}`)!.v).toBe(a.feito ? STATUS[0] : STATUS[2]);
    const l = linhas.find((x) => x.a.id === peca.id)!.l;
    // a nota do site vem preenchida, e a aba Exames a encontra
    expect(c.get(`M${l}`)!.v).toBe("7.3");
    const painel = celulas(folha(ABAS.painel));
    expect(painel.get("B8")!.v).toBe(`1 de ${crono.atividades.length} atividades`);
    expect(painel.get("H11")!.v).toBe(`${crono.atividades.filter((a) => a.dia < HOJE && !a.feito).length} atrasadas`);
  });

  it("as abas se ligam por fórmulas, e o painel não tem número solto", () => {
    const painel = celulas(folha(ABAS.painel));
    for (const ref of ["B6", "E6", "H6", "B11", "E11", "H11", "H15", "B17", "C31"]) expect(painel.get(ref)?.f, ref).toBeTruthy();
    const nomes = new Set([...parte("xl/workbook.xml").matchAll(/definedName name="([^"]+)"/g)].map((m) => m[1]!));
    // todo nome usado numa fórmula está definido
    for (const aba of Object.values(ABAS))
      for (const { f } of celulas(folha(aba)).values())
        for (const [, n] of (f ?? "").replace(/&quot;.*?&quot;/g, "").matchAll(/(?<![A-Za-z_.])([a-z]+_[a-z]+|feito|andando|prova|faltam|corte|dias|domino|estudando|lido|inicio)(?![A-Za-z_(])/g)) expect(nomes.has(n!), `${aba}: ${n} em ${f}`).toBe(true);
  });

  it("todo link é completo, e o texto da pessoa nunca vira fórmula", () => {
    let n = 0;
    for (const aba of Object.values(ABAS))
      for (const { f } of celulas(folha(aba)).values())
        for (const [, url] of (f ?? "").matchAll(/HYPERLINK\(&quot;(.*?)&quot;/g)) {
          expect(url).toMatch(/^https:\/\//);
          n++;
        }
    expect(n).toBeGreaterThan(500);
    const livre = [...celulas(folha(ABAS.crono)).values()].find((x) => x.v.includes("grupo"))!;
    expect(livre.f).toBe("HYPERLINK(&quot;https://exemplo.com/a?b=1&amp;c=2#d&quot;,&quot;=1+1 &lt;b&gt;&quot;&quot;Aula&quot;&quot; &amp; grupo&quot;)");
  });
});
