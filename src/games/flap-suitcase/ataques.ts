// Ataques do jogo online. Cada poder geral ganha uma versão ofensiva: quem acerta a pergunta escolhe usar o poder em si
// ou mandar o ataque a um oponente. E há poderes só de ataque, com o que atrapalha a vida do advogado: só aparecem nos
// orbes das partidas online, e acertar a pergunta manda o ataque (não há versão para si).

import { PODERES, type IdPoder, type Poder } from "./powers";

/** O que o ataque faz na tela de quem o recebe. */
export type EfeitoAtaque =
  | "crescer" // o personagem cresce (e o vão abre um pouco, para ainda dar para passar)
  | "acelerar" // o mundo corre mais rápido
  | "missil" // um míssil cruza a tela na altura do alvo
  | "piscar" // a tela apaga e volta (devagar, sem piscar rápido)
  | "homonimo" // uma cópia falsa do próprio personagem voa junto, e volta quando morre
  | "pesado" // a gravidade aumenta
  | "metade" // as colunas valem metade dos pontos
  | "moveis" // as colunas começam a subir e descer
  | "penhorar" // o alvo perde moedas da partida, que vão para quem atacou
  | "tirar-vida" // o alvo perde uma vida extra, se tiver
  | "custas" // o alvo perde moedas da partida, que somem
  | "ligacao" // uma ligação cobre metade da tela
  | "fraco" // as batidas de asas saem mais fracas
  | "rachar" // as próximas colunas vêm rachadas
  | "cancelar"; // os poderes ligados do alvo acabam

export interface Ataque {
  efeito: EfeitoAtaque;
  /** o nome que aparece para quem ataca e para o alvo */
  nome: string;
  /** o que acontece com o alvo, em uma frase */
  descricao: string;
  /** segundos; 0 = instantâneo */
  duracao: number;
}

/** Poder só de ataque: aparece nos orbes das partidas online. */
export interface PoderOfensivo extends Ataque {
  id: "anuidade" | "prazo-fatal" | "honorarios" | "pje" | "homonimo" | "custas" | "ligacao" | "embargos" | "emenda" | "carga";
  icone: string;
  cor: string;
}

export const PODERES_OFENSIVOS: PoderOfensivo[] = [
  { id: "anuidade", nome: "Anuidade da OAB", efeito: "crescer", descricao: "O alvo fica maior por 8 s; o vão abre um pouco, para ainda dar para passar.", duracao: 8, icone: "/poderes/anuidade.svg", cor: "#c0392b" },
  { id: "prazo-fatal", nome: "Prazo fatal", efeito: "acelerar", descricao: "O mundo do alvo corre mais rápido por 7 s.", duracao: 7, icone: "/poderes/prazo-fatal.svg", cor: "#e67e22" },
  { id: "honorarios", nome: "Honorários indeferidos", efeito: "missil", descricao: "Um míssil cruza a tela do alvo na altura em que ele estava.", duracao: 0, icone: "/poderes/honorarios.svg", cor: "#8e44ad" },
  { id: "pje", nome: "PJe fora do ar", efeito: "piscar", descricao: "A tela do alvo apaga e volta por 6 s.", duracao: 6, icone: "/poderes/pje.svg", cor: "#2980b9" },
  { id: "homonimo", nome: "Homônimo", efeito: "homonimo", descricao: "Uma cópia falsa do alvo voa acima ou abaixo dele por 10 s e volta logo depois de morrer.", duracao: 10, icone: "/poderes/homonimo.svg", cor: "#16a085" },
  { id: "custas", nome: "Custas processuais", efeito: "custas", descricao: "O alvo paga até 10 moedas da partida, que somem.", duracao: 0, icone: "/poderes/custas.svg", cor: "#b7950b" },
  { id: "ligacao", nome: "Cliente ligando", efeito: "ligacao", descricao: "Uma ligação do cliente cobre metade da tela do alvo por 6 s.", duracao: 6, icone: "/poderes/ligacao.svg", cor: "#27ae60" },
  { id: "embargos", nome: "Embargos protelatórios", efeito: "fraco", descricao: "As batidas de asas do alvo saem mais fracas por 7 s.", duracao: 7, icone: "/poderes/embargos.svg", cor: "#95a5a6" },
  { id: "emenda", nome: "Emenda à inicial", efeito: "rachar", descricao: "As próximas 3 colunas do alvo vêm rachadas: mais estreitas, e bater nelas traz penalidade.", duracao: 0, icone: "/poderes/emenda.svg", cor: "#d35400" },
  { id: "carga", nome: "Carga dos autos", efeito: "cancelar", descricao: "Os poderes ligados do alvo acabam na hora.", duracao: 0, icone: "/poderes/carga.svg", cor: "#5d6d7e" },
];

