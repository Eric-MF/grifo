// As teses que a página de estatísticas procura nas tabelas de pontos da FGV. A busca é por palavras na descrição dos
// itens (sem acento, em minúsculas): "a tese aparece no padrão de resposta", e não uma classificação do gabarito.
import type { TeseInfo } from "./tipos.ts";

interface Tese extends TeseInfo {
  re: RegExp;
}

export const TESES: Tese[] = [
  // processo penal
  { id: "absolvicao", nome: "Absolvição", grupo: "processo", re: /absolvi[cç][aã]o|absolver|absolvid/ },
  { id: "nulidade", nome: "Nulidades", grupo: "processo", busca: "nulidade", re: /\bnulidade|\bnul[oa]s?\b|\banula[rc]/ },
  { id: "absolvicao-sumaria", nome: "Absolvição sumária", grupo: "processo", busca: '"absolvição sumária"', re: /absolvi[cç][aã]o sumaria/ },
  { id: "desclassificacao", nome: "Desclassificação", grupo: "processo", busca: "desclassificação", re: /desclassific/ },
  { id: "juri", nome: "Tribunal do Júri", grupo: "processo", busca: "júri", re: /\bjuri\b|pronuncia/ },
  { id: "impronuncia", nome: "Impronúncia", grupo: "processo", busca: "impronúncia", re: /impronun/ },
  { id: "prova-ilicita", nome: "Prova ilícita", grupo: "processo", busca: "ilícita", re: /provas? ilicit|ilicitude d[ao]s? prova|ilicitas? por deriva|frutos? da arvore|provas? derivada/ },
  { id: "incompetencia", nome: "Incompetência", grupo: "processo", busca: "incompetência", re: /incompet/ },
  { id: "inepcia", nome: "Inépcia da denúncia ou queixa", grupo: "processo", busca: "inépcia", re: /inepc|inepta/ },
  { id: "justa-causa", nome: "Falta de justa causa", grupo: "processo", busca: '"justa causa"', re: /justa causa/ },
  { id: "prisao", nome: "Prisão e liberdade", grupo: "processo", busca: "preventiva", re: /prisao preventiva|liberdade provisoria|relaxamento|recorrer em liberdade|revoga[cç][aã]o da pris/ },
  { id: "suspensao-processo", nome: "Suspensão condicional do processo", grupo: "processo", busca: '"suspensão condicional do processo"', re: /suspens[aã]o condicional do processo/ },
  { id: "transacao", nome: "Transação penal", grupo: "processo", busca: '"transação penal"', re: /transa[cç][aã]o penal/ },
  { id: "anpp", nome: "Acordo de não persecução penal", grupo: "processo", busca: '"não persecução"', re: /acordo de n[aã]o persecu/ },
  { id: "emendatio", nome: "Emendatio e mutatio libelli", grupo: "processo", busca: "emendatio", re: /emendatio|mutatio/ },
  // crime
  { id: "atipicidade", nome: "Atipicidade", grupo: "crime", busca: "atipicidade", re: /atipic/ },
  { id: "tentativa", nome: "Tentativa", grupo: "crime", busca: "tentativa", re: /\btentativa\b|\btentad[oa]\b/ },
  { id: "qualificadora", nome: "Qualificadoras e causas de aumento", grupo: "crime", busca: "qualificadora", re: /qualificadora|causa de aumento|majorante/ },
  { id: "erro", nome: "Erro de tipo ou de proibição", grupo: "crime", re: /erro de tipo|erro de proibi|erro sobre/ },
  { id: "legitima-defesa", nome: "Legítima defesa", grupo: "crime", busca: '"legítima defesa"', re: /legitima defesa/ },
  { id: "desistencia", nome: "Desistência e arrependimento", grupo: "crime", busca: '"desistência voluntária"', re: /desistencia voluntaria|arrependimento (eficaz|posterior)/ },
  { id: "concurso", nome: "Concurso de crimes", grupo: "crime", re: /crime continuado|continuidade delitiva|concurso formal|concurso material/ },
  { id: "privilegio", nome: "Privilégio", grupo: "crime", busca: "privilegiado", re: /privilegi/ },
  { id: "insignificancia", nome: "Insignificância", grupo: "crime", busca: "insignificância", re: /insignific|bagatela/ },
  { id: "estado-necessidade", nome: "Estado de necessidade", grupo: "crime", busca: '"estado de necessidade"', re: /estado de necessidade/ },
  { id: "crime-impossivel", nome: "Crime impossível", grupo: "crime", busca: '"crime impossível"', re: /crime impossivel/ },
  { id: "drogas", nome: "Lei de Drogas", grupo: "crime", busca: "tráfico", re: /trafico|lei de drogas|11\.?343/ },
  { id: "violencia-domestica", nome: "Violência doméstica", grupo: "crime", busca: '"violência doméstica"', re: /maria da penha|violencia domestica/ },
  // pena e punibilidade
  { id: "regime", nome: "Regime inicial", grupo: "pena", busca: '"regime inicial"', re: /regime (inicial|aberto|semiaberto|semi-aberto|fechado|mais brando)/ },
  { id: "atenuantes", nome: "Atenuantes", grupo: "pena", busca: "atenuante", re: /atenuante|confiss[aã]o espontanea|menor de 21/ },
  { id: "dosimetria", nome: "Pena-base e dosimetria", grupo: "pena", busca: "dosimetria", re: /pena[- ]base|dosimetria|circunstancias judiciais|\bart\.? 59\b/ },
  { id: "substituicao", nome: "Penas restritivas de direitos", grupo: "pena", re: /substitui[cç][aã]o da pena|restritivas? de direito/ },
  { id: "extincao", nome: "Extinção da punibilidade", grupo: "pena", busca: '"extinção da punibilidade"', re: /extin[cç][aã]o da punibilidade/ },
  { id: "reincidencia", nome: "Reincidência", grupo: "pena", busca: "reincidência", re: /reincid/ },
  { id: "sursis", nome: "Sursis", grupo: "pena", busca: "sursis", re: /suspens[aã]o condicional da pena|\bsursis\b/ },
  { id: "prescricao", nome: "Prescrição", grupo: "pena", busca: "prescrição", re: /prescri[cç]/ },
  { id: "decadencia", nome: "Decadência", grupo: "pena", busca: "decadência", re: /decaden/ },
  { id: "detracao", nome: "Detração", grupo: "pena", busca: "detração", re: /detra[cç]/ },
  // execução
  { id: "progressao", nome: "Progressão de regime", grupo: "execucao", busca: "progressão", re: /progress[aã]o/ },
  { id: "falta-grave", nome: "Falta grave", grupo: "execucao", busca: '"falta grave"', re: /falta grave/ },
  { id: "livramento", nome: "Livramento condicional", grupo: "execucao", busca: '"livramento condicional"', re: /livramento condicional/ },
  { id: "remicao", nome: "Remição", grupo: "execucao", busca: "remição", re: /remi[cç][aã]o/ },
];

