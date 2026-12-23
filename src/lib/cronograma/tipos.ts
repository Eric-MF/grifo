// O plano de estudos do Cronograma (/cronograma/). O conteúdo (peças, leituras, exames, vídeos) vem pronto do build
// (src/content/cronograma.ts); a configuração e as atividades ficam só no navegador (estado.ts).
import type { DadosDiagnostico, LeiEstat } from "@/lib/estatisticas/tipos";
import type { TemaPeca } from "@/lib/estatisticas/temas";
import type { CronogramaConteudo } from "@/content/schema";

export type Material = "video" | "lei" | "peca" | "questoes" | "simulado" | "revisao";
export const MATERIAIS: { id: Material; nome: string; oque: string }[] = [
  { id: "video", nome: "Vídeos", oque: "os vídeos do canal do Grifo" },
  { id: "lei", nome: "Vade Mecum", oque: "os artigos de cada peça e de cada tema" },
  { id: "peca", nome: "Peças", oque: "a peça de um exame, no simulador" },
  { id: "questoes", nome: "Questões", oque: "o treino e as quatro discursivas de cada exame" },
  { id: "simulado", nome: "Simulados", oque: "a prova inteira, com 5 horas de relógio" },
  { id: "revisao", nome: "Revisão", oque: "o que você errou na semana" },
];
export const nomeMaterial = (t: Atividade["tipo"]) => (t === "livre" ? "Sua atividade" : ({ video: "Vídeo", lei: "Vade Mecum", peca: "Peça", questoes: "Questões", simulado: "Simulado", revisao: "Revisão" } as const)[t]);

export interface Link {
  texto: string;
  href: string;
}

export interface Atividade {
  /** o que a atividade é, sempre igual ("peca:44", "lei:tema:regime"): o recálculo reconhece por ele o que já foi feito */
  id: string;
  dia: string;
  tipo: Material | "livre";
  titulo: string;
  links: Link[];
  detalhe?: string;
  minutos: number;
  /** a peça (chave de content/pecas.yaml), que dá a cor */
  peca?: string;
  /** o exame do site que a atividade usa */
  exame?: string;
  /** a segunda vez do mesmo exame (2, 3…), quando os inéditos acabam */
  ciclo?: number;
  /** quantas questões do treino valem a atividade */
  meta?: number;
  /** o dia em que foi feita */
  feito?: string;
  /** a pessoa desmarcou o que o site marcou sozinho */
  desmarcada?: true;
  /** a pessoa pôs neste dia: o recálculo não mexe */
  fixa?: true;
}

export interface Config {
  /** o dia da 2ª fase e o número do exame (null = data escolhida à mão) */
  prova: string;
  exame: number | null;
  /** o primeiro dia de estudo */
  inicio: string;
  /** minutos por dia da semana, de segunda a domingo (0 = sem estudo) */
  minutos: number[];
  materiais: Record<Material, boolean>;
  /** as peças que entram */
  pecas: string[];
  /** dias de folga marcados à mão */
  folgas: string[];
}

export interface Cronograma {
  v: 1;
  config: Config;
  atividades: Atividade[];
  /** ids que a pessoa tirou do plano: o recálculo não os traz de volta */
  removidas: string[];
  /** o dia do último cálculo */
  calculadoEm: string;
}

export interface PecaCrono {
  tipo: string;
  nome: string;
  curto: string;
  fundamento: string;
  prazo: string;
  cabimento: string;
  /** a chance de cair no próximo exame, de 0 a 1 (src/lib/estatisticas/palpite.ts) */
  chance: number;
  vezes: number;
  ultima: string;
  leituras: Link[];
  /** as teses mais frequentes na tabela de pontos dela */
  teses: string[];
}
export interface ExameCrono {
  id: string;
  numero: number;
  numeral: string;
  data: string | null;
  fgv: boolean;
  peca: string;
  simulado: string | null;
  prova: string | null;
}
export interface TemaCrono {
  id: string;
  nome: string;
  leituras: Link[];
  assuntos: { id: string; nome: string; caiu: number }[];
}
export interface VideoCrono {
  id: string;
  titulo: string;
  href: string;
  minutos: number | null;
  peca: string | null;
}
export interface ArtigoCrono {
  rotulo: string;
  resumo: string;
  href: string | null;
  exames: number;
}
export interface DadosCronograma {
  /** o número de exames da FGV que entram nas contas de frequência */
  totalExames: number;
  calendario: CronogramaConteudo["exames"];
  passados: string[];
  pecas: PecaCrono[];
  /** do mais recente ao mais antigo, sem as reaplicações regionais */
  exames: ExameCrono[];
  temas: TemaCrono[];
  raras: { titulo: string; leituras: Link[] };
  videos: VideoCrono[];
  teses: { id: string; nome: string; grupo: string; exames: number }[];
  artigos: ArtigoCrono[];
  leis: LeiEstat[];
  diagnostico: DadosDiagnostico;
}

/** O que o site já sabe da pessoa, para o plano começar pelo que ela mais erra. */
export interface Perfil {
  /** 0 = domina a peça; 1 = não acerta nada; 0,5 sem dados */
  fraqueza: Record<string, number>;
  /** quanto vale estudar cada tema: o que mais cai e ela menos acerta */
  temas: Record<string, number>;
  /** as partes da peça, da que mais tira pontos para a que menos */
  partes: TemaPeca[];
  /** os exames que ela já fez no simulador */
  feitos: string[];
  /** o que o diagnóstico apontou, por extenso (vazio sem dados) */
  foco: string[];
}
