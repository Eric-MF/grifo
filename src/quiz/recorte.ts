// O treino dirigido: só as perguntas de uma parte da peça, de um assunto ou de um tipo, pedidas no endereço
// (/treino/?parte=subsidiarias, ?assunto=regime, ?tipo=peca). É para onde vão os botões do diagnóstico de "Meu desempenho".
import { TEMAS_PECA, type TemaPeca } from "@/lib/estatisticas/temas";
import { ASSUNTOS } from "@/lib/estatisticas/teses";
import { CATEGORIAS } from "./categorias";
import type { Categoria, Pergunta } from "./types";

export type Recorte = { tipo: "parte"; id: TemaPeca } | { tipo: "assunto"; id: string } | { tipo: "tipo"; id: Categoria };

/** O recorte pedido no endereço; null sem ele ou com um valor que não existe. */
export function lerRecorte(busca: string): Recorte | null {
  const q = new URLSearchParams(busca);
  const parte = TEMAS_PECA.find((t) => t.id === q.get("parte"));
  if (parte) return { tipo: "parte", id: parte.id };
  const assunto = ASSUNTOS.find((a) => a.id === q.get("assunto"));
  if (assunto) return { tipo: "assunto", id: assunto.id };
  const tipo = CATEGORIAS.find((c) => c.id === q.get("tipo"));
  return tipo ? { tipo: "tipo", id: tipo.id } : null;
}

export function nomeDoRecorte(r: Recorte): string {
  if (r.tipo === "parte") return TEMAS_PECA.find((t) => t.id === r.id)!.nome;
  if (r.tipo === "assunto") return ASSUNTOS.find((a) => a.id === r.id)!.nome;
  return CATEGORIAS.find((c) => c.id === r.id)!.nome;
}

export function noRecorte(p: Pergunta, r: Recorte): boolean {
  if (r.tipo === "tipo") return p.categorias.includes(r.id);
  if (p.formato !== "tese") return false;
  return r.tipo === "parte" ? p.tema === r.id : !!p.assuntos?.includes(r.id);
}
