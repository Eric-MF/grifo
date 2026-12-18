// Contrato entre a plataforma de jogos (React) e cada jogo (canvas).
// Um jogo novo implementa GameModule; a plataforma fornece os serviços comuns
// (perguntas, anúncios, recordes, compartilhamento) e a interface ao redor.
import type { Categoria } from "@/quiz/types";
import type { DataFesta } from "./calendario";
import type { FormatoContador } from "./contadores";

interface PoderHud {
  id: string;
  nome: string;
  icone: string;
  restante: number; // 0..1
}
export interface PoderProprioHud {
  nome: string;
  icone: string;
  cor: string;
  /** carregando: enchendo a barra; pronto: cheio, pode ser usado; ativo: em efeito */
  estado: "carregando" | "pronto" | "ativo";
  /** 0..1: carga enquanto carrega, tempo restante enquanto ativo */
  barra: number;
  segundos: number;
}
export interface Hud {
  pontos: number;
  vidas: number;
  /** moedas coletadas nesta partida; o HUD mostra abreviado (3k) */
  moedas: number;
  /** cores da moeda do estilo atual (ouro e borda), para o ícone do contador */
  moeda?: [string, string];
  poderes: PoderHud[];
  /** poder próprio do personagem escolhido, sempre visível durante a partida */
  poderProprio?: PoderProprioHud;
  /** aviso passageiro (ex.: penalidade); some quando o jogo deixa de enviá-lo. `cor`: a de quem lançou o ataque */
  aviso?: { titulo: string; texto: string; cor?: string };
}
export interface Estatisticas {
  pontos: number;
  /** motivo da derrota quando não é a colisão comum: "sol" (Ícaro Liminar batendo no teto) */
  causa?: "sol";
  /** estatísticas próprias do jogo, mostradas no fim e no card */
  /** contagens extras do fim de jogo; `formato` abrevia moedas e XP como no resto do jogo (3k moedas, 1,2k XP) */
  extras?: { rotulo: string; valor: number; formato?: FormatoContador }[];
  /** XP e moedas ganhos na partida, somados ao progresso guardado do jogador */
  progresso?: { xp: number; moedas: number };
  perguntas: number;
  acertos: number;
  duracaoSeg: number;
}

/**
 * Condição que libera um item. Um item pode ter várias: basta uma.
 * Os contadores ficam em `grifo:conquistas` (globais, valem entre jogos e sessões).
 */
export type Regra =
  | { tipo: "categoria"; categoria: string; acertos: number }
  | { tipo: "sequencia"; acertos: number }
  | { tipo: "modo-escuro"; dias: number }
  | { tipo: "resposta-rapida"; ms: number }
  | { tipo: "pausa-longa"; ms: number }
  | { tipo: "foco"; ms: number }
  | { tipo: "artigos"; cliques: number }
  | { tipo: "tentativa-compra" }
  | { tipo: "todas-compras" }
  | { tipo: "horario"; de: number; ate: number }
  | { tipo: "moedas"; minimo: number; cobra: number }
  | { tipo: "ausencia"; dias: number; juros: number };

/** Item desbloqueável (estilo, personagem…). Sem `xp`, `custo` nem `regras`, está sempre liberado. */
export interface ItemJogo {
  id: string;
  nome: string;
  descricao: string;
  /** XP total para liberar; abaixo disso o item aparece como "???" */
  xp?: number;
  /** XP que liberava o item antes das `regras`: quem já tinha o XP continua com o item */
  xpLegado?: number;
  /** condições de desbloqueio (basta uma); o item só fica liberado quando uma delas for cumprida */
  regras?: Regra[];
  /** texto da condição, mostrado no lugar do nome enquanto o item está bloqueado */
  requisito?: string;
  /** secreto: não aparece no seletor enquanto está bloqueado; ao ser liberado aparece sem indicação */
  secreto?: boolean;
  /** só aparece no seletor quando todos os itens anteriores da lista estão liberados; antes disso, nem o "???" aparece */
  sequencial?: boolean;
  /** grupo do estilo no menu (feriados, estados…); os grupos só aparecem quando todos os estilos sem grupo estão liberados */
  grupo?: string;
  /** estilo datado: fora da semana do evento fica escondido, a não ser que já tenha sido comprado */
  janela?: DataFesta;
  /** fundo CSS da amostra de cor no seletor de estilos */
  amostra?: string;
  /** resumo de como foi conseguido (dica do personagem) */
  comoObter?: string;
  /** moedas para comprar; só vale para itens que não dependem de XP */
  custo?: number;
  /** desenho do item no seletor (ex.: personagem); devolve false se ainda falta carregar algo */
  desenhar?: (c: CanvasRenderingContext2D, estilo: string) => void;
  /** poder que o item traz; mostrado ao passar o mouse, só quando o item está liberado */
  poder?: { nome: string; descricao: string; icone: string; duracao: number };
}