export const NOMES_GRUPOS_TESE = { processo: "Processo penal", crime: "Crime", pena: "Pena e punibilidade", execucao: "Execução" } as const;

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** As teses que aparecem num texto (a descrição dos itens de uma parte da prova), na ordem de TESES. */
export function tesesNoTexto(texto: string): string[] {
  const t = semAcento(texto);
  return TESES.filter((x) => x.re.test(t)).map((x) => x.id);
}

/**
 * Assuntos que as questões cobram e que não são teses de peça: só o diagnóstico de "Meu desempenho" os usa (o ranking de
 * teses da aba dos exames continua com TESES).
 */
const OUTROS_ASSUNTOS: Tese[] = [
  { id: "recursos", nome: "Recurso cabível", grupo: "processo", re: /agravo (de|em) execu|recurso em sentido estrito|\brese\b|embargos|carta testemunh|recurso (ordinario|especial|extraordinario)|recurso cabivel|habeas corpus|revisao criminal|recurso de apelacao|^\W*(agravo|apelacao)\b/ },
  { id: "limites-recurso", nome: "Limites do recurso e reformatio in pejus", grupo: "processo", busca: "reformatio", re: /reformatio|sumula 160|supressao de instancia|limitado ao conteudo da apelacao|efeito (devolutivo|extensivo)|soberania dos veredictos/ },
  { id: "competencia", nome: "Competência", grupo: "processo", busca: "competência", re: /\bcompeten(te|cia)|\bcompete\b|justica (federal|estadual)|\bforo\b|juizado especial|turma recursal|sumula 611/ },
  { id: "citacao", nome: "Citação e intimação", grupo: "processo", busca: "citação", re: /\bcitad[oa]\b|\bcitacao\b|hora certa|por edital|\bintima(d|c)/ },
  { id: "defesa-ampla", nome: "Ampla defesa e ordem da instrução", grupo: "processo", busca: '"ampla defesa"', re: /ampla defesa|contraditorio|cerceamento|inversao|interrogatorio|testemunhas/ },
  { id: "acao-penal", nome: "Ação penal, queixa e representação", grupo: "processo", busca: "representação", re: /representacao|queixa|renuncia|perdao do ofendido|retratacao|acao penal|indivisibilidade|peremp|assistente d[eoa] (acusacao|ministerio)/ },
  { id: "prova", nome: "Prova e perícia", grupo: "processo", busca: "perícia", re: /pericia|exame de corpo de delito|materialidade|elementos? informativo|colabora(cao|dor)|infiltra|busca e apreens|intercepta|corrobora|inviolabilidade|falta de prova|insuficiencia (de prova|probatoria)|ausencia de prova|provas? suficiente|prova .{0,20}ilicit|ilicitude do (teste|meio)|prova contra si|indicios suficientes|reconhecimento realizado|formalidade legal do reconhecimento/ },
  { id: "erro-execucao", nome: "Erro na execução e sobre a pessoa", grupo: "crime", re: /aberratio|erro (na|de) execucao|erro quanto a pessoa/ },
  { id: "imputabilidade", nome: "Imputabilidade e embriaguez", grupo: "crime", busca: "embriaguez", re: /imputab|imputave|embriaguez|medida de seguranca|menor de 18|ato infracional/ },
  { id: "consuncao", nome: "Consunção e crime único", grupo: "crime", busca: "consunção", re: /consun|absor[vcb]|crime unico/ },
  { id: "pessoas", nome: "Concurso de pessoas", grupo: "crime", re: /participacao|participe|coautor|comunicabilidade|nao concorreu|acessoriedade|concurso de pessoas|associacao (criminosa|para o trafico)/ },
  { id: "nexo", nome: "Nexo causal, dolo e omissão", grupo: "crime", re: /garantidor|omissao|nexo (de )?causa|causalidade|superveniente|dolo|culpos[oa]/ },
  { id: "tempo", nome: "Lei penal no tempo", grupo: "crime", re: /irretroativ|retroag|lei posterior|novatio|lei (penal )?mais (grave|benef)|abolitio/ },
  { id: "culpabilidade", nome: "Coação e inexigibilidade", grupo: "crime", re: /coacao|inexigibilidade/ },
  { id: "escusa", nome: "Escusa absolutória e perdão judicial", grupo: "pena", busca: "escusa", re: /escusa absolutoria|perdao judicial/ },
  { id: "tipificacao", nome: "Qual é o crime", grupo: "crime", re: /(cometeu|praticou|respond\w+|configura\w*|crime|delito) .{0,45}(homicidio|estelionato|apropriacao|roubo|furto|peculato|concussao|corrupcao|favorecimento|receptacao|extorsao|ameaca|lesao corporal|art)/ },
];
export const ASSUNTOS: Tese[] = [...TESES, ...OUTROS_ASSUNTOS];

