// Em que parte da peça fica cada item da tabela de pontos e cada pergunta de "Por dentro da peça": é por aqui que o
// diagnóstico de "Meu desempenho" diz o que a pessoa acerta e o que ela esquece. Mais fino que as seções de
// desempenho.ts: separa o endereçamento do cabimento e a tese principal das subsidiárias. Só lê o texto do item (a tabela
// da FGV não traz essa divisão), então é aproximado; as regras foram conferidas nos itens dos exames do site
// (tests/estatisticas-temas.test.ts).
import type { GrupoPeca } from "../../content/schema.ts";

export type TemaPeca = "enderecamento" | "cabimento" | "prazo" | "preliminares" | "principal" | "subsidiarias" | "pedidos" | "fechamento";

export interface InfoTema {
  id: TemaPeca;
  nome: string;
  /** no meio da frase, com o "de": "acerta 90% dos endereçamentos" */
  de: string;
  /** o que entra na parte, em poucas palavras */
  oque: string;
  /** o que fazer para não esquecer */
  dica: string;
}

export const TEMAS_PECA: InfoTema[] = [
  {
    id: "enderecamento",
    nome: "Endereçamento",
    de: "dos endereçamentos",
    oque: "o juiz ou o tribunal a quem a peça é dirigida",
    dica: "Copie a vara e a comarca do enunciado. No recurso, são dois: a interposição ao juiz e as razões ao tribunal.",
  },
  {
    id: "cabimento",
    nome: "Cabimento e fundamento da peça",
    de: "dos fundamentos da peça",
    oque: "o artigo que autoriza a peça e o pedido de retratação ou de juntada",
    dica: "Logo depois do endereçamento, escreva o nome da peça e o artigo que a autoriza, com o inciso.",
  },
  {
    id: "prazo",
    nome: "Prazo e tempestividade",
    de: "dos prazos",
    oque: "o prazo da peça e o último dia para protocolar",
    dica: "Se o enunciado traz a data da intimação, a FGV quer o último dia do prazo: conte e ponha a data no fim.",
  },
  {
    id: "preliminares",
    nome: "Preliminares",
    de: "das preliminares",
    oque: "nulidades, incompetência, inépcia, prova ilícita e extinção da punibilidade",
    dica: "Antes do mérito, passe a lista: competência, denúncia, citação, defesa, prova e prescrição.",
  },
  {
    id: "principal",
    nome: "Tese principal de mérito",
    de: "das teses principais",
    oque: "o que leva à absolvição ou ao resultado que a peça busca",
    dica: "Dê o nome técnico da tese, ligue-a ao fato do enunciado e feche com o artigo.",
  },
  {
    id: "subsidiarias",
    nome: "Teses subsidiárias",
    de: "das teses subsidiárias",
    oque: "desclassificação, qualificadoras, atenuantes, pena, regime e substituição",
    dica: "Depois da tese principal, percorra a pena: crime menos grave, qualificadora, pena-base, agravantes e atenuantes, causas de diminuição, regime e substituição.",
  },
  {
    id: "pedidos",
    nome: "Pedidos",
    de: "dos pedidos",
    oque: "um pedido para cada tese, com o artigo",
    dica: "Cada tese escrita pede uma linha nos pedidos. Confira uma a uma antes de fechar.",
  },
  {
    id: "fechamento",
    nome: "Fechamento",
    de: "dos fechamentos",
    oque: "local, data, advogado e OAB",
    dica: "Vale ponto certo: “Local, data. Advogado, OAB”, sem inventar nome nem número.",
  },
];
export const infoTema = (id: TemaPeca): InfoTema => TEMAS_PECA.find((t) => t.id === id)!;

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const PRELIMINAR = /\bnulidade|\bnul[oa]s?\b|\banula|incompet|inepc|inepta|cerceamento|extincao da punibilidade|extint[ao] a punibilidade|prescri[cç]|decaden|perempc|ilicitude d[ao]s? (prova|busca|intercep|apreens)|provas? ilicit|ilegitimidade|coisa julgada|litispendencia|ausencia de (representacao|justa causa|exame)|justa causa|violacao (ao|do) (principio|contraditorio|direito)/;
const PRINCIPAL =
  /absolvi|absolver|atipic|inexigibilidade|legitima defesa|estado de necessidade|estrito cumprimento|exercicio regular|erro de (tipo|proibicao)|excludente|insignific|bagatela|crime impossivel|insuficien|falta de prova|ausencia de (dolo|prova|culpa|tipicidade|nexo)|in dubio|negativa de autoria|desistencia voluntaria|arrependimento eficaz|coacao|consentimento|impronun|presuncao de inocencia/;
