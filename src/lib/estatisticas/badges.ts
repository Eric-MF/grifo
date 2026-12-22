// Os badges de "Meu desempenho": doze contas do estudo, cada uma com cinco níveis (bronze, prata, ouro, platina e
// grifo). O nível sai do que o navegador guardou; o que já foi conquistado fica (chave `grifo:badges`), porque os
// simulados guardam só os 30 últimos e um nível ganho não pode sumir. Nada disso depende do período escolhido na tela.
import { fmtNota } from "@/lib/formato";

export const CHAVE_BADGES = "grifo:badges";
export type NivelBadge = 0 | 1 | 2 | 3 | 4 | 5;
export const NOME_BADGE: Record<NivelBadge, string> = { 0: "Por conquistar", 1: "Bronze", 2: "Prata", 3: "Ouro", 4: "Platina", 5: "Grifo" };

export type IdBadge =
  | "em-dia"
  | "nota-alta"
  | "sem-errar"
  | "mao-na-massa"
  | "prova-completa"
  | "na-nota"
  | "peca-dominada"
  | "assuntos-na-mao"
  | "peca-forte"
  | "pontos-num-treino"
  | "leitor-da-lei"
  | "nos-jogos";

interface DefBadge {
  id: IdBadge;
  nome: string;
  /** o que o badge conta, em uma frase */
  conta: string;
  /** o que vem depois do número, no singular e no plural: "1 exame", "29 de 30 dias seguidos" */
  unidade: readonly [string, string];
  metas: readonly [number, number, number, number, number];
  acao: { texto: string; href: string };
  nota?: true;
}

export const BADGES: readonly DefBadge[] = [
  { id: "em-dia", nome: "Em dia", conta: "Dias seguidos com alguma resposta ou simulado.", unidade: ["dia seguido", "dias seguidos"], metas: [3, 7, 15, 30, 60], acao: { texto: "Treinar hoje", href: "/treino/" } },
  { id: "nota-alta", nome: "Nota alta", conta: "A sua melhor nota num simulado.", unidade: ["na nota", "na nota"], metas: [6, 7, 8, 9, 10], nota: true, acao: { texto: "Fazer um simulado", href: "/simulados/" } },
  { id: "sem-errar", nome: "Sem errar", conta: "Respostas certas em sequência, sem nenhum erro no meio.", unidade: ["acerto seguido", "acertos seguidos"], metas: [5, 10, 20, 35, 50], acao: { texto: "Treinar", href: "/treino/" } },
  { id: "mao-na-massa", nome: "Mão na massa", conta: "Perguntas respondidas no treino e nos jogos.", unidade: ["resposta", "respostas"], metas: [50, 250, 1000, 2500, 5000], acao: { texto: "Treinar", href: "/treino/" } },
  { id: "prova-completa", nome: "Prova completa", conta: "Exames diferentes feitos no simulado.", unidade: ["exame", "exames"], metas: [1, 5, 10, 20, 40], acao: { texto: "Escolher um exame", href: "/simulados/" } },
  { id: "na-nota", nome: "Na nota", conta: "Exames diferentes com nota de aprovação, 6,00 ou mais.", unidade: ["aprovação", "aprovações"], metas: [1, 3, 5, 10, 20], acao: { texto: "Fazer um simulado", href: "/simulados/" } },
  { id: "peca-dominada", nome: "Peça dominada", conta: "Partes da peça em que 75% dos itens vêm inteiros (com 3 itens ou mais).", unidade: ["parte da peça", "partes da peça"], metas: [1, 3, 5, 7, 8], acao: { texto: "Treinar por dentro da peça", href: "/treino/?tipo=peca-detalhe" } },
  { id: "assuntos-na-mao", nome: "Assuntos na mão", conta: "Assuntos com 75% de acerto ou mais (com 3 respostas ou mais).", unidade: ["assunto", "assuntos"], metas: [3, 8, 15, 25, 40], acao: { texto: "Treinar questões discursivas", href: "/treino/?tipo=discursiva" } },
  { id: "peca-forte", nome: "Peça forte", conta: "Os pontos da sua melhor peça, de 5,00. A peça errada não conta.", unidade: ["na peça", "na peça"], metas: [3, 3.5, 4, 4.5, 5], nota: true, acao: { texto: "Fazer um simulado", href: "/simulados/" } },
  { id: "pontos-num-treino", nome: "Pontos num treino", conta: "O seu maior recorde de pontos num treino só.", unidade: ["ponto", "pontos"], metas: [1000, 3000, 10_000, 25_000, 50_000], acao: { texto: "Treinar", href: "/treino/" } },
  { id: "leitor-da-lei", nome: "Leitor da lei", conta: "Artigos e súmulas lidos no Vade Mecum.", unidade: ["artigo lido", "artigos lidos"], metas: [50, 200, 500, 1000, 2000], acao: { texto: "Abrir o Vade Mecum", href: "/leis/" } },
  { id: "nos-jogos", nome: "Nos jogos", conta: "A Experiência somada em todos os jogos.", unidade: ["de Experiência", "de Experiência"], metas: [100, 500, 1500, 5000, 20_000], acao: { texto: "Jogar", href: "/jogos/" } },
];