/** Palavras que só no diagnóstico contam para um assunto de TESES (lá, mudariam o ranking da aba dos exames). */
const TAMBEM: Record<string, RegExp> = {
  prisao: /prisao (temporaria|domiciliar|em flagrante|de \w+ nao)|preventiva|flagrante|fianca|custodia|medida cautelar/,
  dosimetria: /antecedentes|agravante|dia-multa|prestacao pecuniaria|bis in idem|aumento .{0,30}(minimo|fracao)/,
  "absolvicao-sumaria": /absolv\S+ sumariamente/,
  atipicidade: /ausente a tipicidade/,
};

/** Os assuntos de um item ou de uma tese. "Qual é o crime" é o que sobra: só vale quando nada mais específico apareceu. */
export function assuntosNoTexto(texto: string): string[] {
  // a observação da FGV ("a mera citação do artigo não pontua") não é assunto da questão
  const t = semAcento(texto).replace(/\bobs\.?:[\s\S]*$/, "");
  const ids = ASSUNTOS.filter((x) => x.re.test(t) || TAMBEM[x.id]?.test(t)).map((x) => x.id);
  // o caso particular leva o geral: a absolvição sumária não conta também como absolvição, nem a prova ilícita como prova
  const tirar = new Set<string>();
  if (ids.length > 1) {
    tirar.add("tipificacao");
    if (ids.some((i) => i !== "absolvicao" && i !== "tipificacao")) tirar.add("absolvicao");
    if (ids.some((i) => !["absolvicao", "tipificacao", "nexo"].includes(i))) tirar.add("nexo");
    if (ids.includes("incompetencia")) tirar.add("competencia");
    if (ids.includes("prova-ilicita")) tirar.add("prova");
    // "menor de 21 anos" na prescrição é o prazo pela metade, não a atenuante
    if (ids.includes("prescricao")) tirar.add("atenuantes");
  }
  return ids.filter((i) => !tirar.has(i));
}

export const infoTeses = (): TeseInfo[] => TESES.map(({ id, nome, grupo, busca }) => ({ id, nome, grupo, ...(busca ? { busca } : {}) }));