/**
 * A versão ofensiva de cada poder geral. Os poderes dos personagens continuam só para quem os tem: eles carregam na
 * barra, sem pergunta.
 */
export const ATAQUE_DO_PODER: Partial<Record<IdPoder, Ataque>> = {
  escudo: { efeito: "missil", nome: "Mandado de prisão", descricao: "Um míssil cruza a tela do alvo na altura em que ele estava.", duracao: 0 },
  ima: { efeito: "penhorar", nome: "Bloqueio de bens", descricao: "Toma até 8 moedas da partida do alvo para você.", duracao: 0 },
  lento: { efeito: "acelerar", nome: "Prazo pela metade", descricao: "O mundo do alvo corre mais rápido por 7 s.", duracao: 7 },
  mini: { efeito: "crescer", nome: "Lesividade", descricao: "O alvo fica maior por 8 s; o vão abre um pouco, para ainda dar para passar.", duracao: 8 },
  fantasma: { efeito: "homonimo", nome: "Falsa identidade", descricao: "Uma cópia falsa do alvo voa acima ou abaixo dele por 10 s e volta logo depois de morrer.", duracao: 10 },
  dobro: { efeito: "metade", nome: "Crime continuado", descricao: "As colunas do alvo valem metade dos pontos por 10 s.", duracao: 10 },
  leve: { efeito: "pesado", nome: "Asas de chumbo", descricao: "O alvo cai mais rápido por 7 s.", duracao: 7 },
  congelar: { efeito: "moveis", nome: "Recurso pendente", descricao: "As colunas do alvo sobem e descem por 8 s.", duracao: 8 },
  prescricao: { efeito: "piscar", nome: "Autos conclusos", descricao: "A tela do alvo apaga e volta por 6 s.", duracao: 6 },
  revisao: { efeito: "tirar-vida", nome: "Revisão pro societate", descricao: "O alvo perde uma vida extra, se tiver.", duracao: 0 },
};

export const poderOfensivoPorId = (id: string) => PODERES_OFENSIVOS.find((p) => p.id === id);

/**
 * Os poderes que um orbe pode trazer: os gerais (a Revisão Criminal só com `revisao`), o do personagem com peso dois
 * e, no jogo online, também os só de ataque. Na sala com "Só poderes de ataque", apenas estes.
 */
export function poderesDoOrbe(o: { personagem: string; revisao: boolean; online: boolean; soAtaque: boolean }): (Poder | PoderOfensivo)[] {
  if (o.online && o.soAtaque) return [...PODERES_OFENSIVOS];
  const geral = PODERES.filter((q) => !q.personagem && (q.id !== "revisao" || o.revisao));
  const proprio = PODERES.filter((q) => q.personagem === o.personagem);
  return [...geral, ...proprio, ...proprio, ...(o.online ? PODERES_OFENSIVOS : [])];
}

/** O ataque de um poder (geral ou só de ataque), ou undefined se ele não tem versão ofensiva. */
export function ataqueDe(id: string): Ataque | undefined {
  // Object.hasOwn: um id vindo da rede como "constructor" não acha nada herdado do objeto
  return poderOfensivoPorId(id) ?? (Object.hasOwn(ATAQUE_DO_PODER, id) ? ATAQUE_DO_PODER[id as IdPoder] : undefined);
}

/** Quanto dura cada efeito (segundos; 0 = instantâneo): o alvo usa isto, venha o ataque de que poder vier. */
export const DURACAO_EFEITO: Record<EfeitoAtaque, number> = {
  crescer: 8,
  acelerar: 7,
  missil: 0,
  piscar: 6,
  homonimo: 10,
  pesado: 7,
  metade: 10,
  moveis: 8,
  penhorar: 0,
  "tirar-vida": 0,
  custas: 0,
  ligacao: 6,
  fraco: 7,
  rachar: 0,
  cancelar: 0,
};

/** Quantas moedas as Custas processuais levam, no máximo, e quantas colunas a Emenda à inicial racha. */
export const MOEDAS_CUSTAS = 10;
export const COLUNAS_EMENDA = 3;

export const ehEfeitoAtaque = (x: string): x is EfeitoAtaque => Object.hasOwn(DURACAO_EFEITO, x);

/** Quantas moedas o Bloqueio de bens toma, no máximo. */
export const MOEDAS_PENHORA = 8;
