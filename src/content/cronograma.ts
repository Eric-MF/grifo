// Dados da página do Cronograma (/cronograma/), montados no build (só no servidor): as peças com a leitura e a chance de
// cair, os exames com os links, os temas, os vídeos do canal e o calendário. O plano é montado no navegador.
import "server-only";
import cronogramaJson from "./generated/cronograma.json";
import videosJson from "../../content/videos-youtube.json";
import { dadosEstatisticas } from "./estatisticas";
import type { CronogramaConteudo } from "./schema";
import type { DadosCronograma, Link } from "@/lib/cronograma/tipos";
import { contarArtigos, contarTeses, filtrarExames, FILTRO_PADRAO, rankingDePecas } from "@/lib/estatisticas/exames";
import { palpite } from "@/lib/estatisticas/palpite";
import { NOMES_GRUPOS_TESE } from "@/lib/estatisticas/teses";

const conteudo = cronogramaJson as unknown as CronogramaConteudo;

const links = (ls: { texto: string; lei: string; art: string }[]): Link[] => ls.map((l) => ({ texto: l.texto, href: `/leis/${l.lei}/#art${l.art}` }));

/** Os artigos mais cobrados que vão para a planilha. */
const ARTIGOS = 80;

export function dadosCronograma(): DadosCronograma {
  const est = dadosEstatisticas();
  const fgv = filtrarExames(est.exames, FILTRO_PADRAO);
  const unificados = est.exames.filter((e) => e.noSite && !e.variante);
  const chances = new Map(palpite(fgv).map((l) => [l.tipo, l.chance]));
  const ranking = new Map(rankingDePecas(fgv).map((l) => [l.tipo, l]));
  const nomeTese = new Map(est.teses.map((t) => [t.id, t.nome]));
  const caiu = new Map(est.diagnostico.assuntos.map((a) => [a.id, a]));

  const pecas = Object.entries(conteudo.pecas).map(([tipo, p]) => {
    const info = est.pecas[tipo];
    if (!info) throw new Error(`cronograma: a peça "${tipo}" não está nas estatísticas`);
    // as teses da peça nos exames em que ela caiu
    const daPeca = unificados.filter((e) => e.pecas.includes(tipo));
    const r = ranking.get(tipo);
    return {
      tipo,
      nome: info.nome,
      curto: p.curto,
      fundamento: info.fundamentos.map((f) => f.texto).join("; "),
      prazo: info.prazo ?? "",
      cabimento: info.cabimento ?? "",
      chance: chances.get(tipo) ?? 0,
      vezes: r?.vezes ?? 0,
      ultima: r?.ultima.numeral ?? "",
      leituras: links(p.leituras),
      teses: contarTeses(daPeca, "peca").slice(0, 6).map((t) => nomeTese.get(t.id) ?? t.id),
    };
  });

  return {
    totalExames: fgv.length,
    calendario: conteudo.exames,
    passados: unificados.flatMap((e) => (e.data ? [e.data] : [])),
    pecas,
    exames: [...unificados].reverse().map((e) => ({ id: e.id, numero: e.numero, numeral: e.numeral, data: e.data, fgv: e.era === "fgv", peca: e.pecas[0]!, simulado: e.links.simulado ?? null, prova: e.links.prova ?? null })),
    temas: conteudo.temas.map((t) => ({
      id: t.id,
      nome: t.nome,
      leituras: links(t.leituras),
      assuntos: t.assuntos.map((a) => ({ id: a, nome: caiu.get(a)?.nome ?? a, caiu: caiu.get(a)?.caiu ?? 0 })),
    })),
    raras: { titulo: conteudo.raras.titulo, leituras: links(conteudo.raras.leituras) },
    // os vídeos longos do canal: primeiro os de content/cronograma.yaml, na ordem de lá; depois os novos, do mais antigo
    videos: (videosJson.videos as { id: string; titulo: string; publicado: string; curto?: boolean }[])
      .filter((v) => !v.curto)
      .map((v) => ({ v, k: conteudo.videos[v.id], ordem: Object.keys(conteudo.videos).indexOf(v.id) }))
      .sort((a, b) => (a.ordem < 0 ? 1e6 : a.ordem) - (b.ordem < 0 ? 1e6 : b.ordem) || a.v.publicado.localeCompare(b.v.publicado))
      .map(({ v, k }) => ({ id: v.id, titulo: v.titulo.replace(/\s*#\S+/g, "").trim(), href: `https://www.youtube.com/watch?v=${v.id}`, minutos: k?.minutos ?? null, peca: k?.peca ?? null })),
    teses: contarTeses(fgv, "tudo").map((t) => ({ id: t.id, nome: nomeTese.get(t.id) ?? t.id, grupo: NOMES_GRUPOS_TESE[est.teses.find((x) => x.id === t.id)!.grupo], exames: t.exames.length })),
    artigos: contarArtigos(est.artigos, fgv, "tudo", null)
      .slice(0, ARTIGOS)
      .map((c) => ({ rotulo: c.artigo.rotulo, resumo: c.artigo.resumo ?? "", href: c.artigo.url ?? null, exames: c.exames.length })),
    leis: est.leis,
    diagnostico: est.diagnostico,
  };
}
