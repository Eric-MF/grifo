// As últimas salas do jogo online, guardadas no navegador: quem joga sempre com os mesmos amigos entra de novo com um
// toque, sem digitar a chave. Só as 3 mais recentes; nada disso sai do aparelho.

import { gravarJSON, lerJSON } from "@/lib/storage";
import { normalizarChave } from "./chave";
import { limparNome } from "./protocolo";

export const CHAVE_RECENTES = "grifo:jogo:salas-recentes";
export const MAX_RECENTES = 3;

export interface SalaRecente {
  /** a chave, no formato "K7P-3QX" */
  chave: string;
  /** o nome de quem criou a sala ("" quando foi você) */
  host: string;
  /** você criou a sala */
  sua: boolean;
  /** quando você esteve nela (ms) */
  em: number;
}

/** As salas guardadas, da mais recente para a mais antiga (o que não tem a forma certa é ignorado). */
export function lerRecentes(): SalaRecente[] {
  const bruto = lerJSON<unknown>(CHAVE_RECENTES, []);
  if (!Array.isArray(bruto)) return [];
  const vistas = new Set<string>();
  const lista: SalaRecente[] = [];
  for (const x of bruto as Partial<SalaRecente>[]) {
    const chave = typeof x?.chave === "string" ? normalizarChave(x.chave) : null;
    if (!chave || vistas.has(chave) || typeof x.em !== "number") continue;
    vistas.add(chave);
    lista.push({ chave, host: typeof x.host === "string" ? limparNome(x.host) : "", sua: x.sua === true, em: x.em });
  }
  return lista.sort((a, b) => b.em - a.em).slice(0, MAX_RECENTES);
}

/** Lembra a sala (no topo da lista); a mais antiga sai quando passa de 3. Devolve a lista nova. */
export function lembrarSala(s: Omit<SalaRecente, "em">, agora = Date.now()): SalaRecente[] {
  const lista = [{ ...s, em: agora }, ...lerRecentes().filter((r) => r.chave !== s.chave)].slice(0, MAX_RECENTES);
  gravarJSON(CHAVE_RECENTES, lista);
  return lista;
}

/** Esquece uma sala da lista. Devolve a lista nova. */
export function esquecerSala(chave: string): SalaRecente[] {
  const lista = lerRecentes().filter((r) => r.chave !== chave);
  gravarJSON(CHAVE_RECENTES, lista);
  return lista;
}

/** Há quanto tempo, curto: "agora há pouco", "há 3 h", "ontem", "há 4 dias". */
export function haQuanto(em: number, agora = Date.now()): string {
  const min = Math.max(0, (agora - em) / 60000);
  if (min < 10) return "agora há pouco";
  if (min < 60) return `há ${Math.floor(min)} min`;
  const h = min / 60;
  if (h < 24) return `há ${Math.floor(h)} h`;
  const dias = Math.floor(h / 24);
  return dias === 1 ? "ontem" : `há ${dias} dias`;
}