const SUBSIDIARIA =
  /desclassific|afasta(r|mento|do|da|ndo)?\b|qualificadora|majorante|minorante|causa(s)? (especial )?de (aumento|diminuicao)|privilegi|tentativa|tentad[oa]|atenuante|agravante|pena[- ]base|regime|substitui|restritiva|sursis|suspensao condicional da pena|continuidade delitiva|crime continuado|concurso (formal|material)|reinciden|dosimetria|reducao d[ae] pena|diminuicao d[ae] pena|minimo legal|bis in idem|menor importancia|arrependimento posterior|pena minima|detracao|antecedentes|confissao|menoridade|crime unico|absor[cvb]|consunc/;

const onde = (re: RegExp, d: string) => {
  const m = re.exec(d);
  return m ? m.index : Infinity;
};

/** Tese principal ou subsidiária: vale a que o texto diz primeiro; "subsidiariamente" decide. Só a defesa e os recursos têm subsidiárias de pena. */
function daTese(d: string, grupo: GrupoPeca | undefined): "principal" | "subsidiarias" {
  if (/subsidiari|eventualidade/.test(d.slice(0, 160))) return "subsidiarias";
  if (grupo && grupo !== "defesa" && grupo !== "recurso" && grupo !== "autonoma") return "principal";
  return onde(SUBSIDIARIA, d) < onde(PRINCIPAL, d) ? "subsidiarias" : "principal";
}

/** O grupo da peça pelo título da parte ("Peça: Contrarrazões de Apelação"), nas peças que não têm teses de pena. */
export function grupoDoTitulo(titulo: string): GrupoPeca | undefined {
  const t = semAcento(titulo);
  if (/contrarraz/.test(t)) return "contrarrazoes";
  if (/agravo (em|de) execu/.test(t)) return "execucao";
  if (/queixa/.test(t)) return "acusacao";
  if (/relaxamento|liberdade provisoria|revogacao/.test(t)) return "prisao";
  return undefined;
}

/** A parte da peça em que fica um item da tabela de pontos (`grupo`: o da peça, em content/pecas.yaml). */
export function temaDoItem(secao: string | undefined, descricao: string, grupo?: GrupoPeca): TemaPeca {
  const s = semAcento(secao ?? "");
  const d = semAcento(descricao).replace(/^\s*(item\s*)?[\d.]+\s*[-–).:]*\s*/, "").trim();
  if (/^(fechamento|local\b|estrutura|assinatura)|local, data|data, local|advogado,? (e )?oab/.test(d)) return "fechamento";
  if (/^(indicacao d[ao] )?(prazo|data\b|tempestiv|ultimo dia)|^\d{1,2}\/\d{1,2}|^\d{1,2}[º°]? de [a-z]+ de \d{4}/.test(d) || /^(prazo|tempestividade):?$/.test(s)) return "prazo";
  if (/enderec(amento|ad[ao])|dirigid[ao]s? a|encaminhad[ao]s? a/.test(d.slice(0, 90)) || (/^enderec/.test(s) && !/fundament|cabimento|art\./.test(d.slice(0, 60)))) return "enderecamento";
  if (/fundamento legal|fundamentacao legal|^(demonstracao do )?cabimento d[ao] (recurso|peca)|^fundamento\b|dispositivos? lega(l|is) que|peticao de juntada|retratacao|^interposicao|qualificacao d[ao] querela/.test(d.slice(0, 90)) || /cabimento|interposi|juntada/.test(s)) return "cabimento";
  if (/pedido/.test(s) || /^(pedido|requer|conhecimento|provimento|rol de testemunhas)/.test(d)) return "pedidos";
  if (/fechamento|estrutura/.test(s)) return "fechamento";
  if (/prelimin/.test(s) || /^prelimin/.test(d)) return "preliminares";
  if (!/merito/.test(s) && onde(PRELIMINAR, d) < Math.min(onde(PRINCIPAL, d), onde(SUBSIDIARIA, d))) return "preliminares";
  return daTese(d, grupo);
}

/** A parte da peça de uma pergunta de "Por dentro da peça" (a seção é a de content/perguntas/discursivas). */
export function temaDaPergunta(secao: string | undefined, tese: string, pergunta: string, grupo?: GrupoPeca): TemaPeca {
  if (secao === "enderecamento" || secao === "preliminar" || secao === "pedido") return secao === "preliminar" ? "preliminares" : secao === "pedido" ? "pedidos" : "enderecamento";
  const t = semAcento(tese);
  if (onde(PRELIMINAR, t) < Math.min(onde(PRINCIPAL, t), onde(SUBSIDIARIA, t))) return "preliminares";
  return daTese(`${/subsidi/.test(semAcento(pergunta)) ? "subsidiariamente: " : ""}${t}`, grupo);
}