/** Uma trilha de melhoria de um poder (ver flap-suitcase/melhorias.ts): textos do nível 0 ao máximo e o preço de cada nível. */
export interface TrilhaMelhoria {
  /** "duracao" | "forca" | "recarga" | "frequencia" | "efeito" | "visual" */
  id: string;
  nome: string;
  /** do nível 0 (sem melhoria) ao máximo: o que a trilha dá e o contrapeso ("" quando não há) */
  niveis: { ganho: string; contrapeso: string }[];
  /** preço do 1º nível em diante */
  precos: number[];
}
/** Poder que pode ser melhorado com moedas, como o menu mostra. */
export interface PoderMelhoravel {
  id: string;
  nome: string;
  descricao: string;
  icone: string;
  cor: string;
  /** dono do poder: só aparece no menu depois que esse personagem for liberado */
  personagem?: string;
  trilhas: TrilhaMelhoria[];
}
/**
 * Cores do estilo escolhido para o painel dos poderes combinar com ele: o tom do fundo, a borda, o destaque, o texto
 * sobre o destaque e o céu da prévia (de cima para baixo).
 */
export interface CoresMenu {
  fundo: string;
  borda: string;
  acento: string;
  texto: string;
  ceu: [string, string];
}

/** Um jogador da partida online, como o motor o desenha (transparente) e o segue depois de eliminado. */
export interface Fantasma {
  id: string;
  nome: string;
  personagem: string;
  cor: string;
  aliado: boolean;
  /** o voo dele na última mensagem; daí em diante, a posição é calculada com a mesma física (ver preverVoo) */
  voo: Voo;
  vivo: boolean;
  /** quando a última mensagem chegou (performance.now) */
  t: number;
}

/**
 * O voo de um jogador num instante, em unidades que valem em qualquer tela: a altura e as velocidades na fração da
 * altura do mundo (0 é o teto, 1 o chão) e o avanço em colunas. Com isto e o tempo, quem recebe calcula onde ele está.
 */
export interface Voo {
  /** progresso na pista (colunas) e colunas por segundo */
  p: number;
  vp: number;
  /** altura, velocidade vertical, gravidade e queda máxima (frações da altura do mundo, por segundo) */
  y: number;
  vy: number;
  g: number;
  vmax: number;
  /** o mundo dele está parado: pergunta, pausa ou antes da largada */
  parado: boolean;
}

/** O que o motor conta da partida online: o voo, se está vivo e os pontos (para o placar). */
export interface EstadoMulti {
  voo: Voo;
  vivo: boolean;
  pontos: number;
}

/** A resposta da pergunta de um poder no jogo online: acertou, e se mandou o poder como ataque (não o usa em si). */
export interface RespostaPoder {
  acertou: boolean;
  atacou?: boolean;
  /** a cor de quem atacou na sala (o ataque sai de você nela) */
  cor?: string;
}

/** Um ataque que chegou: o efeito, o nome do poder, quem o lançou (nome, id) e a cor dele na sala. */
export interface AtaqueRecebido {
  efeito: string;
  nome: string;
  de: string;
  deId: string;
  cor: string;
}

/** O controle da partida online, que a plataforma usa (ver src/games/multi). */
export interface ControleMulti {
  /** os outros jogadores, a cada mensagem que chega */
  fantasmas(f: Fantasma[]): void;
  /** mostra (ou esconde) os adversários transparentes */
  mostrarFantasmas(sim: boolean): void;
  /** um ataque recebido; devolve as moedas tomadas (Bloqueio de bens), para irem a quem atacou */
  ataque(a: AtaqueRecebido): number;
  /** fim da contagem: a partida começa, com a primeira batida de asas */
  largar(): void;
  /** depois de eliminado: segue o jogador `id` na pista (null: o primeiro que estiver vivo) */
  espectar(id: string | null): void;
  /** a partida acabou com o jogador vivo (venceu): conta como o fim de jogo */
  encerrar(): void;
}