/** O valor de cada badge; nas sequências, também a que está correndo agora (é dela que a próxima meta depende). */
export type ValoresBadges = Record<IdBadge, number | { melhor: number; agora: number }>;

/** Quando cada nível foi conquistado, na ordem (0: antes de os badges existirem). O tamanho da lista é o nível. */
export type BadgesGuardados = Partial<Record<IdBadge, number[]>>;

export interface Badge extends DefBadge {
  nivel: NivelBadge;
  /** quando cada nível já conquistado saiu (0: sem data) */
  quando: number[];
  /** o nível subiu há menos de dois dias */
  novo: boolean;
  /** a melhor marca */
  melhor: number;
  /** o que falta para o próximo nível: de 0 a 1, e por extenso ("29 de 30 dias seguidos") */
  progresso: number;
  texto: string;
}

const NOVO_MS = 2 * 86_400_000;
export const valorDoBadge = (b: Pick<DefBadge, "nota">, n: number) => (b.nota ? fmtNota(n) : Math.floor(n).toLocaleString("pt-BR"));

/** "30 dias seguidos", "1 exame", "8,00 na nota". */
export const medidaDoBadge = (b: Pick<DefBadge, "nota" | "unidade">, n: number) => `${valorDoBadge(b, n)} ${b.unidade[Math.floor(n) === 1 ? 0 : 1]}`;

export const lerBadges = (salvo: unknown): BadgesGuardados | null => {
  if (!salvo || typeof salvo !== "object") return null;
  const saida: BadgesGuardados = {};
  for (const { id } of BADGES) {
    const xs = (salvo as Record<string, unknown>)[id];
    if (Array.isArray(xs)) saida[id] = xs.filter((x): x is number => typeof x === "number" && x >= 0).slice(0, 5);
  }
  return saida;
};

/**
 * Os badges com o nível de cada um. `guardados` null é a primeira vez: o que já estava feito entra sem data. `mudou` traz
 * o que gravar, quando algum nível subiu.
 */
export function montarBadges(valores: ValoresBadges, guardados: BadgesGuardados | null, agora: number): { badges: Badge[]; mudou: BadgesGuardados | null } {
  const novos: BadgesGuardados = { ...guardados };
  let mudou = guardados === null;
  const badges = BADGES.map((b): Badge => {
    const v = valores[b.id];
    const melhor = typeof v === "number" ? v : Math.max(v.melhor, v.agora);
    // a nota é soma de centésimos: a folga evita que 7,999999 não chegue ao 8
    const alcancado = b.metas.filter((m) => melhor + 1e-6 >= m).length;
    const quando = [...(guardados?.[b.id] ?? [])];
    while (quando.length < alcancado) {
      quando.push(guardados === null ? 0 : agora);
      mudou = true;
    }
    if (quando.length) novos[b.id] = quando;
    const nivel = quando.length as NivelBadge;
    const meta: number | undefined = (b.metas as readonly number[])[nivel];
    const corrente = typeof v === "number" ? v : v.agora;
    const ultimo = quando.at(-1) ?? 0;
    return {
      ...b,
      nivel,
      quando,
      novo: ultimo > 0 && agora - ultimo < NOVO_MS,
      melhor,
      progresso: meta === undefined ? 1 : Math.min(1, Math.max(0, corrente / meta)),
      texto: meta === undefined ? `${medidaDoBadge(b, melhor)}: nível máximo` : `${valorDoBadge(b, Math.min(corrente, meta))} de ${medidaDoBadge(b, meta)}`,
    };
  });
  return { badges, mudou: mudou ? novos : null };
}

/** O mais perto do próximo nível (null com tudo no máximo, ou sem nada começado). */
export function maisPerto(badges: readonly Badge[]): Badge | null {
  return [...badges].filter((b) => b.nivel < 5 && b.progresso > 0).sort((a, b) => b.progresso - a.progresso)[0] ?? null;
}