export interface GameHostApi {
  /**
   * Pede uma pergunta ao jogador. Resolve com true se ele acertou. No jogo online, o poder com versão ofensiva pode
   * resolver com `{ acertou, atacou }`: atacou, o poder foi mandado a um oponente e não vale para quem acertou.
   */
  perguntar(motivo: {
    tipo: "poder" | "reviver";
    poderId?: string;
    poderNome?: string;
    poderIcone?: string;
    poderDescricao?: string;
    poderDuracao?: number;
    carrega?: boolean;
    /** só no jogo online: o poder é só de ataque (os orbes dos poderes que atrapalham os advogados) */
    soAtaque?: boolean;
  }): Promise<boolean | RespostaPoder>;
  /** só no jogo online: o estado do jogador, umas dez vezes por segundo */
  multi?(s: EstadoMulti): void;
  hud(h: Hud): void;
  /** Retângulo do ícone de moedas do HUD: as moedas sugadas voam até ele (ver flap-suitcase/sucao.ts) */
  alvoMoedas?(): DOMRect | null;
  /** Recorde guardado do nível atual (0 se não há): a linha do recorde marca quando a partida o passa */
  recorde?(): number;
  fimDeJogo(s: Estatisticas): void;
  estado(e: "menu" | "pronto" | "jogando" | "pausado" | "pergunta" | "fim" | "espectador"): void;
}

export interface GameOptions {
  estilo: string;
  nivel: 1 | 2 | 3;
  som: boolean;
  movimentoReduzido: boolean;
  /** usa o poder do personagem sozinho assim que a barra enche */
  autoPoder?: boolean;
  /** só em desenvolvimento (?debug=1): invulnerável e poder logo no início */
  debug?: boolean;
  personagem?: string;
  /** tipos de pergunta que entram no quiz do jogo */
  categorias?: Categoria[];
  /** modo automático das perguntas (o mesmo do treino): os tipos e os níveis sobem conforme o jogador acerta (padrão: ligado) */
  automatico?: boolean;
  /** níveis das melhorias de poder compradas, por `"<poder>:<trilha>"` (vêm do progresso) */
  melhorias?: Record<string, number>;
  /** partida online: a semente da pista (a mesma para todos); sem isto, o jogo é o de sempre */
  multi?: { semente: number; soAtaque?: boolean; vidas?: number } | null;
}

export interface GameInstance {
  iniciar(): void;
  pausar(): void;
  continuar(): void;
  usarPoderProprio(): void;
  /** moedas e XP ganhos fora do voo (o vídeo da pergunta): entram na partida, não no total */
  ganharMoedas?(moedas: number, xp?: number): void;
  /** só nos jogos com partida online */
  multi?: ControleMulti;
  configurar(o: Partial<GameOptions>): void;
  destruir(): void;
}

/** Ícones do HUD em imagem: vidas, pausa, som e tela cheia. */
export interface IconesHud {
  coracao: string;
  pausa: string;
  somLigado: string;
  somDesligado: string;
  telaCheia: string;
  /** moldura 9-slice dos painéis do menu */
  moldura: string;
}

export interface GameModule {
  criar(canvas: HTMLCanvasElement, host: GameHostApi, opcoes: GameOptions): GameInstance;
  estilos: ItemJogo[];
  /** grupos de estilos, na ordem do menu (ver ItemJogo.grupo) */
  gruposEstilos?: { id: string; nome: string }[];
  personagens?: ItemJogo[];
  /** "Como jogar": o texto que o botão de informações do menu abre (os poderes ficam na seção Poderes). */
  comoJogar?: { texto: string };
  /** Ícones do HUD por estilo (o tema Pixel usa a arte 8-bit). Sem isso, o HUD usa emojis. */
  iconesHud?: (estilo: string) => IconesHud | null;
  /** poderes que podem ser melhorados com moedas, na ordem do menu */
  poderes?: PoderMelhoravel[];
  /** cores do menu no estilo escolhido (o painel dos poderes usa) */
  coresMenu?: (estilo: string) => CoresMenu;
  /**
   * Prévia do poder no menu: o personagem no estilo escolhido, com o poder ligado e a aura no nível visual `nivelVisual`.
   * `t` é o tempo em segundos, para animar.
   */
  desenharPoder?: (c: CanvasRenderingContext2D, poder: string, nivelVisual: number, estilo: string, personagem: string, t: number) => void;
}
