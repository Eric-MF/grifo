// Engine do Flap Suitcase: física com passo fixo, canvas 2D, pool de partículas.
// Coordenadas lógicas: com a tela deitada, altura 640 e a largura acompanha a proporção da tela; em pé (tela estreita),
// a largura fica em 500 e a altura cresce.

import type { AtaqueRecebido, Fantasma, GameHostApi, GameInstance, GameOptions, Hud, Voo } from "../types";
import { Som } from "./audio";
import { PODERES, poderPorId, type Efeitos, type IdPoder, type Poder } from "./powers";
import { tirarAntisserrilhado } from "./pixel";
import { CHANCE_RACHADA, MULTIPLICADOR_XP, PENALIDADES, PERSONAGENS, type Personagem } from "./progressao";
import { ciclo, colunaGrega, type Clima, type Ctx, type Tema } from "./themes";
import { temaPorId } from "./catalogo";
import { desenharAsaSolta, desenharPersonagem } from "./personagens";
import { colunasDoPulso, PODERES_COM_PULSO } from "./pulso";
import { coresDaRacha, desenharColunaRachada, sementeRacha } from "./racha";
import { toques } from "../toques";
import { alvoRecolhimento, bordasRecolhidas, intersectaCirculo, molaRecolhimento, passoMola } from "./recolher";
import { fatorVelocidadeVidas } from "../contadores";
import { EFEITO, MOEDA, desenharQuadro, iconePoder, imagemPoder, pronta } from "./arte8bit";
import { avancarVoo, criarVoo, posicaoVoo, type VooMoeda } from "./sucao";
import { atingiuBatidas, registrarBatida } from "./teto";
import { desenharAvisoRecorde, desenharMarcaRecorde, DURACAO_AVISO, marcarRecorde, quebrouRecorde } from "./recorde";
import { passoSurpresa, progressoSurpresa, SURPRESA_INICIAL, type EstadoSurpresa } from "./surpresa";
import { auraAtras, auraFrente, coresAura } from "./aura";
import { COLUNAS_EMENDA, DURACAO_EFEITO, MOEDAS_CUSTAS, MOEDAS_PENHORA, PODERES_OFENSIVOS, ehEfeitoAtaque, poderesDoOrbe, type PoderOfensivo } from "./ataques";
import {
  RAIO_MISSIL,
  criarMissil,
  criarPista,
  desenharApagao,
  desenharLigacao,
  desenharMissil,
  desenharProjetil,
  etiqueta,
  opacidadeApagao,
  passoMissil,
  preverVoo,
  setaFora,
  type Missil,
  type Pista,
} from "./multi";
import {
  alcanceBatida,
  bilheteEmenda,
  bolhaEscudo,
  boleto,
  brilho,
  campoIma,
  colunaArquivada,
  contornoMini,
  desenharRajada,
  estrelasCoruja,
  fitaVermelha,
  geloNaColuna,
  guiaSimples,
  haloDourado,
  lupaRondando,
  pesosDeChumbo,
  pomodoro,
  rachadaInocente,
  relogioPrazo,
  relogioPressa,
  selo,
  setaMovel,
  setasAgravo,
  sonar,
  vaoEquilibrado,
  vinheta,
  type ColunaExec,
  type Rajada,
} from "./execucao";
import { desenharMecanica, desenharMomento, type Camada, type CenaMomento, type DadosMecanica, type Momento } from "./momentos";
import { TEXTOS_MOMENTO } from "./momentos-textos";
import { desenharMotivo, motivoDe, type Forma, type Motivo } from "./motivos";
import {
  balancoOrbe,
  chanceRachadaExtra,
  CHANCE_RENASCER,
  chancesLiberdade,
  empurraoPterossauro,
  chanceVidaNaRachada,
  duracaoPoder,
  fatorGravidade,
  fatorImpulso,
  fatorMundo,
  fatorXp,
  nivel as nivelDe,
  nivelVidasFrageis,
  pesoNoOrbe,
  PROTECAO_ESCUDO,
  protecaoVida,
  ressacaDe,
  segundosCarga,
  valorContra,
  valorEfeito,
  valorForca,
  valorMoedaInquerito,
  type IdTrilha,
  type Niveis,
} from "./melhorias";

/** A altura lógica com a tela deitada, e a mínima. */
const ALTURA = 640;
/** A largura lógica mínima: com a tela em pé, ela fica nesta e a altura cresce (o mundo fica mais alto, não mais estreito). */
const LARGURA_MIN = 500;
const CHAO = 40;
const PASSO = 1 / 120;
const GRAVIDADE = 1450;
const IMPULSO = -410;
// Asas de Ouro (guiar): rigidez da mola até o vão, força máxima, amortecimento e queda máxima
const GUIA_RIGIDEZ = 40;
const GUIA_FORCA = 4000;
const GUIA_AMORTECIMENTO = 6;
const QUEDA_LEVE = 1100;
const LARG_COL = 74;
const ESPACO = 250;
const RAIO = 15;
// Batida de asas (Ícaro e Prescritodáctilo): raio do círculo invisível em volta do pássaro, 8 vezes o raio dele
const RAIO_BATIDA = 8 * RAIO;
// limite do recuo de uma parte da coluna, com folga para o quique da mola
const RECUO_MAX = 2 * RAIO_BATIDA;
// jogo online: a distância do personagem à primeira coluna, igual em qualquer tela (cabe nas telas largas)
const DISTANCIA_LARGADA = 1150;
// moedas sugadas ao contador (sucao.ts): no máximo este número de voos ao mesmo tempo
const LIMITE_VOOS = 40;

interface Pilar {
  x: number;
  /** a posição da coluna na pista (0, 1, 2…): no jogo online, tudo o que ela sorteia vem daqui */
  k: number;
  vao: number; // centro do vão
  abertura: number;
  variante: number;
  quebradaCima: boolean;
  quebradaBaixo: boolean;
  mov: number; // amplitude do movimento vertical (0 = parado)
  /** centro do vão quando a coluna surgiu (os Vãos alinhados do Equilíbrio puxam o vão para o meio e depois o devolvem) */
  vao0: number;
  fase: number;
  passou: boolean;
  /** coluna rachada: passagem mais estreita; bater nela aplica uma penalidade, sem perder a partida */
  rachada: boolean;
  penalizada: boolean;
  /** arquivada pelo poder: existe só para manter o espaçamento; não pontua, não colide e não aparece */
  arquivado?: boolean;
  /** as Garras pediram esta coluna antes de ela aparecer: quebra quando entra na tela */
  garras?: boolean;
  /** Emenda à inicial (ataque): rachada por ele; a cor de quem lançou, para o bilhete na coluna */
  marca?: string;
  /** quanto a coluna está recolhida (0 inteira, 1 fora da tela e sem colisão), ver recolher.ts */
  recolhido: number;
  /** velocidade do recolhimento do galope (a mola de recolher.ts) */
  velRecolhido: number;
  /** a batida de asas empurrou a parte de cima (ou de baixo) da coluna para fora do círculo do pássaro: o recuo fica */
  deslocTopo: number;
  deslocBase: number;
  /** velocidade e alvo desses recuos: a mola leva cada um ao alvo, com um quique */
  velTopo: number;
  velBase: number;
  alvoTopo: number;
  alvoBase: number;
}
interface Moeda { x: number; y: number; pega: boolean; fase: number; vista?: boolean }
/** `amp`: balanço do orbe em px (a Frequência das melhorias faz o orbe balançar mais), em volta de `y0` */
interface Orbe { x: number; y: number; y0: number; amp: number; fase: number; poder: Poder | PoderOfensivo; pego: boolean }
/** Poder só de ataque (jogo online): não tem versão para si. */
const ehOfensivo = (p: Poder | PoderOfensivo): p is PoderOfensivo => "efeito" in p;
/** `motivo`: partícula desenhada com o símbolo do poder (o rastro e a explosão do Visual das melhorias, ver motivos.ts) */
interface Part { x: number; y: number; vx: number; vy: number; vida: number; max: number; cor: string; tam: number; tipo: 0 | 1 | 2; motivo?: Forma; detalhe?: string }
interface Gota { x: number; y: number; v: number; s: number; r: number }

const artes = new Map<string, HTMLImageElement>();
function arteDoPoder(id: string): HTMLImageElement {
  let img = artes.get(id);
  if (!img) {
    img = new Image();
    img.src = `/poderes/${id}.svg`;
    artes.set(id, img);
  }
  return img;
}

const achaPersonagem = (id?: string) => PERSONAGENS.find((p) => p.id === id) ?? PERSONAGENS[0];

/** Coluna rachada: a pedra fratura perto da passagem (racha.ts); a semente vem de dados fixos do pilar. */
function desenharRacha(c: Ctx, desenhar: () => void, len: number, q: Pilar, metade: "cima" | "baixo", tema: Tema) {
  desenharColunaRachada(c, desenhar, LARG_COL, len, sementeRacha(q.variante, q.vao, metade), coresDaRacha(tema.paleta.coluna), metade);
}

export function criarJogo(canvas: HTMLCanvasElement, host: GameHostApi, opcoes: GameOptions): GameInstance {
  const ctx = canvas.getContext("2d")!;
  let tema: Tema = temaPorId(opcoes.estilo);
  let nivel = opcoes.nivel;
  let reduzido = opcoes.movimentoReduzido;
  let autoPoder = opcoes.autoPoder ?? true;
  const som = new Som();
  som.ligado = opcoes.som;
  som.onda = tema.onda;
  som.base = tema.somBase;

  let low: HTMLCanvasElement | null = null;
  let lowCtx: Ctx | null = null;
  let bloco = 1; // pixel de tela por pixel do buffer baixo: inteiro, para a arte não ficar irregular

  // ---------------- estado ----------------
  let W = 800;
  let H = ALTURA;
  let escala = 1;
  let estado: "pronto" | "jogando" | "pergunta" | "pausado" | "morrendo" | "fim" | "espectador" = "pronto";
  let estadoAntesPausa: "pronto" | "jogando" = "pronto";
  const jog = { x: 0, y: H / 2, vy: 0, fase: 0, graca: 0 };
  let pilares: Pilar[] = [];
  let moedas: Moeda[] = [];
  // moedas sugadas ao contador (sucao.ts): só entram no HUD quando chegam
  let voos: VooMoeda[] = [];
  let orbes: Orbe[] = [];
  const parts: Part[] = [];
  const gotas: Gota[] = [];
  const estrelas: [number, number, number][] = [];
  let ativos = new Map<string, number>();
  // melhorias de poder compradas (melhorias.ts) e o que elas ligam fora de `ativos`, sem aparecer no HUD:
  // `temporarios` (Qualificadora, Das cinzas, Penhora on-line, o lento da Praga) e as `ressacas`, os contrapesos que
  // vêm depois que o poder acaba
  let melhorias: Niveis = opcoes.melhorias ?? {};
  let temporarios = new Map<string, number>();
  let ressacas = new Map<string, { valor: number; resto: number }>();
  let colunasArquivar = 0;
  // quantas das próximas colunas a surgir as Garras ainda vão quebrar (as que não estavam na tela quando o poder veio)
  let colunasGarras = 0;
  // só para os testes (window.__flap.estado): quantas colunas os poderes quebraram na partida
  let nQuebradas = 0;
  let semRachadasAte = 0;
  let atrasoColuna = 0;
  let proximaRachada = 0;
  let proximaMovel = 0;
  let rastroT = 0;
  // momentos do Visual (momentos.ts): o que aparece no instante que marca cada poder. `alvo`: a coluna que ele acompanha
  // (com `vao`, também o centro e a abertura do vão); `mundo`: fica no lugar, e o mundo corre; `seguir`: acompanha a
  // altura do personagem
  let momentos: (Momento & { alvo?: Pilar; vao?: boolean; mundo?: boolean; seguir?: boolean })[] = [];
  // os poderes que já tiveram um momento desde que foram usados: a aparição do nível 5 vem só no primeiro
  let comMomento = new Set<string>();
  let ecoT = 0;
  // de quem é o ímã ligado: do Vade Mecum ou do Tesouro (o Visual de cada um desenha as linhas dele)
  let imaDe: IdPoder = "ima";
  // as colunas que já tiveram o momento de cada tipo (atravessada, arquivada, recolhida pelo galope)
  let colunasComMomento = new WeakMap<Pilar, Set<string>>();
  let carga = 0;
  let vidas = 0;
  // as vidas extras com que a partida online começa (a sala escolhe): elas não aceleram o mundo nem tiram a Revisão
  let vidasDaSala = 0;
  let pontos = 0;
  let nPilares = 0;
  let nMoedas = 0;
  let nPerguntas = 0;
  let xpRun = 0;
  // recorde guardado deste nível (lido ao começar a partida) e a posição (x) em que a partida o passou
  let recordeAtual = 0;
  let marcaRecordeX: number | null = null;
  let avisoRecordeT = 0;
  let personagem: Personagem = achaPersonagem(opcoes.personagem);
  let aviso: Hud["aviso"];
  let avisoAte = 0;
  let nAcertos = 0;
  let proxOrbe = 6;
  let reviverOferecido = false;
  let tempo = 0;
  let inicioSeg = 0;
  let off = 0; // deslocamento do mundo (parallax)
  let tod = 1;
  let todAlvo = 1;
  let clima: Clima = "limpo";
  let segmento = 0;
  let flash = 0;
  let proxRaio = 5;
  let tremor = 0;
  // Só para testes automáticos (window.__flap, em ?debug=1): colisões e orbes podem ser desligados.
  let invulneravel = true;
  let orbesLigados = true;
  let nPenalidades = 0;
  let morteT = 0;
  // Ícaro Liminar: instantes (segundos de jogo) das batidas de cabeça no teto, e se as asas já se soltaram
  let batidasTeto: number[] = [];
  let relogioJogo = 0;
  // surpresa (easter egg) do estilo: quando aparece e por quanto tempo (ver surpresa.ts)
  let surpresa: EstadoSurpresa = SURPRESA_INICIAL;
  let semAsas = false;
  // asas soltas do Ícaro: caem à metade da velocidade do pássaro (ver morrerPeloSol)
  let asasSoltas: { x: number; y: number; vy: number; ang: number; va: number; esc: number; atras: boolean }[] = [];
  // efeitos em quadros (faísca, destroço, explosão) do tema Pixel
  let efeitos8: { tipo: keyof typeof EFEITO; x: number; y: number; t0: number }[] = [];
  const efeito8 = (tipo: keyof typeof EFEITO, x: number, y: number) => {
    if (tema.id === "pixel") efeitos8.push({ tipo, x, y, t0: tempo });
  };
  let hudT = 0;
  let raf = 0;
  let ultimo = 0;
  let acum = 0;
  // só em ?debug=1: para o mundo (o desenho continua), para capturas de tela
  let paradoDebug = false;
  let destruido = false;

  // ---------------- partida online ----------------
  // a pista (igual para todos), o progresso nela (em colunas) e os outros jogadores
  let multiOpc = opcoes.multi ?? null;
  let pista: Pista | null = null;
  let geradas = 0;
  let prog = 0;
  let fantasmas: Fantasma[] = [];
  let verFantasmas = true;
  // a partida só começa no fim da contagem (largar)
  let aguardandoLargada = false;
  // depois de eliminado: quem é seguido (null: o primeiro vivo)
  let espectando: string | null = null;
  let seguidoY = 0;
  // o último voo contado aos outros e quando: eles calculam a posição a partir dele (preverVoo); só se manda de novo
  // quando a conta deixa de valer (ver contarAosOutros)
  let vooContado: Voo | null = null;
  let vooContadoT = 0;
  // o relógio do jogo (relogioJogo) quando o voo foi contado: a conferência usa o tempo simulado, não o do relógio da
  // parede (os passos de 1/120 s e os quadros não batem com ele, e 8 ms caindo rápido já são 6 px)
  let vooContadoJogo = 0;
  let vivoContado = true;
  // quando chega uma mensagem nova, a diferença entre onde o adversário estava desenhado e a conta nova some em 0,15 s
  let suavizar = new Map<string, { dy: number; dp: number; t: number }>();
  // só para medir (window.__flap.estado().envios): por que cada voo foi mandado
  const envios = { batida: 0, estado: 0, vida: 0, altura: 0, pista: 0 };
  // ataques recebidos que duram (efeito → segundos) e os que têm desenho próprio
  let golpes = new Map<string, number>();
  let nomeGolpe = new Map<string, string>();
  // a cor de quem lançou cada ataque que dura, e os ataques ainda voando até você
  let corGolpe = new Map<string, string>();
  let projeteis: { x0: number; y0: number; t: number; dur: number; a: AtaqueRecebido; tomadas: number }[] = [];
  let misseis: Missil[] = [];
  let apagaoT = 0;
  let copia: { y: number; vy: number; fase: number; lado: 1 | -1; volta: number } | null = null;
  let ampMoveis = 0;
  let fracMetade = 0;
  // Emenda à inicial (ataque): quantas das próximas colunas ainda vêm rachadas; Cliente ligando: de que lado e há quanto tempo
  let rachasPendentes = 0;
  let ladoLigacao: 1 | -1 = -1;
  let ligacaoT = 0;
  let corEmenda = "#ffffff";

  // ---------------- a execução dos poderes (execucao.ts) ----------------
  // as rajadas de cada instante; as alturas recentes (os ecos da Absolvição Sumária); o relógio dos enfeites que saem
  // enquanto o poder dura (penas, faíscas, cera); e quanto cada poder ligado durava ao ligar (o arco do tempo que falta)
  let rajadas: Rajada[] = [];
  let ecosAbsolvicao: number[] = [];
  let amostraAbsolvicao = 0;
  let enfeiteT = 0;
  const duracaoLigada = new Map<string, { tot: number; ult: number }>();

  const efeitos = (): Efeitos => ({
    escudo: ativos.has("escudo"),
    ima: ativos.has("ima") || ativos.has("eco"),
    lento: ativos.has("lento"),
    mini: ativos.has("mini"),
    fantasma: ativos.has("fantasma"),
    dobro: ativos.has("dobro"),
    leve: ativos.has("leve"),
    congelar: ativos.has("congelar"),
    equilibrio: ativos.has("equilibrio"),
    presuncao: ativos.has("presuncao"),
    dosimetria: ativos.has("dosimetria"),
    galope: ativos.has("galope"),
    eco: ativos.has("eco"),
    sabedoria: ativos.has("sabedoria"),
    pterossauro: ativos.has("pterossauro"),
    foco: ativos.has("foco"),
    agravo: ativos.has("agravo"),
  });

  // ---------------- melhorias ----------------
  const nv = (id: string, trilha: IdTrilha) => nivelDe(melhorias, id, trilha);
  const ef = (id: string) => valorEfeito(melhorias, id);
  const fo = (id: string) => valorForca(melhorias, id);
  const contra = (id: string, tipo: Parameters<typeof valorContra>[1]) => valorContra(id, tipo, melhorias);
  const ressaca = (tipo: string) => ressacas.get(tipo)?.valor ?? 0;
  /** Poderes ligados para os contrapesos "enquanto dura": os de `ativos` e a Tipificação durante a Qualificadora. */
  const ligados = () => (temporarios.has("qualificadora") ? [...ativos.keys(), "tipificacao"] : [...ativos.keys()]);
  /** O contrapeso que vem depois que o poder acaba (ressaca), se a melhoria tiver um. */
  function aplicarRessaca(id: string) {
    const r = ressacaDe(id, melhorias);
    if (r) ressacas.set(r.tipo, { valor: r.valor, resto: r.segundos });
  }
  /** Atravessa as colunas: Absolvição Sumária, ou Das cinzas (Renascer) logo depois de perder uma vida. */
  const atravessa = (e: Efeitos) => e.fantasma || temporarios.has("cinzas");
  /** Poder ligado com a aura (trilha Visual) mais alta; no empate, o do personagem. */
  function auraAtiva(): { id: string; nivel: number; cores: string[]; motivo: Motivo } | null {
    const proprio = poderDoPersonagem()?.id;
    let melhor: { id: string; nivel: number } | null = null;
    // os poderes ligados e os instantâneos usados há pouco (a aura deles fica uns segundos, ver ativar)
    const comAura = [...ativos.keys(), ...[...temporarios.keys()].filter((k) => k.startsWith("aura:")).map((k) => k.slice(5))];
    for (const id of comAura) {
      const n = nv(id, "visual");
      if (n > 0 && (!melhor || n > melhor.nivel || (n === melhor.nivel && id === proprio))) melhor = { id, nivel: n };
    }
    if (!melhor) return null;
    const motivo = motivoDe(melhor.id);
    return { ...melhor, cores: coresAura(motivo.cores[0], tema), motivo };
  }
  /** Cria o momento do poder `id` em (x, y), se o Visual dele estiver comprado (e o movimento não estiver reduzido). */
  function momento(id: IdPoder, x: number, y: number, extra: Partial<(typeof momentos)[number]> = {}) {
    const nivel = nv(id, "visual");
    if (nivel < 1 || reduzido) return;
    if (momentos.length > 40) momentos.shift();
    const principal = !comMomento.has(id);
    comMomento.add(id);
    // os do personagem acompanham a altura dele; as ondas do grito e do sonar e o raio do chifre ficam onde saíram
    const seguir = TEXTOS_MOMENTO[id].ancora === "jogador" && id !== "voo" && id !== "eco" && id !== "chifre";
    momentos.push({ id, x, y, idade: 0, nivel, principal, semente: Math.random() * 1000, seguir, ...extra });
  }
  /** O momento que acompanha a coluna `q`, no centro do vão dela. */
  const momentoNaColuna = (id: IdPoder, q: Pilar) => momento(id, q.x, q.vao, { alvo: q, vao: true, ab: q.abertura / 2, variante: q.variante });
  /** O momento da coluna `q` que o poder tira da tela: fica onde ela estava, e o mundo corre. */
  function momentoDaColunaRemovida(id: IdPoder, q: Pilar, extra: Partial<(typeof momentos)[number]> = {}) {
    const { topo, base } = bordasDaColuna(q);
    momento(id, q.x, (topo + base) / 2, { mundo: true, ab: (base - topo) / 2, variante: q.variante, ...extra });
  }
  /** A coluna ainda não teve o momento `tipo`? (e passa a ter) */
  function primeiraVez(q: Pilar, tipo: string) {
    const feitos = colunasComMomento.get(q) ?? new Set<string>();
    if (feitos.has(tipo)) return false;
    feitos.add(tipo);
    colunasComMomento.set(q, feitos);
    return true;
  }
  /**
   * Pontos que a coluna `p` rende ao ser passada, com os poderes ativos (Foco, Concurso Material, Dosimetria) e as
   * melhorias: Foco total, Agravante (rachada na Dosimetria), Bônus da dúvida (rachada na Presunção) e Qualificadora.
   */
  function pontosDaColuna(e: Efeitos, p: Pilar) {
    const base = (e.foco ? 3 + ef("foco") : e.dobro ? 2 : 1) * (e.dosimetria ? (p.rachada ? 3 + ef("dosimetria") : 3) : 1);
    const bonus = p.rachada && e.presuncao ? ef("presuncao") : 0;
    return Math.round(base * (temporarios.has("qualificadora") ? 2 : 1)) + bonus;
  }
  /** Recolhe as moedas da tela, cada uma com a chance dada (Despojos da Prescrição). */
  function recolherMoedasDaTela(chance: number) {
    if (chance <= 0) return;
    let i = 0;
    for (const m of moedas) {
      if (m.pega || m.x < 0 || m.x > W || Math.random() >= chance) continue;
      m.pega = true;
      nMoedas++;
      pontos++;
      sugarMoeda(m.x, m.y, i++ * 0.04);
      explosao(m.x, m.y, 6, [tema.paleta.moeda[0], "#ffffff"], 120);
    }
  }

  // ---------------- tamanho ----------------
  let redesenhar = true;
  function redimensionar() {
    redesenhar = true; // trocar o tamanho do canvas apaga o desenho
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = canvas.clientWidth || 800;
    const ch = canvas.clientHeight || 640;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    // deitada, a altura lógica é 640; em pé, a largura não fica abaixo de 500 e a altura cresce para caber
    escala = Math.min(canvas.height / ALTURA, canvas.width / LARGURA_MIN);
    const alturaAntes = H;
    W = canvas.width / escala;
    H = canvas.height / escala;
    // em pé, o pássaro fica mais à esquerda, para ver mais do que vem
    jog.x = Math.min(W * (H > ALTURA ? 0.24 : 0.3), 260);
    if (H < alturaAntes) caberNaAltura();
    if (tema.escala) prepararLow();
    if (!estrelas.length) for (let i = 0; i < 70; i++) estrelas.push([Math.random(), Math.random() * 0.6, Math.random()]);
  }
  /**
   * A tela ficou mais baixa (o celular deitou no meio da partida): os vãos, as moedas, os orbes e o pássaro que
   * ficaram fora da altura nova voltam para dentro dela.
   */
  function caberNaAltura() {
    const dentro = (y: number, m: number) => Math.max(m, Math.min(H - CHAO - m, y));
    for (const q of pilares) {
      const d = dentro(q.vao0, 70 + q.abertura / 2) - q.vao0;
      q.vao0 += d;
      q.vao += d;
    }
    for (const m of moedas) m.y = dentro(m.y, 20);
    for (const o of orbes) {
      o.y0 = dentro(o.y0, 30);
      o.y = dentro(o.y, 30);
    }
    jog.y = dentro(jog.y, RAIO);
  }
  function prepararLow() {
    low ??= document.createElement("canvas");
    bloco = Math.max(2, Math.round(canvas.height / 200));
    low.width = Math.floor(canvas.width / bloco);
    low.height = Math.floor(canvas.height / bloco);
    lowCtx = low.getContext("2d", { willReadFrequently: true })!; // lido a cada quadro (tirarAntisserrilhado)
  }

  // ---------------- mundo ----------------
  // Vidas extras aceleram o mundo, só em quem tem o esquema de vidas (Fênixame e Harpia Corpus), para equilibrar; o
  // Efeito especial deles faz cada vida acelerar mais (as que a sala do online dá no começo não contam). Os contrapesos
  // "mundo" e as ressacas também entram aqui.
  const fatorVidas = () =>
    personagem.vidasAceleram ? 1 + (fatorVelocidadeVidas(vidas - vidasDaSala) - 1) * (1 + contra(poderDoPersonagem()?.id ?? "", "vidas-aceleram")) : 1;
  const velocidade = () =>
    (165 + Math.min(nPilares, 60) * 2) *
    (ativos.has("lento") ? 0.6 - ef("lento") : 1) *
    fatorVidas() *
    (ativos.has("eco") ? 0.85 - ef("eco") : 1) *
    fatorMundo(ligados(), melhorias) *
    (1 + ressaca("ressaca-mundo")) *
    (golpes.has("acelerar") ? 1.35 : 1);
  const aberturaBase = () => Math.max(132, 178 - nPilares * 1.1) + (nivel === 1 ? 8 : 0);
  /** A gravidade de agora: com as melhorias, a ressaca e o ataque Asas de chumbo. */
  const gravidadeAtual = () => GRAVIDADE * fatorGravidade(ligados(), melhorias) * (1 + ressaca("ressaca-gravidade")) * (golpes.has("pesado") ? 1.3 : 1);
  /** Anuidade da OAB (crescer): o personagem fica 1,5 vez maior, e o vão abre o bastante para ainda passar. */
  const fatorCrescer = () => (golpes.has("crescer") ? 1.5 : 1);
  const VAO_CRESCER = 26;

  function novoPilar(x: number) {
    // no jogo online, tudo o que a coluna sorteia vem da pista, pela posição dela: a coluna k é igual para todos
    const k = geradas++;
    const r = pista ? pista.rng(k) : Math.random;
    const ab = pista ? Math.max(132, 178 - Math.max(0, k - 4) * 1.1) + (nivel === 1 ? 8 : 0) : aberturaBase();
    const margem = 70 + ab / 2;
    // as colunas passadas até aqui (no online, pela posição: igual para todos)
    const passadas = pista ? Math.max(0, k - 4) : nPilares;
    // quanto o vão varia com a tela deitada (e a altura dela)
    const faixa = ALTURA - CHAO - 2 * margem;
    let vao = margem + Math.random() * (H - CHAO - 2 * margem);
    if (pista) vao = margem + pista.vao(k) * Math.max(0, H - CHAO - 2 * margem);
    else if (H > ALTURA) {
      // em pé, a tela é mais alta: o vão anda a partir do anterior, no máximo uma vez e meia a faixa de deitado, para
      // dar tempo de subir ou descer até ele; nas bordas, volta para dentro
      const anterior = pilares.length ? pilares[pilares.length - 1].vao0 : (H - CHAO) / 2;
      const [min, max] = [margem, H - CHAO - margem];
      vao = anterior + (Math.random() - 0.5) * 1.5 * faixa;
      if (vao < min) vao = 2 * min - vao;
      if (vao > max) vao = 2 * max - vao;
      vao = Math.max(min, Math.min(max, vao));
    }
    // contrapesos das melhorias: a próxima coluna pode vir móvel (Denúncia premiada) ou rachada (Prescrição, Arquivamento)
    const movel = (passadas > 12 && r() < Math.min(0.5, (passadas - 12) * 0.02)) || r() < proximaMovel;
    proximaMovel = 0;
    const chance = CHANCE_RACHADA[nivel] + chanceRachadaExtra(ligados(), melhorias, poderDoPersonagem()?.id, ressaca("ressaca-rachadas"));
    // a Força da Denúncia segura as rachadas novas por um tempo
    let rachada = passadas >= 4 && relogioJogo >= semRachadasAte && (r() < chance || r() < proximaRachada);
    // Emenda à inicial (ataque): as próximas colunas vêm rachadas
    let emenda = false;
    if (rachasPendentes > 0 && !(ativos.has("arquivamento") && colunasArquivar > 0)) {
      rachada = true;
      rachasPendentes--;
      emenda = true;
    }
    proximaRachada = 0;
    // Arquivamento: as primeiras colunas que surgirem durante o efeito são arquivadas (1, e mais uma por nível de Força)
    const arquivado = ativos.has("arquivamento") && colunasArquivar > 0;
    // as Garras que sobraram (mais colunas pedidas do que havia na tela) ficam com as próximas que surgem
    const garras = !arquivado && colunasGarras > 0;
    if (garras) colunasGarras--;
    if (arquivado && --colunasArquivar <= 0) {
      ativos.delete("arquivamento");
      proximaRachada = contra("arquivamento", "seguinte-rachada");
    }
    const p: Pilar = {
      x,
      k,
      vao,
      vao0: vao,
      abertura: rachada ? ab * (2 / 3) : ab,
      rachada,
      penalizada: false,
      variante: Math.floor(r() * 3),
      quebradaCima: passadas > 20 && r() < 0.2,
      quebradaBaixo: passadas > 20 && r() < 0.2,
      mov: movel ? 30 + r() * 40 : 0,
      fase: r() * Math.PI * 2,
      passou: arquivado,
      arquivado,
      garras,
      ...(emenda ? { marca: corEmenda } : {}),
      recolhido: 0,
      velRecolhido: 0,
      deslocTopo: 0,
      deslocBase: 0,
      velTopo: 0,
      velBase: 0,
      alvoTopo: 0,
      alvoBase: 0,
    };
    pilares.push(p);
    if (arquivado) {
      // Arquivo com moedas: parte das moedas da coluna arquivada vem até você
      if (r() < 0.45)
        for (let i = 0; i < 3; i++)
          if (r() < ef("arquivamento")) {
            nMoedas++;
            sugarMoeda(Math.min(x, W - 20), vao, i * 0.05);
          }
      return;
    }
    // moedas em arco no vão
    if (r() < 0.45) for (let i = -1; i <= 1; i++) moedas.push({ x: x + i * 26, y: vao - Math.abs(i) * 10, pega: false, fase: r() * 6 });
    // orbe de poder, a cada 6–11 pilares
    if (orbesLigados && (pista ? pista.temOrbe(k) : --proxOrbe <= 0)) {
      proxOrbe = 6 + Math.floor(r() * 6);
      // a Força da Revisão Criminal sobe o limite de vidas com que ela ainda aparece; no online entram os só de ataque
      const pool = poderesDoOrbe({ personagem: personagem.id, revisao: vidas - vidasDaSala < 2 + fo("revisao"), online: !!pista, soAtaque: !!multiOpc?.soAtaque });
      // a Frequência das melhorias pesa no sorteio, e o orbe desse poder balança mais
      const pesos = pool.map((q) => pesoNoOrbe(q.id, melhorias));
      let sorteio = r() * pesos.reduce((a, b) => a + b, 0);
      let poder = pool[pool.length - 1];
      for (let i = 0; i < pool.length; i++) {
        sorteio -= pesos[i];
        if (sorteio <= 0) {
          poder = pool[i];
          break;
        }
      }
      const y = opcoes.debug ? 320 : vao + (r() - 0.5) * 60;
      orbes.push({ x: x + ESPACO / 2, y, y0: y, amp: balancoOrbe(poder.id, melhorias), fase: r() * 6, poder, pego: false });
    }
  }

  function reiniciar() {
    pilares = [];
    moedas = [];
    voos = [];
    batidasTeto = [];
    relogioJogo = 0;
    surpresa = SURPRESA_INICIAL;
    recordeAtual = host.recorde?.() ?? 0;
    marcaRecordeX = null;
    avisoRecordeT = 0;
    semAsas = false;
    asasSoltas = [];
    orbes = [];
    parts.length = 0;
    efeitos8 = [];
    ativos = new Map();
    temporarios = new Map();
    ressacas = new Map();
    colunasArquivar = semRachadasAte = atrasoColuna = proximaRachada = proximaMovel = colunasGarras = nQuebradas = 0;
    momentos = [];
    rajadas = [];
    ecosAbsolvicao = [];
    duracaoLigada.clear();
    comMomento = new Set();
    colunasComMomento = new WeakMap();
    ecoT = 0;
    carga = 0;
    vidasDaSala = multiOpc ? Math.max(0, Math.min(10, Math.round(multiOpc.vidas ?? 0))) : 0;
    vidas = vidasDaSala;
    pontos = nPilares = nMoedas = nPerguntas = nAcertos = 0;
    xpRun = 0;
    aviso = undefined;
    proxOrbe = opcoes.debug ? 1 : 5;
    reviverOferecido = false;
    jog.y = H / 2;
    jog.vy = 0;
    jog.graca = 0;
    tod = todAlvo = 1;
    segmento = 0;
    clima = tema.climaFixo ?? "limpo";
    inicioSeg = performance.now();
    // a partida online: a pista nova (da semente da partida), o progresso e os ataques recebidos
    pista = multiOpc ? criarPista(multiOpc.semente) : null;
    geradas = 0;
    golpes = new Map();
    nomeGolpe = new Map();
    corGolpe = new Map();
    projeteis = [];
    misseis = [];
    copia = null;
    ampMoveis = fracMetade = apagaoT = rachasPendentes = ligacaoT = 0;
    vooContado = null;
    vivoContado = true;
    suavizar = new Map();
    espectando = null;
    aguardandoLargada = !!pista;
    // a primeira coluna surge logo depois da borda da tela; no jogo online, à mesma distância do personagem para todos
    // (numa tela estreita ela chegaria antes, e quem joga no celular sairia na frente)
    const inicio = pista ? jog.x + DISTANCIA_LARGADA : W + 120;
    for (let i = 0; i < 4; i++) novoPilar(inicio + i * ESPACO);
    // a coluna k fica em jog.x + (k - prog) * ESPACO
    prog = (jog.x - inicio) / ESPACO;
    mudarEstado("pronto");
  }

  function mudarEstado(e: typeof estado) {
    estado = e;
    host.estado(e === "morrendo" ? "jogando" : e);
  }

  /** O fim da partida (morte, ou o vencedor do jogo online): conta os pontos, a experiência e as moedas. */
  function terminarPartida() {
    mudarEstado("fim");
    host.fimDeJogo({
      pontos,
      causa: semAsas ? "sol" : undefined,
      extras: [
        { rotulo: "Experiência", valor: Math.floor(xpRun), formato: "xp" },
        { rotulo: "Moedas", valor: nMoedas, formato: "moedas" },
      ],
      progresso: { xp: Math.floor(xpRun), moedas: nMoedas },
      perguntas: nPerguntas,
      acertos: nAcertos,
      duracaoSeg: Math.round((performance.now() - inicioSeg) / 1000),
    });
  }

  // ---------------- partículas ----------------
  /** Uma rajada da execução de um poder (execucao.ts); no máximo 140 de uma vez. */
  function rajada(r: Omit<Rajada, "idade">) {
    if (rajadas.length > 140) rajadas.shift();
    rajadas.push({ semente: Math.random() * 100, ...r, idade: 0 });
  }
  /** Quanto falta do poder ligado `id` (0..1), pela duração que ele tinha ao ligar (ou ao ser renovado). */
  const restoDe = (id: string) => {
    const d = duracaoLigada.get(id);
    return d && d.tot > 0 ? Math.max(0, Math.min(1, d.ult / d.tot)) : 1;
  };

  function explosao(x: number, y: number, n: number, cores: string[], forca = 220, tipo: 0 | 1 | 2 = 0) {
    const qtd = reduzido ? Math.ceil(n / 3) : n;
    for (let i = 0; i < qtd; i++) {
      if (parts.length > 320) parts.shift();
      const a = Math.random() * Math.PI * 2;
      const v = forca * (0.3 + Math.random() * 0.7);
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vida: 0, max: 0.5 + Math.random() * 0.6, cor: cores[i % cores.length], tam: 2 + Math.random() * 3, tipo });
    }
  }

  // ---------------- entrada ----------------
  function bater() {
    toques.ultimoVoo = performance.now();
    // jogo online: antes do fim da contagem, tocar não começa a partida
    if (estado === "pronto" && aguardandoLargada) return;
    if (estado === "pronto") {
      mudarEstado("jogando");
      jog.graca = Math.max(jog.graca, 0.6);
    }
    if (estado !== "jogando") return;
    jog.vy = IMPULSO * (ativos.has("pterossauro") ? 1.3 + ef("pterossauro") : 1) * fatorImpulso(ligados(), melhorias) * (golpes.has("fraco") ? 0.72 : 1);
    jog.fase += 1.4;
    // o Homônimo bate as asas junto com você
    if (copia && copia.volta <= 0) {
      copia.vy = jog.vy;
      copia.fase += 1.4;
    }
    // a batida muda o voo: os outros ficam sabendo na hora
    contarAosOutros(true);
    som.flap();
    // Asas de cera e pterossauro: a batida empurra para fora do círculo em volta do pássaro as partes das colunas que
    // ele toca; o recuo fica no novo lugar
    if (ativos.has("asas-de-cera") || ativos.has("pterossauro")) {
      // o pterossauro afasta mais as colunas perto dele, e o empurrão continua um tempo depois da batida (ver atualizar)
      const extra = ativos.has("pterossauro") ? empurraoPterossauro(nv("pterossauro", "efeito")).extra : 0;
      for (const q of pilares) if (!q.passou && !q.arquivado) empurrarPeloCirculo(q, extra);
      if (ativos.has("pterossauro")) temporarios.set("empurrao", empurraoPterossauro(nv("pterossauro", "efeito")).segundos);
      // o momento mostra o círculo da batida, com o raio de verdade (o Empurrão das asas de cera o aumenta), inclinado
      // como o personagem
      const inclina = Math.max(-0.45, Math.min(1.1, jog.vy / 650));
      if (ativos.has("asas-de-cera")) momento("asas-de-cera", jog.x, jog.y, { ab: RAIO_BATIDA * (1 + ef("asas-de-cera")), ang: inclina });
      if (ativos.has("pterossauro")) momento("pterossauro", jog.x, jog.y, { ab: RAIO_BATIDA, ang: inclina });
      // a execução (sem a trilha Visual, que tem o momento dela): o círculo da batida saindo até onde ela empurra
      if (!reduzido && ativos.has("asas-de-cera") && nv("asas-de-cera", "visual") === 0)
        rajada({ tipo: "anel", x: jog.x, y: jog.y, dur: 0.4, cor: "#fff4d0", tam: 14, x2: RAIO_BATIDA * (1 + ef("asas-de-cera")) });
      if (!reduzido && ativos.has("pterossauro") && nv("pterossauro", "visual") === 0)
        rajada({ tipo: "anel", x: jog.x, y: jog.y, dur: 0.4, cor: "#b9dcb3", tam: 14, x2: RAIO_BATIDA });
    }
    if (!reduzido) {
      // personagens com moedas no desenho soltam mini moedas da cor do estilo, no lugar das partículas comuns
      if (personagem.moedas) explosao(jog.x - 18, jog.y + 6, 3, [...tema.paleta.moeda, "#ffffff"], 70, 2);
      else explosao(jog.x - 18, jog.y + 6, 3, tema.paleta.particula, 60);
    }
  }
  const onPointer = (ev: PointerEvent) => {
    // Só o botão principal e o primeiro dedo: um segundo toque não bate as asas duas vezes
    if (ev.button !== 0 || !ev.isPrimary) return;
    ev.preventDefault();
    bater();
  };
  const onKey = (ev: KeyboardEvent) => {
    if ((ev.target as HTMLElement)?.closest?.("input, textarea, select, button, [role=dialog]")) return;
    if (ev.code === "Space" || ev.code === "ArrowUp" || ev.code === "KeyW") {
      ev.preventDefault();
      if (!ev.repeat) bater();
    } else if (ev.code === "KeyE") {
      if (!ev.repeat) usarPoder();
    } else if (ev.code === "KeyP" || ev.code === "Escape") {
      if (ev.repeat) return;
      if (estado === "pausado") inst.continuar();
      else inst.pausar();
    }
  };
  const onVis = () => {
    if (document.hidden) inst.pausar();
  };

  // ---------------- lógica ----------------
  function poderDoPersonagem() {
    return PODERES.find((q) => q.personagem === personagem.id);
  }

  function usarPoder() {
    const p = poderDoPersonagem();
    if (estado !== "jogando" || !p || carga < 1 || ativos.has(p.id)) return;
    carga = 0;
    ativar(p);
  }

  function ativar(p: Poder) {
    som.poder();
    comMomento.delete(p.id);
    // a explosão sai nas cores da aura (trilha Visual); do nível 4 em diante, maior e com o motivo do poder voando
    const visual = nv(p.id, "visual");
    const motivo = motivoDe(p.id);
    const cores = visual ? [...coresAura(motivo.cores[0], tema), "#ffffff"] : [p.cor, "#ffffff", tema.paleta.moeda[0]];
    explosao(jog.x, jog.y, visual >= 4 ? 34 : 26, cores, visual >= 4 ? 320 : 260);
    // um poder instantâneo não fica ligado: a aura dele aparece por 3 s depois de usado
    if (p.duracao === 0 && visual > 0) temporarios.set(`aura:${p.id}`, 3);
    // a execução: o anel de quando o poder liga, na cor dele
    rajada({ tipo: "anel", x: jog.x, y: jog.y, dur: 0.6, cor: p.cor, tam: 18, x2: 95 });
    if (visual >= 4 && !reduzido)
      for (let i = 0; i < 10; i++) {
        if (parts.length > 320) parts.shift();
        const a = (i / 10) * Math.PI * 2 + Math.random() * 0.4;
        const v = 160 + Math.random() * 120;
        parts.push({ x: jog.x, y: jog.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vida: 0, max: 0.9, cor: motivo.cores[0], detalhe: motivo.cores[1], tam: 7, tipo: 0, motivo: motivo.forma });
      }
    // as quantidades da Força e os Efeitos especiais vêm das melhorias (melhorias.ts); no nível 0 são as de sempre
    if (p.id === "prescricao") {
      for (const q of pilares) if (q.x > jog.x - 60 && q.x < W + 40) {
        if (!q.passou && !q.arquivado) momentoDaColunaRemovida("prescricao", q);
        explosao(q.x, q.vao - q.abertura / 2 - 40, 14, [tema.paleta.coluna.corpo, tema.paleta.coluna.sombra], 200);
        explosao(q.x, q.vao + q.abertura / 2 + 40, 14, [tema.paleta.coluna.corpo, tema.paleta.coluna.sombra], 200);
        remover(q);
      }
      // a Prescrição: o tempo passa pela tela, da maleta à borda
      rajada({ tipo: "varredura", x: jog.x, y: 0, dur: 0.9, cor: p.cor });
      atrasoColuna = fo("prescricao");
      proximaRachada = contra("prescricao", "seguinte-rachada");
      recolherMoedasDaTela(ef("prescricao"));
      aplicarRessaca("prescricao");
      return;
    }
    if (p.id === "revisao") {
      const ganho = Math.random() < ef("revisao") ? 2 : 1;
      vidas += ganho;
      momento("revisao", jog.x, jog.y, { n: ganho });
      rajada({ tipo: "coracao", x: jog.x, y: jog.y - 10, dur: 1.4, cor: "#e25b5b", n: ganho });
      return;
    }
    if (p.id === "denuncia") {
      let removidas = 0;
      for (const q of pilares)
        if (q.rachada && q.x > -LARG_COL && q.x < W + 40) {
          momentoDaColunaRemovida("denuncia", q, { dx: jog.x - q.x, dy: jog.y - (bordasDaColuna(q).topo + bordasDaColuna(q).base) / 2 });
          // a execução: o dedo apontado (o feixe vermelho) e o "✕" na rachada denunciada
          const meio = (bordasDaColuna(q).topo + bordasDaColuna(q).base) / 2;
          rajada({ tipo: "feixe", x: jog.x + 14, y: jog.y, x2: q.x, y2: meio, dur: 0.55, cor: "#e03a3a" });
          rajada({ tipo: "texto", x: q.x, y: meio, dur: 0.9, cor: "#ff5a5a", texto: "✕", tam: 44, mundo: true });
          remover(q);
          removidas++;
        }
      pontos += removidas * ef("denuncia");
      semRachadasAte = relogioJogo + fo("denuncia");
      proximaMovel = contra("denuncia", "proxima-movel");
      return;
    }
    if (p.id === "tipificacao") {
      pontos += 20 + 4 * fo("tipificacao");
      momento("tipificacao", jog.x, jog.y);
      rajada({ tipo: "simbolos", x: jog.x, y: jog.y, dur: 1, cor: "#b8cad8", texto: "§", n: 8 });
      rajada({ tipo: "texto", x: jog.x, y: jog.y - 44, dur: 1.2, cor: "#ffe08a", texto: `+${20 + 4 * fo("tipificacao")}`, tam: 22 });
      nMoedas += 5 + fo("tipificacao");
      if (ef("tipificacao") > 0) temporarios.set("qualificadora", ef("tipificacao"));
      return;
    }
    if (p.id === "voo") {
      const d = duracaoPoder(p, melhorias);
      ativos.set("voo", d);
      ativos.set("escudo", d);
      ativos.set("leve", d);
      return;
    }
    if (p.id === "garras") {
      // as próximas colunas à frente, até onde a tela mostra; as que faltarem quebram quando surgirem (garrasNaColuna)
      const n = 2 + fo("garras");
      const alvo = proximasColunas(n);
      for (const q of alvo) garrasNaColuna(q);
      colunasGarras += n - alvo.length;
      aplicarRessaca("garras");
      return;
    }
    if (p.id === "renascer") {
      // a fênix renasce com uma chance, que sobe com a Força das melhorias
      if (Math.random() < CHANCE_RENASCER + fo("renascer")) {
        vidas++;
        momento("renascer", jog.x, jog.y);
        rajada({ tipo: "chamas", x: jog.x, y: jog.y, dur: 1.3, cor: "#ff8a3d" });
        rajada({ tipo: "coracao", x: jog.x, y: jog.y - 20, dur: 1.5, cor: "#ff6b3d", n: 1 });
      } else {
        momento("renascer", jog.x, jog.y, { falhou: true });
        rajada({ tipo: "chamas", x: jog.x, y: jog.y, dur: 1.1, cor: "#8a8a8a", falhou: true });
        aviso = { titulo: "Renascer", texto: "Desta vez a fênix não renasceu." };
        avisoAte = performance.now() + 2500;
      }
      return;
    }
    if (p.id === "tesouro") {
      const n = 20 + fo("tesouro");
      nMoedas += n;
      for (let i = 0; i < n; i++) sugarMoeda(jog.x, jog.y, i * 0.04);
      momento("tesouro", jog.x, jog.y);
      rajada({ tipo: "raios", x: jog.x, y: jog.y, dur: 1, cor: "#f4c542" });
      rajada({ tipo: "texto", x: jog.x, y: jog.y - 44, dur: 1.2, cor: "#ffe08a", texto: `+${n}`, tam: 22 });
      ativos.set("ima", 6 + ef("tesouro"));
      imaDe = "tesouro";
      return;
    }
    if (p.id === "liberdade") {
      // uma vida com uma chance, e às vezes mais uma, que sobem com a Força das melhorias (ver chancesLiberdade)
      const { uma, outra } = chancesLiberdade(nv("liberdade", "forca"));
      const ganho = Math.random() < uma ? (Math.random() < outra ? 2 : 1) : 0;
      vidas += ganho;
      momento("liberdade", jog.x, jog.y, { n: ganho });
      rajada({ tipo: "correntes", x: jog.x, y: jog.y, dur: 1, cor: "#ffffff" });
      if (ganho) rajada({ tipo: "coracao", x: jog.x, y: jog.y - 14, dur: 1.4, cor: "#e25b5b", n: ganho });
      if (!ganho) {
        aviso = { titulo: "Liberdade", texto: "Desta vez a harpia não trouxe vida." };
        avisoAte = performance.now() + 2500;
      }
      ativos.set("escudo", 5 + ef("liberdade"));
      return;
    }
    if (p.id === "chifre") {
      pontos += 5 + fo("chifre");
      const alvo = proximasColunas(Math.random() < ef("chifre") ? 2 : 1);
      if (alvo[0]) momento("chifre", jog.x, jog.y, { dx: alvo[0].x - jog.x, dy: alvo[0].vao - jog.y });
      // a execução: o raio em arco-íris do chifre até a coluna
      if (alvo[0]) rajada({ tipo: "feixe", x: jog.x + 16, y: jog.y - 8, x2: alvo[0].x, y2: alvo[0].vao, dur: 0.6, cor: "#c7a4e6", arcoiris: true });
      rajada({ tipo: "texto", x: jog.x, y: jog.y - 44, dur: 1, cor: "#e8d4ff", texto: `+${5 + fo("chifre")}`, tam: 20 });
      quebrar(alvo);
      return;
    }
    if (p.id === "penhora") {
      let i = 0;
      for (const m of moedas) {
        if (m.pega || m.x < 0 || m.x > W) continue;
        m.pega = true;
        nMoedas++;
        pontos += 2 + fo("penhora");
        momento("penhora", m.x, m.y);
        rajada({ tipo: "feixe", x: jog.x, y: jog.y, x2: m.x, y2: m.y, dur: 0.35, cor: "#d8463c" });
        sugarMoeda(m.x, m.y, i++ * 0.04);
        explosao(m.x, m.y, 6, [tema.paleta.moeda[0], "#ffffff"], 120);
      }
      // Penhora on-line: continua recolhendo as moedas que surgirem por um tempo
      if (ef("penhora") > 0) temporarios.set("penhora", ef("penhora"));
      return;
    }
    if (p.id === "praga") {
      const n = 10 + fo("praga");
      nMoedas += n;
      momento("praga", jog.x, jog.y);
      rajada({ tipo: "enxame", x: jog.x, y: jog.y, dur: 1.6, cor: "#8dc63f", n: 28 });
      rajada({ tipo: "texto", x: jog.x, y: jog.y - 44, dur: 1.2, cor: "#ffe08a", texto: `+${n}`, tam: 22 });
      for (let i = 0; i < n; i++) sugarMoeda(jog.x, jog.y, i * 0.04);
      const d = 6 + ef("praga");
      ativos.set("lento", d);
      // o contrapeso da Nuvem vem quando o lento da Praga acaba
      temporarios.set("praga", d);
      return;
    }
    if (p.id === "arquivamento") colunasArquivar = 1 + fo("arquivamento");
    // os momentos de quando o poder começa: o relógio do Prazo em Dobro, as bolhas da Insignificância e, em cada coluna
    // na tela, a geada do Trânsito em Julgado e o travessão do Equilíbrio
    if (p.id === "lento" || p.id === "mini") momento(p.id, jog.x, jog.y);
    if (p.id === "congelar" || p.id === "equilibrio")
      for (const q of pilares) if (!q.arquivado && !q.passou && q.x > jog.x - 40 && q.x < W + 40) momentoNaColuna(p.id, q);
    if (p.id === "eco") ecoT = 0;
    if (p.id === "ima") imaDe = "ima";
    ativos.set(p.id, duracaoPoder(p, melhorias));
  }

  function perguntar(tipo: "poder" | "reviver", poder?: Poder | PoderOfensivo) {
    mudarEstado("pergunta");
    // o poder só de ataque (jogo online) não tem arte 8-bit nem melhorias
    const ofensivo = !!poder && ehOfensivo(poder);
    host
      .perguntar({
        tipo,
        poderId: poder?.id,
        poderNome: poder?.nome,
        poderIcone: poder && (ehOfensivo(poder) ? poder.icone : tema.id === "pixel" ? iconePoder(poder.id) : poder.icone),
        poderDescricao: poder?.descricao,
        poderDuracao: poder && (ehOfensivo(poder) ? poder.duracao : duracaoPoder(poder, melhorias)),
        carrega: !!poder && !ehOfensivo(poder) && poder.personagem === personagem.id,
        soAtaque: ofensivo || undefined,
      })
      .then((resposta) => {
        // a partida pode ter acabado com a pergunta aberta (o vencedor do jogo online)
        if (destruido || estado !== "pergunta") return;
        const ok = typeof resposta === "boolean" ? resposta : resposta.acertou;
        // mandou o poder como ataque: ele não vale para quem acertou
        const atacou = typeof resposta !== "boolean" && !!resposta.atacou;
        nPerguntas++;
        if (ok) {
          nAcertos++;
          pontos += 5 * nivel;
          som.certo();
        } else som.errado();
        if (tipo === "poder") {
          // mandou o ataque: as bolas de luz saem de você, na sua cor, para cada adversário
          if (ok && atacou && typeof resposta !== "boolean") lancarAtaque(resposta.cor);
          if (ok && poder && !atacou && !ehOfensivo(poder)) {
            if (poder.personagem === personagem.id) carga = 1;
            else ativar(poder);
          }
          jog.graca = 1;
          mudarEstado("pronto");
        } else if (ok) reviver();
        else if (agravo("O recurso suspendeu a derrota: você segue voando.")) reviver();
        else morrer();
      });
  }

  function reviver() {
    pilares = pilares.filter((q) => q.x < jog.x - 90 || q.x > jog.x + W * 0.55);
    jog.y = H / 2;
    jog.vy = 0;
    jog.graca = 1.5;
    explosao(jog.x, jog.y, 30, ["#e25b5b", "#ffffff", tema.paleta.moeda[0]], 240);
    mudarEstado("pronto");
  }

  /** Batida numa coluna (`q`) ou no chão. */
  function colidiu(q?: Pilar) {
    if (opcoes.debug && invulneravel) return;
    const e = efeitos();
    if (jog.graca > 0 || atravessa(e)) return;
    if (e.escudo) {
      ativos.delete("escudo");
      momento("escudo", jog.x, jog.y);
      rajada({ tipo: "estilhacos", x: jog.x, y: jog.y, dur: 0.8, cor: "#5a9ed6" });
      // Habeas Corpus com o Efeito especial: pode quebrar a coluna, e a proteção depois da batida encurta
      jog.graca = PROTECAO_ESCUDO - contra("escudo", "protecao-escudo");
      if (q && Math.random() < ef("escudo")) quebrar([q]);
      explosao(jog.x, jog.y, 20, ["#5a9ed6", "#ffffff"], 220);
      som.batida();
      tremor = 4;
      return;
    }
    som.batida();
    tremor = reduzido ? 0 : 7;
    explosao(jog.x, jog.y, 24, [tema.paleta.maleta.corpo, tema.paleta.asa.cor, tema.paleta.maleta.fivela], 260, 1);
    if (vidas > 0) {
      vidas--;
      pilares = pilares.filter((q) => Math.abs(q.x - jog.x) > 160);
      // vidas frágeis: com as melhorias de vidas, a proteção depois de perder uma vida encurta
      jog.graca = protecaoVida(nivelVidasFrageis(melhorias, poderDoPersonagem()?.id));
      jog.vy = IMPULSO * 0.6;
      pontos = Math.max(0, pontos - contra("revisao", "perde-pontos-vida"));
      // Das cinzas (Renascer): renasce atravessando as colunas por um tempo
      if (poderDoPersonagem()?.id === "renascer" && ef("renascer") > 0) temporarios.set("cinzas", ef("renascer"));
      return;
    }
    if (!reviverOferecido) {
      reviverOferecido = true;
      perguntar("reviver");
      return;
    }
    morrer();
  }

  // Asas de Ouro: mola até o centro do próximo vão, mais forte que a gravidade. Abaixo do vão o pássaro
  // sobe mesmo sem bater as asas; acima dele cai mais rápido, e a força também vence a batida.
  function guiar(dt: number) {
    let alvo: Pilar | undefined;
    for (const q of pilares) {
      if (q.passou || q.x <= jog.x - LARG_COL) continue;
      if (!alvo || q.x < alvo.x) alvo = q;
    }
    if (!alvo) return;
    const centro = alvo.vao + Math.sin(alvo.fase) * (alvo.mov + ampMoveis);
    const erro = centro - jog.y;
    // Guia mais forte (Asas de Ouro)
    const mais = 1 + ef("leve");
    const forca = Math.max(-GUIA_FORCA * mais, Math.min(GUIA_FORCA * mais, erro * GUIA_RIGIDEZ * mais));
    jog.vy += (forca - jog.vy * GUIA_AMORTECIMENTO) * dt;
  }

  function remover(q: Pilar) {
    q.x = -999;
    q.passou = true;
  }

  /**
   * As `n` próximas colunas à frente do pássaro, ainda por passar, em qualquer lugar da tela (e logo depois da borda,
   * onde elas surgem), fora as que as Garras já marcaram. As Garras e o Chifre de súmula miram nelas; o pulso das Asas de
   * Ouro só pega as de perto.
   */
  function proximasColunas(n: number): Pilar[] {
    return pilares
      .filter((q) => !q.passou && !q.arquivado && !q.garras && q.x >= jog.x - LARG_COL / 2 && q.x < W + ESPACO)
      .sort((a, b) => a.x - b.x)
      .slice(0, n);
  }
  /** As Garras numa coluna: o momento, a quebra e as moedas dos Despojos. */
  function garrasNaColuna(q: Pilar) {
    q.garras = false;
    const [x, y] = [q.x, q.vao];
    momentoDaColunaRemovida("garras", q);
    const { topo, base } = bordasDaColuna(q);
    rajada({ tipo: "garras", x: q.x, y: (topo + base) / 2, y2: Math.min(280, base - topo + 170), dur: 0.75, cor: "#ff8a3d", mundo: true });
    quebrar([q]);
    for (let i = 0; i < ef("garras"); i++) {
      nMoedas++;
      sugarMoeda(Math.min(x, W - 20), y, i * 0.05);
      explosao(x, y, 4, [tema.paleta.moeda[0], "#ffffff"], 120);
    }
  }

  /** Quebra colunas: somem da tela sem pontuar, com o estouro nas duas bordas do vão. */
  function quebrar(alvo: Pilar[]) {
    for (const q of alvo) {
      nQuebradas++;
      const topo = q.vao - q.abertura / 2;
      const base = q.vao + q.abertura / 2;
      remover(q);
      explosao(q.x, topo, 14, [tema.paleta.coluna.corpo, tema.paleta.coluna.sombra], 200);
      explosao(q.x, base, 14, [tema.paleta.coluna.corpo, tema.paleta.coluna.sombra], 200);
      efeito8("destroco", q.x, topo);
      efeito8("destroco", q.x, base);
    }
  }

  /**
   * Pulso do fim de Asas de Ouro e de Voo do Grifo (`fim`: os que acabaram): quebra as colunas à frente, sem pontuar.
   * Com o Grifo, sai um grito; o momento do Visual é o do Voo, se ele acabou, senão o das Asas de Ouro.
   */
  function soltarPulso(fim: string[]) {
    momento(fim.includes("voo") ? "voo" : "leve", jog.x, jog.y);
    quebrar(colunasDoPulso(pilares, jog.x));
    som.pulso();
    if (personagem.id === "grifo") som.grito();
    flash = Math.max(flash, 0.3);
    tremor = reduzido ? 0 : 3;
  }

  /** Agravo: suspende a próxima penalidade (coluna rachada ou resposta errada ao bater). Devolve true se absorveu. */
  function agravo(texto: string): boolean {
    if (!ativos.has("agravo")) return false;
    ativos.delete("agravo");
    momento("agravo", jog.x, jog.y);
    // Agravo provido: a penalidade absorvida vira pontos
    pontos += ef("agravo");
    som.poder();
    explosao(jog.x, jog.y, 12, ["#c9a64a", "#ffffff"], 160);
    aviso = { titulo: "Agravo", texto };
    avisoAte = performance.now() + 3000;
    return true;
  }

  function penalizar() {
    if (agravo("O recurso suspendeu a penalidade.")) return;
    nPenalidades++;
    const proprioId = poderDoPersonagem()?.id ?? "";
    // vidas frágeis: com vidas extras, a rachada pode tirar uma vida no lugar da penalidade sorteada
    const tiraVida = vidas > 0 && Math.random() < chanceVidaNaRachada(nivelVidasFrageis(melhorias, proprioId));
    const pen = tiraVida ? PENALIDADES.find((x) => x.efeito === "vida")! : PENALIDADES[Math.floor(Math.random() * PENALIDADES.length)];
    som.batida();
    tremor = reduzido ? 0 : 4;
    explosao(jog.x, jog.y, 14, [tema.paleta.coluna.sombra, "#ffffff"], 160);
    if (pen.efeito === "cancelar") ativos.clear();
    else if (pen.efeito === "pontos") pontos = Math.max(0, pontos - pen.valor);
    else if (pen.efeito === "vida") vidas = Math.max(0, vidas - pen.valor);
    else nMoedas = Math.max(0, nMoedas - pen.valor);
    // contrapesos das melhorias: Concurso Material (pontos), Tesouro e Penhora (moedas) e o Agravante da Dosimetria
    if (ativos.has("dobro")) pontos = Math.max(0, pontos - contra("dobro", "penalidade-pontos"));
    nMoedas = Math.max(0, nMoedas - contra(proprioId, "rachada-moedas"));
    if (ativos.has("dosimetria") && nv("dosimetria", "efeito") > 0) {
      ativos.delete("dosimetria");
      pontos = Math.max(0, pontos - contra("dosimetria", "rachada-encerra"));
    }
    aviso = { titulo: "Coluna rachada", texto: pen.texto };
    avisoAte = performance.now() + 4000;
  }

  /**
   * Ícaro Liminar que bate a cabeça no teto sem parar: as asas de cera se soltam do corpo, ele cai e a partida acaba
   * na hora, sem vidas, escudo nem pergunta de segunda chance.
   */
  function morrerPeloSol() {
    if (opcoes.debug && invulneravel) return;
    semAsas = true;
    som.batida();
    tremor = reduzido ? 0 : 5;
    // as duas asas se soltam na posição em que estavam; caem à metade da velocidade do pássaro (ver o estado morrendo)
    const bate = Math.sin(jog.fase) * 0.22;
    const esc = efeitos().mini ? 0.6 - ef("mini") : 1;
    asasSoltas = [
      { x: jog.x, y: jog.y, vy: 0, ang: bate * 0.85 - 0.22, va: -2.2, esc, atras: true },
      { x: jog.x, y: jog.y, vy: 0, ang: bate, va: 2.6, esc, atras: false },
    ];
    jog.vy = 0;
    morteT = 0;
    estado = "morrendo";
  }

  function morrer() {
    efeito8("explosao", jog.x, jog.y);
    morteT = 0;
    jog.vy = -250;
    estado = "morrendo";
  }

  // ---------------- partida online ----------------
  /**
   * Homônimo (ataque): a cópia falsa voa acima ou abaixo de você, bate as asas junto (ver bater) e cai com a mesma
   * gravidade. Bateu numa coluna ou no chão, explode como você explodiria e volta logo depois, enquanto o ataque durar.
   */
  function atualizarCopia(cp: NonNullable<typeof copia>, dt: number, raio: number, gravidade: number, e: ReturnType<typeof efeitos>) {
    if (cp.volta > 0) {
      cp.volta -= dt;
      if (cp.volta <= 0) {
        cp.lado = Math.random() < 0.5 ? 1 : -1;
        cp.y = Math.max(raio, Math.min(H - CHAO - raio, jog.y + cp.lado * 90));
        if (Math.abs(cp.y - jog.y) < 60) cp.y = Math.max(raio, Math.min(H - CHAO - raio, jog.y - cp.lado * 90));
        cp.vy = jog.vy;
        cp.fase = jog.fase;
      }
      return;
    }
    cp.vy = Math.min(e.leve ? QUEDA_LEVE : 720, cp.vy + gravidade * dt);
    cp.y += cp.vy * dt;
    cp.fase += dt * (cp.vy < 0 ? 22 : 8);
    if (cp.y < raio) {
      cp.y = raio;
      cp.vy = 0;
    }
    let bateu = cp.y > H - CHAO - raio;
    for (const q of pilares) {
      if (bateu) break;
      if (q.arquivado || q.x < -LARG_COL) continue;
      const { topo, base } = bordasDaColuna(q);
      const hx = q.x - LARG_COL / 2 + 4;
      bateu =
        (topo > -50 && circuloRet(jog.x, cp.y, raio - 2, hx, -50, LARG_COL - 8, topo + 50)) ||
        (base < H && circuloRet(jog.x, cp.y, raio - 2, hx, base, LARG_COL - 8, H));
    }
    if (bateu) {
      explosao(jog.x, cp.y, 24, [tema.paleta.maleta.corpo, tema.paleta.asa.cor, tema.paleta.maleta.fivela], 260, 1);
      efeito8("explosao", jog.x, cp.y);
      cp.volta = 0.6;
    }
  }

  /** Onde um jogador está agora: a conta do voo desde a última mensagem, com a correção suavizada. */
  function posFantasma(f: Fantasma, agora: number): { y: number; p: number } {
    const base = f.vivo ? preverVoo(f.voo, (agora - f.t) / 1000) : { y: f.voo.y, p: f.voo.p };
    const s = suavizar.get(f.id);
    const k = s ? 1 - (agora - s.t) / 150 : 0;
    return k > 0 ? { y: base.y + s!.dy * k, p: base.p + s!.dp * k } : base;
  }
  const progressoDe = (f: Fantasma, agora: number) => posFantasma(f, agora).p;

  /** Quem o espectador segue: o escolhido, se ainda estiver vivo; senão um aliado vivo, senão o primeiro vivo. */
  const seguido = () =>
    fantasmas.find((f) => f.id === espectando && f.vivo) ?? fantasmas.find((f) => f.vivo && f.aliado) ?? fantasmas.find((f) => f.vivo) ?? null;

  /** Refaz as colunas em volta do progresso `p`: as mesmas da pista, onde quem está sendo seguido as vê. */
  function reconstruirPista(p: number) {
    pilares = [];
    moedas = [];
    orbes = [];
    prog = p;
    const kMin = Math.max(0, Math.ceil(p - (jog.x + LARG_COL) / ESPACO));
    for (let k = kMin; jog.x + (k - p) * ESPACO < W + 60; k++) {
      geradas = k;
      novoPilar(jog.x + (k - p) * ESPACO);
    }
    nPilares = Math.max(0, Math.floor(p));
  }

  /** Eliminado, o jogador assiste: a pista anda com quem ele segue, que aparece no lugar dele. */
  function seguirNaPista(dt: number) {
    const f = seguido();
    if (!f) {
      off += 40 * dt;
      return;
    }
    const alvo = progressoDe(f, performance.now());
    const d = alvo - prog;
    if (d > 6 || d < -2) reconstruirPista(alvo);
    else {
      const dx = d * ESPACO * Math.min(1, dt * 6);
      prog += dx / ESPACO;
      off += dx;
      for (const q of pilares) q.x -= dx;
      for (const m of moedas) m.x -= dx;
      for (const o of orbes) o.x -= dx;
      pilares = pilares.filter((q) => q.x > -LARG_COL);
      moedas = moedas.filter((m) => m.x > -30);
      orbes = orbes.filter((o) => o.x > -30);
      const ultimoX = pilares.length ? pilares[pilares.length - 1].x : -Infinity;
      if (ultimoX < W + 40 - ESPACO + LARG_COL) novoPilar(Math.max(W + 60, ultimoX + ESPACO));
      nPilares = Math.max(0, Math.floor(prog));
    }
    seguidoY += (posFantasma(f, performance.now()).y * (H - CHAO) - seguidoY) * Math.min(1, dt * 20);
    jog.fase += dt * 12;
  }

  /**
   * Um ataque que chegou: voa de quem o lançou até você, na cor dele, e vale quando chega. O Agravo suspende o ataque
   * (como suspende uma penalidade). As moedas do Bloqueio de bens saem já, para voltarem a quem lançou.
   */
  function receberAtaque(a: AtaqueRecebido): number {
    if (!ehEfeitoAtaque(a.efeito) || (estado !== "jogando" && estado !== "pronto" && estado !== "pergunta" && estado !== "pausado")) return 0;
    if (agravo(`O recurso suspendeu o ataque de ${a.de}.`)) return 0;
    const tomadas = a.efeito === "penhorar" ? Math.min(MOEDAS_PENHORA, Math.max(0, nMoedas - voos.length)) : 0;
    nMoedas -= tomadas;
    if (estado !== "jogando") {
      aplicarAtaque(a, tomadas);
      return tomadas;
    }
    // de onde ele vem: do adversário, se ele está na tela; senão da borda do lado dele (à frente ou atrás)
    const f = fantasmas.find((x) => x.id === a.deId);
    let x0 = W + 20;
    let y0 = jog.y;
    if (f) {
      x0 = Math.max(-20, Math.min(W + 20, jog.x + (progressoDe(f, performance.now()) - prog) * ESPACO));
      y0 = posFantasma(f, performance.now()).y * (H - CHAO);
    }
    projeteis.push({ x0, y0, t: 0, dur: 0.6, a, tomadas });
    return tomadas;
  }

  /** O ataque chegou: o efeito, o aviso (na cor de quem lançou) e o estouro. */
  function aplicarAtaque(a: AtaqueRecebido, tomadas: number) {
    const efeito = a.efeito;
    if (!ehEfeitoAtaque(efeito)) return;
    let texto = "";
    if (efeito === "missil") {
      misseis.push(criarMissil(jog.y, W, a.cor));
      texto = "desvie do míssil!";
    } else if (efeito === "penhorar") {
      texto = tomadas ? `levou ${tomadas} moedas suas.` : "não havia moedas para levar.";
      // as moedas saem de você na direção de quem as tomou
      if (tomadas) {
        const f = fantasmas.find((x) => x.id === a.deId);
        const fx = f ? jog.x + (progressoDe(f, performance.now()) - prog) * ESPACO : W + 40;
        const dx = Math.max(-260, Math.min(260, fx - jog.x)) || 200;
        rajada({ tipo: "moedas", x: jog.x, y: jog.y, dur: 1.1, cor: a.cor, n: Math.min(8, tomadas), x2: dx, y2: -50 });
        rajada({ tipo: "texto", x: jog.x, y: jog.y - 40, dur: 1.2, cor: "#ffd34d", texto: `−${tomadas}`, tam: 20 });
      }
    } else if (efeito === "tirar-vida") {
      texto = vidas > 0 ? "você perdeu uma vida extra." : "você não tinha vida extra.";
      if (vidas > 0) rajada({ tipo: "coracao", x: jog.x, y: jog.y, dur: 1.3, cor: a.cor, n: -1 });
      vidas = Math.max(0, vidas - 1);
    } else if (efeito === "custas") {
      const pagas = Math.min(MOEDAS_CUSTAS, Math.max(0, nMoedas - voos.length));
      nMoedas -= pagas;
      texto = pagas ? `você pagou ${pagas} moedas de custas.` : "não havia moedas para pagar.";
      // as moedas caem e somem
      if (pagas) {
        rajada({ tipo: "moedas", x: jog.x, y: jog.y, dur: 1.1, cor: a.cor, n: Math.min(10, pagas), x2: -30, y2: 150 });
        rajada({ tipo: "texto", x: jog.x, y: jog.y - 40, dur: 1.2, cor: "#ffd34d", texto: `−${pagas}`, tam: 20 });
      }
    } else if (efeito === "rachar") {
      // as que ainda não apareceram na tela racham já; as que faltarem, quando surgirem
      let n = COLUNAS_EMENDA;
      corEmenda = a.cor;
      for (const q of [...pilares].sort((a, b) => a.x - b.x)) {
        if (n <= 0) break;
        if (q.passou || q.arquivado || q.rachada || q.x <= W) continue;
        q.rachada = true;
        q.marca = a.cor;
        n--;
      }
      rachasPendentes += n;
      texto = `as próximas ${COLUNAS_EMENDA} colunas vêm rachadas.`;
    } else if (efeito === "cancelar") {
      const ligados = ativos.size;
      // os poderes ligados são levados embora (os ícones voam para fora)
      if (ligados) rajada({ tipo: "icones", x: jog.x, y: jog.y, dur: 1.1, cor: a.cor, imgs: [...ativos.keys()].slice(0, 4).map(arteDoPoder) });
      ativos.clear();
      texto = ligados ? "os seus poderes ligados acabaram." : "você não tinha poder ligado.";
    } else {
      golpes.set(efeito, DURACAO_EFEITO[efeito]);
      nomeGolpe.set(efeito, a.nome);
      corGolpe.set(efeito, a.cor);
      if (efeito === "piscar") apagaoT = 0;
      if (efeito === "ligacao") {
        ligacaoT = 0;
        // a ligação cobre a metade da tela em que você está
        ladoLigacao = jog.y < (H - CHAO) / 2 ? -1 : 1;
      }
      if (efeito === "homonimo") {
        const lado = Math.random() < 0.5 ? 1 : -1;
        copia = { y: jog.y, vy: jog.vy, fase: jog.fase, lado, volta: 0.05 };
      }
      texto = {
        crescer: "você ficou maior.",
        acelerar: "o seu mundo ficou mais rápido.",
        piscar: "a sua tela vai apagar.",
        homonimo: "há uma cópia falsa sua voando junto.",
        pesado: "você está mais pesado.",
        metade: "as colunas valem metade.",
        moveis: "as colunas começaram a se mexer.",
        ligacao: "o cliente está ligando.",
        fraco: "as suas batidas de asas saem mais fracas.",
      }[efeito];
    }
    som.batida();
    tremor = reduzido ? 0 : 3;
    explosao(jog.x, jog.y, 14, [a.cor, "#ffffff"], 160);
    aviso = { titulo: a.nome, texto: `${a.de}: ${texto}`, cor: a.cor };
    avisoAte = performance.now() + 3500;
    enviarHud();
  }

  /** O voo de agora, em unidades que valem em qualquer tela (ver Voo). */
  function vooAgora(): Voo {
    const alto = H - CHAO;
    const parado = estado !== "jogando";
    return {
      p: prog,
      vp: parado ? 0 : velocidade() / ESPACO,
      y: jog.y / alto,
      vy: parado ? 0 : jog.vy / alto,
      g: parado ? 0 : gravidadeAtual() / alto,
      vmax: (efeitos().leve ? QUEDA_LEVE : 720) / alto,
      parado,
    };
  }

  /**
   * Conta o voo aos outros só quando é preciso: na batida de asas (`forcar`), quando o mundo para ou volta, na
   * eliminação, quando a conta deles (preverVoo) se afasta de onde você está (mais de 3 px na altura ou 2% de coluna:
   * teto, colisão, Asas de Ouro, velocidade nova…) e, como sinal de vida, a cada 2 s.
   */
  function contarAosOutros(forcar = false) {
    if (!pista || !host.multi) return;
    // roda a cada quadro: a conferência usa só o que já está calculado (a altura e o avanço); o voo inteiro (velocidade,
    // gravidade, efeitos) só é montado quando vai sair
    const agora = performance.now();
    const vivo = estado !== "morrendo" && estado !== "fim" && estado !== "espectador";
    const parado = estado !== "jogando";
    const desde = (agora - vooContadoT) / 1000;
    let motivo: keyof typeof envios | null = forcar
      ? "batida"
      : !vooContado || vivo !== vivoContado || parado !== vooContado.parado
        ? "estado"
        : desde >= 2
          ? "vida"
          : null;
    if (!motivo && vivo && !parado && desde >= 0.04) {
      const conta = preverVoo(vooContado!, relogioJogo - vooContadoJogo);
      motivo = Math.abs(conta.y * (H - CHAO) - jog.y) > 3 ? "altura" : Math.abs(conta.p - prog) > 0.02 ? "pista" : null;
    }
    if (!motivo) return;
    const v = vooAgora();
    envios[motivo]++;
    vooContado = v;
    vooContadoT = agora;
    vooContadoJogo = relogioJogo;
    vivoContado = vivo;
    host.multi({ voo: v, vivo, pontos });
  }

  /** Bordas de cima e de baixo da coluna onde ela está de fato: com o recolhimento do galope e o recuo da batida. */
  function bordasDaColuna(q: Pilar): { topo: number; base: number } {
    // Recurso pendente (ataque): todas as colunas sobem e descem um pouco
    const centro = q.vao + Math.sin(q.fase) * (q.mov + ampMoveis);
    const { topo, base } = bordasRecolhidas(centro - q.abertura / 2, centro + q.abertura / 2, q.recolhido, H);
    return { topo: topo - q.deslocTopo, base: base + q.deslocBase };
  }

  /**
   * Batida de asas: as partes da coluna que tocam o círculo em volta do pássaro (raio RAIO_BATIDA)
   * recuam para fora dele. O recuo fica no novo lugar, e a mola o leva até lá com um quique.
   */
  function empurrarPeloCirculo(q: Pilar, extra = 0): void {
    // Empurrão (Asas de cera): o círculo cresce
    const R = RAIO_BATIDA * (ativos.has("asas-de-cera") ? 1 + ef("asas-de-cera") : 1);
    const cx = jog.x;
    const cy = jog.y;
    const { topo, base } = bordasDaColuna(q);
    const x = q.x - LARG_COL / 2 + 4;
    // com `extra` (o pterossauro), a coluna recua além do círculo, mais quanto mais perto ela está do pássaro
    const perto = extra ? Math.max(0, 1 - Math.abs(q.x - cx) / (R + LARG_COL / 2)) : 0;
    const folga = 2 + extra * perto;
    // a parte de cima acaba em `topo`: se o círculo a toca, ela recua para cima dele
    if (topo > -50 && intersectaCirculo(cx, cy, R, x, -50, LARG_COL - 8, topo + 50)) {
      q.alvoTopo = Math.max(q.alvoTopo, q.deslocTopo + (topo - (cy - R - folga)));
    }
    // a parte de baixo começa em `base`: se o círculo a toca, ela recua para baixo dele
    if (base < H && intersectaCirculo(cx, cy, R, x, base, LARG_COL - 8, H - base)) {
      q.alvoBase = Math.max(q.alvoBase, q.deslocBase + (cy + R + folga - base));
    }
  }

  function circuloRet(cx: number, cy: number, r: number, x: number, y: number, w: number, h: number) {
    const px = Math.max(x, Math.min(cx, x + w));
    const py = Math.max(y, Math.min(cy, y + h));
    return (cx - px) ** 2 + (cy - py) ** 2 < r * r;
  }

  function atualizar(dt: number) {
    tempo += dt;
    if (avisoRecordeT > 0) avisoRecordeT -= dt;
    efeitos8 = efeitos8.filter((f) => tempo - f.t0 < EFEITO[f.tipo].quadros / EFEITO[f.tipo].fps);
    const e = efeitos();
    tod += (todAlvo - tod) * Math.min(1, dt * 0.4);
    if (flash > 0) flash -= dt * 2.5;
    if (tremor > 0) tremor = Math.max(0, tremor - dt * 12);

    // clima e partículas de clima animam sempre
    atualizarClima(dt);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.vida += dt;
      if (p.vida > p.max) {
        parts.splice(i, 1);
        continue;
      }
      p.vy += 400 * dt * (p.tipo ? 1 : 0.4);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    // momentos do Visual: envelhecem e acompanham a coluna, o mundo ou o personagem
    if (momentos.length) {
      const corre = estado === "jogando" ? velocidade() * dt : 0;
      for (const m of momentos) {
        m.idade += dt;
        if (m.alvo && m.alvo.x > -500) {
          m.x = m.alvo.x;
          if (m.vao) {
            const { topo, base } = bordasDaColuna(m.alvo);
            m.y = (topo + base) / 2;
            m.ab = (base - topo) / 2;
          }
        } else if (m.alvo || m.mundo) m.x -= corre;
        if (m.seguir) m.y = jog.y;
      }
      momentos = momentos.filter((m) => m.idade < TEXTOS_MOMENTO[m.id].dur);
    }
    // a execução dos poderes: as rajadas envelhecem (as do mundo correm com ele), cada poder ligado guarda a duração
    // que tinha ao ligar, e, voando, as alturas recentes (os ecos da Absolvição) e os enfeites de quem tem poder ligado
    if (rajadas.length) {
      const corre = estado === "jogando" ? velocidade() * dt : 0;
      for (const r of rajadas) {
        r.idade += dt;
        if (r.mundo) r.x -= corre;
      }
      rajadas = rajadas.filter((r) => r.idade < r.dur);
    }
    for (const [id, v] of ativos) {
      const d = duracaoLigada.get(id);
      if (!d || v > d.ult + 1e-3) duracaoLigada.set(id, { tot: v, ult: v });
      else d.ult = v;
    }
    for (const id of duracaoLigada.keys()) if (!ativos.has(id)) duracaoLigada.delete(id);
    if (estado === "jogando") {
      amostraAbsolvicao -= dt;
      if (amostraAbsolvicao <= 0) {
        amostraAbsolvicao = 0.035;
        ecosAbsolvicao.push(jog.y);
        if (ecosAbsolvicao.length > 12) ecosAbsolvicao.shift();
      }
      enfeiteT -= dt;
      if (enfeiteT <= 0 && !reduzido) {
        enfeiteT = 0.1;
        soltarEnfeites();
      }
    }

    if (estado === "pronto") {
      jog.y = H / 2 - 20 + Math.sin(tempo * 3) * 10;
      jog.fase += dt * 9;
      off += 40 * dt;
      return;
    }
    if (estado === "espectador") {
      seguirNaPista(dt);
      return;
    }
    if (estado === "morrendo") {
      morteT += dt;
      jog.vy += GRAVIDADE * dt;
      jog.y = Math.min(H - CHAO - 12, jog.y + jog.vy * dt);
      // as asas soltas caem à metade da velocidade do pássaro e continuam girando
      for (const a of asasSoltas) {
        a.vy = jog.vy * 0.5;
        a.y = Math.min(H - CHAO - 14, a.y + a.vy * dt);
        a.ang += a.va * dt;
      }
      if (morteT > 0.9) terminarPartida();
      return;
    }
    if (estado !== "jogando") return;

    // poderes
    const pulsos: string[] = [];
    for (const [id, rest] of ativos) {
      const r = rest - dt;
      if (r <= 0) {
        ativos.delete(id);
        if (PODERES_COM_PULSO.includes(id)) pulsos.push(id);
        // melhorias: o contrapeso que vem depois do poder, e a Saída protegida da Absolvição Sumária
        aplicarRessaca(id);
        if (id === "fantasma" && ef("fantasma") > 0) ativos.set("escudo", ef("fantasma"));
      } else ativos.set(id, r);
    }
    for (const [id, rest] of temporarios) {
      if (rest - dt > 0) temporarios.set(id, rest - dt);
      else {
        temporarios.delete(id);
        if (id === "praga") aplicarRessaca("praga");
      }
    }
    for (const [tipo, r] of ressacas) {
      r.resto -= dt;
      if (r.resto <= 0) ressacas.delete(tipo);
    }
    if (atrasoColuna > 0) atrasoColuna -= dt;
    if (pulsos.length) soltarPulso(pulsos);
    // ataques recebidos (jogo online)
    for (const [id, rest] of golpes) {
      if (rest - dt > 0) golpes.set(id, rest - dt);
      else {
        golpes.delete(id);
        corGolpe.delete(id);
        if (id === "homonimo") copia = null;
      }
    }
    if (golpes.has("piscar")) apagaoT += dt;
    if (golpes.has("ligacao")) ligacaoT += dt;
    ampMoveis += ((golpes.has("moveis") ? 34 : 0) - ampMoveis) * Math.min(1, dt * 2);
    const proprio = poderDoPersonagem();
    if (proprio && !ativos.has(proprio.id) && carga < 1) {
      carga = Math.min(1, carga + dt / segundosCarga(proprio.id, melhorias));
      if (carga >= 1) hudT = 0;
    }
    if (autoPoder && proprio) usarPoder();
    // Eco: o sonar pulsa enquanto dura (o momento do Visual)
    if (ativos.has("eco") && (ecoT -= dt) <= 0) {
      ecoT = 0.9;
      // as moedas à frente que o sonar vai achar
      const achadas = moedas.filter((m) => !m.pega && m.x > jog.x - 20 && Math.hypot(m.x - jog.x, m.y - jog.y) < 200).map((m) => [m.x - jog.x, m.y - jog.y] as [number, number]);
      momento("eco", jog.x, jog.y, { alvos: achadas });
    }
    if (jog.graca > 0) jog.graca -= dt;

    // jogador
    relogioJogo += dt;
    surpresa = passoSurpresa(surpresa, relogioJogo, pontos);
    const gravidade = gravidadeAtual();
    jog.vy = Math.min(e.leve ? QUEDA_LEVE : 720, jog.vy + gravidade * dt);
    if (e.leve) guiar(dt);
    jog.y += jog.vy * dt;
    jog.fase += dt * (jog.vy < 0 ? 22 : 8);
    const raio = RAIO * (e.mini ? 0.6 - ef("mini") : 1) * fatorCrescer();
    // Visual das melhorias (nível 3): o rastro do poder ligado fica para trás, nas cores do estilo
    const aura = auraAtiva();
    if (aura && aura.nivel >= 3 && !reduzido && (rastroT -= dt) <= 0) {
      rastroT = 0.06;
      if (parts.length > 320) parts.shift();
      const m = aura.motivo;
      parts.push({ x: jog.x - 14, y: jog.y - 4 + (Math.random() - 0.5) * 18, vx: -velocidade() * 0.6, vy: (Math.random() - 0.5) * 20 - 30, vida: 0, max: 0.6, cor: m.cores[0], detalhe: m.cores[1], tam: 5 + Math.random() * 2, tipo: 0, motivo: m.forma });
    }
    if (jog.y < raio) {
      // bater a cabeça no teto é subir e ser barrado pelo teto
      const batida = jog.vy < 0;
      jog.y = raio;
      jog.vy = 0;
      // Ícaro Liminar: 5 batidas de cabeça no teto em 10 s soltam as asas de cera (ver morrerPeloSol)
      if (batida && personagem.id === "icaro-liminar") {
        batidasTeto = registrarBatida(batidasTeto, relogioJogo);
        if (atingiuBatidas(batidasTeto)) {
          batidasTeto = [];
          morrerPeloSol();
          if (estado !== "jogando") return;
        }
      }
    }
    if (jog.y > H - CHAO - raio) {
      jog.y = H - CHAO - raio;
      if (jog.graca <= 0 && !atravessa(e)) {
        colidiu();
        if (estado === "jogando") jog.vy = IMPULSO * 0.7;
      } else jog.vy = IMPULSO * 0.7;
    }

    // Prescritodáctilo: o empurrão da última batida continua por um tempo, nas colunas que o círculo tocar
    if (ativos.has("pterossauro") && temporarios.has("empurrao")) {
      const { extra } = empurraoPterossauro(nv("pterossauro", "efeito"));
      for (const q of pilares) if (!q.passou && !q.arquivado) empurrarPeloCirculo(q, extra);
    }

    // mundo
    const v = velocidade();
    off += v * dt;
    prog += (v * dt) / ESPACO;
    if (marcaRecordeX !== null) marcaRecordeX -= v * dt;
    for (const p of pilares) {
      p.x -= v * dt;
      if (p.garras && p.x < W - 40) {
        p.garras = false;
        garrasNaColuna(p);
        continue;
      }
      if (p.arquivado) {
        // a coluna arquivada não aparece: o momento do Arquivamento mostra onde ela estaria
        if (p.x < W * 0.72 && primeiraVez(p, "arquivo")) momentoNaColuna("arquivamento", p);
        continue;
      }
      if ((p.mov || ampMoveis > 0.5) && !e.congelar) p.fase += dt * 1.6 * (1 + ressaca("ressaca-moveis"));
      // as melhorias mexem no vão: Mais aberto (Trânsito em Julgado), rachadas mais estreitas (Presunção) e a ressaca
      // do Equilíbrio
      const alvoAb =
        (p.rachada ? aberturaBase() * (2 / 3) - (e.presuncao ? contra("presuncao", "rachada-estreita") : 0) : aberturaBase()) +
        (e.congelar ? 34 + ef("congelar") : 0) +
        (e.equilibrio ? 36 : 0) +
        (golpes.has("crescer") ? VAO_CRESCER : 0) -
        ressaca("ressaca-vaos");
      p.abertura += (alvoAb - p.abertura) * Math.min(1, dt * 3);
      // Vãos alinhados (Equilíbrio): o vão se aproxima do meio enquanto dura, e depois volta
      const alvoVao = e.equilibrio ? p.vao0 + ((H - CHAO) / 2 - p.vao0) * ef("equilibrio") : p.vao0;
      p.vao += (alvoVao - p.vao) * Math.min(1, dt * 3);
      if (!p.passou && p.x < jog.x - LARG_COL / 2) {
        p.passou = true;
        nPilares++;
        xpRun += MULTIPLICADOR_XP[nivel] * (ativos.has("sabedoria") ? 2 + ef("sabedoria") : 1) * fatorXp(ligados(), melhorias);
        const antesDaColuna = pontos;
        if (golpes.has("metade")) {
          // Crime continuado (ataque): a coluna vale metade; as metades somam
          fracMetade += pontosDaColuna(e, p) / 2;
          const inteiros = Math.floor(fracMetade);
          fracMetade -= inteiros;
          pontos += inteiros;
        } else pontos += pontosDaColuna(e, p);
        // a execução: quanto a coluna rendeu, quando um poder multiplica (sem a trilha Visual, que tem o momento dela) ou
        // o Crime continuado divide; e a XP em dobro da Sabedoria
        const semVisual = (id: string) => nv(id, "visual") === 0;
        if (golpes.has("metade")) rajada({ tipo: "texto", x: p.x, y: p.vao, dur: 0.9, cor: corGolpe.get("metade") ?? "#ffffff", texto: "½", tam: 22, mundo: true });
        else if ((e.dobro && semVisual("dobro")) || (e.dosimetria && semVisual("dosimetria")) || (e.foco && semVisual("foco")))
          rajada({ tipo: "texto", x: p.x, y: p.vao, dur: 0.9, cor: "#ffe08a", texto: `+${pontos - antesDaColuna}`, tam: 22, mundo: true });
        if (e.sabedoria && semVisual("sabedoria")) rajada({ tipo: "texto", x: p.x, y: p.vao + 26, dur: 0.9, cor: "#c9c0ff", texto: "XP×2", tam: 15, mundo: true });
        // os momentos do Visual de cada coluna passada
        if (e.dobro) momentoNaColuna("dobro", p);
        if (e.dosimetria) momentoNaColuna("dosimetria", p);
        if (e.foco) momentoNaColuna("foco", p);
        if (e.sabedoria) momentoNaColuna("sabedoria", p);
        const antesMarca = marcaRecordeX;
        marcaRecordeX = marcarRecorde(marcaRecordeX, pontos, recordeAtual, p.x);
        if (antesMarca === null && marcaRecordeX !== null) celebrarRecorde();
        if (nPilares % 8 === 0) mudarSegmento();
      }
      // galope: a coluna que ainda não passou se recolhe à medida que chega; a batida de asas empurra as partes dela
      // para fora do círculo (ver empurrarPeloCirculo), e elas assentam no novo lugar com um quique
      if (!p.passou) {
        // Passada longa (Galope): as colunas começam a se recolher mais longe
        const distancia = (p.x - jog.x) / (e.galope ? 1 + ef("galope") : 1);
        const mola = molaRecolhimento(p.recolhido, p.velRecolhido, alvoRecolhimento(distancia, e.galope), dt);
        p.recolhido = mola.x;
        p.velRecolhido = mola.v;
        const cima = passoMola(p.deslocTopo, p.velTopo, p.alvoTopo, dt, 0, RECUO_MAX);
        p.deslocTopo = cima.x;
        p.velTopo = cima.v;
        const baixo = passoMola(p.deslocBase, p.velBase, p.alvoBase, dt, 0, RECUO_MAX);
        p.deslocBase = baixo.x;
        p.velBase = baixo.v;
        if (e.galope && p.recolhido > 0.25 && primeiraVez(p, "galope")) momentoNaColuna("galope", p);
      }
      const { topo, base } = bordasDaColuna(p);
      const hx = p.x - LARG_COL / 2 + 4;
      if (
        (topo > -50 && circuloRet(jog.x, jog.y, raio - 2, hx, -50, LARG_COL - 8, topo + 50)) ||
        (base < H && circuloRet(jog.x, jog.y, raio - 2, hx, base, LARG_COL - 8, H))
      ) {
        if (p.rachada) {
          if (!p.penalizada) {
            p.penalizada = true;
            efeito8("destroco", p.x, jog.y);
            if (!e.presuncao) penalizar();
            else momento("presuncao", p.x, jog.y, { alvo: p });
          }
        } else {
          if (atravessa(e) && ativos.has("fantasma") && primeiraVez(p, "fantasma")) momento("fantasma", p.x, jog.y, { alvo: p });
          colidiu(p);
          if (estado !== "jogando") return;
        }
      }
    }
    pilares = pilares.filter((p) => p.x > -LARG_COL);
    // sem nenhuma coluna (as Garras podem quebrar todas de uma vez), a próxima surge logo na borda
    const ultimoX = pilares.length ? pilares[pilares.length - 1].x : -Infinity;
    // a Força da Prescrição atrasa a próxima coluna
    if (atrasoColuna <= 0 && ultimoX < W + 40 - ESPACO + LARG_COL) novoPilar(Math.max(W + 60, ultimoX + ESPACO));

    for (const m of moedas) {
      m.x -= v * dt;
      m.fase += dt * 6;
      if (m.pega) continue;
      const dx = jog.x - m.x;
      const dy = jog.y - m.y;
      const d2 = dx * dx + dy * dy;
      // Galope (contrapeso): a moeda que entra na tela pode sumir
      if (!m.vista && m.x <= W) {
        m.vista = true;
        if (e.galope && Math.random() < contra("galope", "moedas-somem")) {
          m.pega = true;
          explosao(m.x, m.y, 5, ["#ffffff"], 80);
          continue;
        }
      }
      // Alcance (Vade Mecum): o ímã puxa de mais longe
      const raioIma = 170 * (ativos.has("ima") ? 1 + ef("ima") : 1);
      if (e.ima && d2 < raioIma * raioIma) {
        const d = Math.sqrt(d2) || 1;
        m.x += (dx / d) * 420 * dt;
        m.y += (dy / d) * 420 * dt;
      }
      // Inquérito e Penhora on-line: toda moeda que entra na tela é recolhida; Garras de ouro (Voo do Grifo) pegam de longe
      const naTela = m.x >= 0 && m.x <= W;
      const inquerito = ativos.has("inquerito") && naTela;
      const penhora = temporarios.has("penhora") && naTela;
      const alcance = raio + 10 + (ativos.has("voo") ? ef("voo") : 0);
      if (inquerito || penhora || d2 < alcance ** 2) {
        m.pega = true;
        // Moedas em dobro (Concurso Material)
        nMoedas += e.dobro && Math.random() < ef("dobro") ? 2 : 1;
        pontos += inquerito
          ? valorMoedaInquerito(nv("inquerito", "efeito"))
          : penhora
            ? 2 + fo("penhora")
            : e.foco
              ? Math.round(3 + ef("foco"))
              : e.dobro
                ? 2
                : 1;
        // Indiciamento (Inquérito): cada moeda recolhida rende XP
        if (inquerito) xpRun += ef("inquerito");
        if (inquerito) momento("inquerito", m.x, m.y);
        else if (penhora) momento("penhora", m.x, m.y);
        else if (ativos.has("ima")) momento("ima", m.x, m.y);
        som.moeda();
        efeito8("faisca", m.x, m.y);
        explosao(m.x, m.y, 8, [tema.paleta.moeda[0], "#ffffff"], 140);
        sugarMoeda(m.x, m.y);
      }
    }
    moedas = moedas.filter((m) => !m.pega && m.x > -30);

    // mísseis recebidos (Honorários indeferidos, Mandado de prisão): batem como uma coluna
    for (const m of misseis) {
      passoMissil(m, dt, v);
      if (m.fim || m.aviso > 0) continue;
      if ((m.x - jog.x) ** 2 + (m.y - jog.y) ** 2 < (raio + RAIO_MISSIL) ** 2) {
        m.fim = true;
        explosao(m.x, m.y, 22, ["#8e44ad", "#f1c40f", "#ffffff"], 240);
        efeito8("explosao", m.x, m.y);
        colidiu();
        if (estado !== "jogando") return;
      }
    }
    misseis = misseis.filter((m) => !m.fim);
    if (copia) atualizarCopia(copia, dt, raio, gravidade, e);
    // os ataques voando até você: valem quando chegam
    for (const pj of projeteis) {
      pj.t += dt;
      if (pj.t >= pj.dur) {
        pj.t = -1;
        aplicarAtaque(pj.a, pj.tomadas);
      }
    }
    projeteis = projeteis.filter((pj) => pj.t >= 0);
    // moedas sugadas: cada voo avança e, ao chegar, o contador sobe (ver enviarHud)
    voos = voos.filter((v) => !avancarVoo(v, dt));

    for (const o of orbes) {
      o.x -= v * dt;
      if (o.amp) o.y = o.y0 + Math.sin(tempo * 3 + o.fase) * o.amp;
      if (!o.pego && (jog.x - o.x) ** 2 + (jog.y - o.y) ** 2 < (raio + 16) ** 2) {
        o.pego = true;
        explosao(o.x, o.y, 16, [o.poder.cor, "#ffffff"], 180);
        perguntar("poder", o.poder);
        return;
      }
    }
    orbes = orbes.filter((o) => !o.pego && o.x > -30);

    hudT -= dt;
    if (hudT <= 0) {
      hudT = 0.1;
      enviarHud();
    }
  }

  function mudarSegmento() {
    segmento++;
    todAlvo = (1 + segmento * 0.8) % 4;
    if (todAlvo < tod - 0.5) tod -= 4; // continua girando o ciclo sem voltar
    if (tema.climaFixo) {
      clima = tema.climaFixo === "chuva" && Math.random() < 0.35 ? "tempestade" : tema.climaFixo;
      return;
    }
    const r = Math.random();
    clima = r < 0.4 ? "limpo" : r < 0.55 ? "chuva" : r < 0.68 ? "neve" : r < 0.82 ? "folhas" : r < 0.92 ? "tempestade" : "neblina";
  }

  function atualizarClima(dt: number) {
    const alvo = reduzido ? 0 : clima === "limpo" || clima === "neblina" ? 0 : clima === "tempestade" ? 140 : clima === "folhas" ? 26 : 90;
    while (gotas.length < alvo) gotas.push({ x: Math.random() * W, y: Math.random() * H, v: 0, s: Math.random(), r: Math.random() * 6 });
    if (gotas.length > alvo) gotas.length = alvo;
    const vento = velocidade();
    for (const g of gotas) {
      if (clima === "chuva" || clima === "tempestade") {
        g.y += (700 + g.s * 300) * dt;
        g.x -= (120 + vento * 0.3) * dt;
      } else if (clima === "neve") {
        g.y += (50 + g.s * 40) * dt;
        g.x += Math.sin(tempo + g.s * 10) * 20 * dt - vento * 0.2 * dt;
      } else {
        g.y += (60 + g.s * 60) * dt;
        g.x -= (120 + g.s * 120) * dt;
        g.r += dt * 3;
      }
      if (g.y > H) {
        g.y = -10;
        g.x = Math.random() * (W + 200);
      }
      if (g.x < -20) g.x = W + Math.random() * 100;
    }
    if (clima === "tempestade") {
      proxRaio -= dt;
      if (proxRaio <= 0) {
        proxRaio = 4 + Math.random() * 5;
        flash = reduzido ? 0.3 : 1;
        som.trovao();
      }
    }
  }

  /** Onde fica o contador de moedas do HUD, em coordenadas lógicas; null enquanto o HUD não está na tela. */
  function alvoDoContador(): { x: number; y: number } | null {
    const r = host.alvoMoedas?.();
    const cv = canvas.getBoundingClientRect();
    if (!r || !cv.width || !cv.height) return null;
    return { x: ((r.left + r.width / 2 - cv.left) / cv.width) * W, y: ((r.top + r.height / 2 - cv.top) / cv.height) * H };
  }

  /**
   * Onde a linha do recorde aparece antes de o pássaro passar: a próxima coluna não passada, se a pontuação dela
   * já quebra o recorde (é a mesma conta de marcarRecorde, na passagem). Depois de passada, vale a marca.
   */
  function previsaoRecordeX(): number | null {
    if (marcaRecordeX !== null) return null;
    let proxima: Pilar | null = null;
    for (const q of pilares) if (!q.passou && !q.arquivado && (proxima === null || q.x < proxima.x)) proxima = q;
    if (proxima === null) return null;
    return quebrouRecorde(pontos + pontosDaColuna(efeitos(), proxima), recordeAtual) ? proxima.x : null;
  }

  /** Recorde quebrado: aviso no alto da tela e um estouro de partículas nas duas pontas da linha. */
  function celebrarRecorde() {
    avisoRecordeT = DURACAO_AVISO;
    if (marcaRecordeX === null) return;
    const cores = [tema.paleta.recorde.cor, "#ffffff"];
    explosao(marcaRecordeX, 60, 26, cores, 230);
    explosao(marcaRecordeX, H - CHAO - 60, 26, cores, 230);
  }

  /** Quem tem moedas no desenho manda a moeda pega voar até o contador, em vez de só somar (ver sucao.ts). */
  function sugarMoeda(x: number, y: number, atraso = 0) {
    if (!personagem.moedas || voos.length >= LIMITE_VOOS) return;
    const alvo = alvoDoContador();
    if (alvo) voos.push(criarVoo(x, y, alvo.x, alvo.y, atraso, Math.random()));
  }

  function enviarHud() {
    const proprio = PODERES.find((q) => q.personagem === personagem.id);
    const hud: Hud = {
      pontos,
      vidas,
      // as moedas que ainda voam ao contador só entram na conta quando chegam
      moedas: Math.max(0, nMoedas - voos.length),
      moeda: tema.paleta.moeda,
      poderes: [...ativos]
        .filter(([id]) => id !== proprio?.id)
        .map(([id, r]) => {
          const p = poderPorId(id);
          return { id, nome: p.nome, icone: tema.id === "pixel" ? iconePoder(id) : p.icone, restante: Math.min(1, Math.max(0, r / duracaoPoder(p, melhorias))) };
        }),
      poderProprio: proprio && {
        nome: proprio.nome,
        icone: tema.id === "pixel" ? iconePoder(proprio.id) : proprio.icone,
        cor: proprio.cor,
        estado: ativos.has(proprio.id) ? "ativo" : carga >= 1 ? "pronto" : "carregando",
        barra: ativos.has(proprio.id) ? Math.min(1, (ativos.get(proprio.id) ?? 0) / duracaoPoder(proprio, melhorias)) : carga,
        segundos: Math.ceil(ativos.get(proprio.id) ?? 0),
      },
      aviso: aviso && performance.now() < avisoAte ? aviso : undefined,
    };
    host.hud(hud);
  }

  // ---------------- desenho ----------------
  /** A coluna do estilo, para os momentos que a desenham de novo (a que é arquivada, a que vira pó…). */
  const colunaDoEstilo = (cx: Ctx, len: number, v: number) =>
    tema.coluna ? tema.coluna(cx, LARG_COL, len, v, false, tema, tempo) : colunaGrega(cx, LARG_COL, len, v, false, tema);
  /** O que os momentos e as mecânicas do poder `id` precisam saber da cena. */
  function cenaDe(id: IdPoder): CenaMomento {
    const motivo = motivoDe(id);
    return { tema, cores: coresAura(motivo.cores[0], tema), motivo, dono: poderPorId(id).personagem, jogador: personagem.id, icone: arteDoPoder(id), t: tempo, altura: H, largura: W, coluna: colunaDoEstilo };
  }
  // ---------------- a execução dos poderes (execucao.ts) ----------------
  /** Os enfeites que saem enquanto o poder dura (só com os efeitos completos): penas, faíscas das ferraduras, cera. */
  function soltarEnfeites() {
    const { x, y } = jog;
    const sorte = Math.random();
    if (ativos.has("voo") || (ativos.has("leve") && sorte < 0.5))
      rajada({ tipo: "pena", x: x - 8 + Math.random() * 16, y: y + 4, dur: 1.3, cor: "#f0c97f", vx: -50 - Math.random() * 50, vy: 25 + Math.random() * 25 });
    if (ativos.has("galope")) {
      // as faíscas das ferraduras e a poeira do galope, ficando para trás
      rajada({ tipo: "faisca", x: x - 18, y: y + 12, dur: 0.5, cor: "#ffd27a", vx: -160 - Math.random() * 90, vy: (Math.random() - 0.5) * 70, tam: 5 + Math.random() * 4 });
      if (sorte < 0.6) rajada({ tipo: "poeira", x: x - 20, y: y + 16, dur: 0.7, cor: "#e8d2a6", vx: -120, vy: -12 });
    }
    if (ativos.has("asas-de-cera") && sorte < 0.35) rajada({ tipo: "gota", x: x - 6 + Math.random() * 12, y: y + 8, dur: 0.7, cor: "#f5e6b0" });
    if (ativos.has("pterossauro") && sorte < 0.3)
      rajada({ tipo: "pena", x: x - 6, y: y + 4, dur: 1.1, cor: "#7f9a78", vx: -90 - Math.random() * 40, vy: 10 + Math.random() * 30 });
    if (ativos.has("sabedoria") && sorte < 0.25)
      rajada({ tipo: "faisca", x: x + (Math.random() - 0.5) * 100, y: y + (Math.random() - 0.5) * 80, dur: 0.8, cor: "#fff1b0", vx: 0, vy: -10, tam: 4 });
  }
  /** O seu ataque saindo (jogo online): uma bola de luz na sua cor até cada adversário (ou à frente, se ninguém aparece). */
  function lancarAtaque(cor = "#ffffff") {
    const agora = performance.now();
    const alvos = fantasmas
      .filter((f) => f.vivo && !f.aliado)
      .map((f): [number, number] => {
        const pf = posFantasma(f, agora);
        return [Math.max(-20, Math.min(W + 20, jog.x + (pf.p - prog) * ESPACO)), pf.y * (H - CHAO)];
      });
    rajada({ tipo: "lancamento", x: jog.x, y: jog.y, dur: 0.75, cor, alvos: alvos.length ? alvos : [[W + 20, jog.y]] });
  }
  const colunaExec = (q: Pilar): ColunaExec => {
    const { topo, base } = bordasDaColuna(q);
    return { x: q.x, topo, base, chao: H - CHAO, larg: LARG_COL };
  };
  /** A execução nas colunas: o gelo, o vão equilibrado, a rachada inocente, a arquivada, as que se mexem e as da Emenda. */
  function desenharExecucaoColunas(c: Ctx) {
    if (estado === "espectador") return;
    const gelo = ativos.has("congelar") && nv("congelar", "visual") === 0;
    const equilibrio = ativos.has("equilibrio");
    const presuncao = ativos.has("presuncao");
    const arquivo = nv("arquivamento", "visual") === 0;
    const corMoveis = golpes.has("moveis") ? corGolpe.get("moveis") : undefined;
    for (const q of pilares) {
      if (q.x < -LARG_COL || q.x > W + LARG_COL) continue;
      if (q.arquivado) {
        if (arquivo) colunaArquivada(c, colunaExec(q), "#a88a5c");
        continue;
      }
      if (q.recolhido >= 0.98) continue;
      const col = colunaExec(q);
      if (gelo) geloNaColuna(c, col);
      if (q.passou) continue;
      if (equilibrio) vaoEquilibrado(c, col, "#d9a441", tempo, reduzido);
      if (presuncao && q.rachada) rachadaInocente(c, col);
      if (corMoveis) setaMovel(c, col, corMoveis, tempo, reduzido);
      if (q.marca && q.rachada) bilheteEmenda(c, col, q.marca);
    }
  }
  /**
   * A execução atrás do personagem: o relógio do Prazo, as estrelas da coruja, o halo e as asas douradas (e a guia), o
   * sonar e o campo do ímã, o alcance da batida, o contorno do tamanho de antes, os ecos da Absolvição e o gêmeo do
   * Concurso Material.
   */
  function desenharExecucaoAtras(c: Ctx, sb: number) {
    if (estado === "espectador") return;
    const { x, y } = jog;
    const e = efeitos();
    const esc = (e.mini ? 0.6 - ef("mini") : 1) * fatorCrescer();
    if (ativos.has("lento")) relogioPrazo(c, x, y - 2, 46, restoDe("lento"), "#8f7ad6");
    if (ativos.has("sabedoria")) estrelasCoruja(c, x, y, "#8b80d8", tempo, reduzido);
    if (e.leve) haloDourado(c, x, y, tempo, reduzido, ativos.has("voo"));
    const guiaDe = ativos.has("voo") ? "voo" : ativos.has("leve") ? "leve" : null;
    if (guiaDe && nv(guiaDe, "visual") === 0 && estado === "jogando") {
      const proximas = pilares.filter((q) => !q.passou && !q.arquivado && q.x > x && q.x < W + 60).sort((a, b) => a.x - b.x).slice(0, 2);
      guiaSimples(
        c,
        x,
        y,
        proximas.map((q): [number, number] => {
          const { topo, base } = bordasDaColuna(q);
          return [q.x, (topo + base) / 2];
        }),
        tempo,
        reduzido,
      );
    }
    if (ativos.has("eco")) sonar(c, x, y, 170, "#8a76c0", tempo, reduzido);
    const imaLigado: IdPoder | null = ativos.has("eco") ? "eco" : ativos.has("ima") ? imaDe : null;
    if (imaLigado) {
      const raio = 170 * (ativos.has("ima") ? 1 + ef("ima") : 1);
      const cor = imaLigado === "eco" ? "#8a76c0" : imaLigado === "tesouro" ? "#e0a526" : "#e25b5b";
      // as linhas até as moedas só sem a trilha Visual (que desenha as dela)
      const linhas =
        nv(imaLigado, "visual") === 0 && estado === "jogando"
          ? moedas.filter((m) => !m.pega && (m.x - x) ** 2 + (m.y - y) ** 2 < raio * raio).map((m): [number, number] => [m.x, m.y])
          : null;
      campoIma(c, x, y, raio, cor, tempo, reduzido, linhas);
    }
    if (ativos.has("asas-de-cera")) alcanceBatida(c, x, y, RAIO_BATIDA * (1 + ef("asas-de-cera")), "#f5e6b0");
    if (ativos.has("pterossauro")) alcanceBatida(c, x, y, RAIO_BATIDA, "#9fc29a");
    if (e.mini) contornoMini(c, x, y - 2, 34, "#4fb38a", tempo, reduzido);
    const inclina = Math.max(-0.45, Math.min(1.1, jog.vy / 650));
    if (e.fantasma) {
      brilho(c, x, y, 48, "#e8eef7", 0.35);
      // os ecos: onde você estava há pouco, ficando para trás com o mundo
      if (!reduzido) {
        const v = estado === "jogando" ? velocidade() : 0;
        for (const [i, a] of [
          [3, 0.28],
          [6, 0.17],
          [9, 0.09],
        ] as const) {
          const ey = ecosAbsolvicao[ecosAbsolvicao.length - 1 - i];
          if (ey === undefined) continue;
          c.save();
          c.globalAlpha = a;
          c.translate(x - i * 0.035 * v, ey);
          c.rotate(inclina);
          c.scale(esc, esc);
          desenharPersonagem(c, personagem.id, tema, jog.fase, tempo, sb, e.sabedoria, semAsas);
          c.restore();
        }
      }
    }
    // Concurso Material: o gêmeo (o segundo crime) voando junto, um pouco atrás
    if (e.dobro) {
      c.save();
      c.globalAlpha = 0.38;
      c.translate(x - 22, y + 10 + (reduzido ? 0 : Math.sin(tempo * 3) * 3));
      c.rotate(inclina);
      c.scale(esc * 0.85, esc * 0.85);
      desenharPersonagem(c, personagem.id, tema, jog.fase + 1.2, tempo, sb, e.sabedoria, semAsas);
      c.restore();
    }
  }
  /** A execução na frente: a bolha do Habeas Corpus, o pomodoro, as setas do Agravo, a lupa, as etiquetas e os ataques. */
  function desenharExecucaoFrente(c: Ctx) {
    if (estado === "espectador") return;
    const { x, y } = jog;
    const e = efeitos();
    const esc = (e.mini ? 0.6 - ef("mini") : 1) * fatorCrescer();
    if (e.escudo) bolhaEscudo(c, x, y - 2, 37 * esc, tempo, Math.min(1, (ativos.get("escudo") ?? 0) / 10), reduzido);
    if (ativos.has("foco")) pomodoro(c, x, y - 2, 42 * esc, restoDe("foco"));
    if (ativos.has("agravo")) setasAgravo(c, x, y - 2, 47 * esc, "#c9a64a", tempo, reduzido);
    if (ativos.has("inquerito") && nv("inquerito", "visual") === 0) lupaRondando(c, x, y, "#3f6fa8", tempo, reduzido);
    // as etiquetas dos multiplicadores ligados, empilhadas ao lado
    const etiquetas: [string, string][] = [];
    if (e.dobro) etiquetas.push(["×2", "#c98a2e"]);
    if (e.dosimetria) etiquetas.push(["+3", "#8a6a45"]);
    if (e.foco) etiquetas.push(["×3", "#d84a3a"]);
    if (e.sabedoria) etiquetas.push(["XP×2", "#6f63b8"]);
    if (golpes.has("metade")) etiquetas.push(["½", corGolpe.get("metade") ?? "#555555"]);
    etiquetas.forEach(([texto, cor], i) => selo(c, x + 36 * esc, y - 34 * esc - i * 21, texto, cor));
    // os ataques que duram (jogo online), na cor de quem lançou
    if (golpes.has("crescer")) boleto(c, x + 8 * esc, y, corGolpe.get("crescer") ?? "#c0392b", tempo, reduzido);
    if (golpes.has("acelerar")) relogioPressa(c, x, y - 6 * (esc - 1), corGolpe.get("acelerar") ?? "#e67e22", tempo, reduzido);
    if (golpes.has("pesado")) pesosDeChumbo(c, x, y + 6 * esc, corGolpe.get("pesado") ?? "#555555", tempo, reduzido);
    if (golpes.has("fraco")) fitaVermelha(c, x, y - 2, esc, corGolpe.get("fraco") ?? "#95a5a6");
  }
  /** A execução na tela: as molduras de cor (o mundo lento, a noite da coruja, o frio do gelo, a pressa do prazo). */
  function desenharVinhetas(c: Ctx) {
    if (estado === "espectador") return;
    // uma moldura de cada vez (a tela inteira pesa): o ataque primeiro, depois o gelo, o tempo lento e a noite
    const pressa = golpes.has("acelerar") ? corGolpe.get("acelerar") : undefined;
    if (pressa) vinheta(c, W, H, pressa, reduzido ? 0.22 : 0.18 + 0.08 * Math.sin(tempo * 4));
    else if (ativos.has("congelar")) vinheta(c, W, H, "#9fe0f0", 0.3);
    else if (ativos.has("lento")) vinheta(c, W, H, "#6f5bc0", 0.28);
    else if (ativos.has("sabedoria")) vinheta(c, W, H, "#1b1540", 0.38);
  }

  /**
   * O que os poderes ligados fazem, desenhado enquanto duram (trilha Visual): o caminho da guia das Asas de Ouro e do
   * Voo do Grifo até os próximos vãos, as linhas do ímã até as moedas, a lupa do Inquérito e a geada das colunas paradas.
   */
  function desenharMecanicas(c: Ctx) {
    if (reduzido || estado !== "jogando") return;
    const lista: [IdPoder, DadosMecanica][] = [];
    const guiaDe: IdPoder | null = ativos.has("voo") ? "voo" : ativos.has("leve") ? "leve" : null;
    if (guiaDe && nv(guiaDe, "visual") > 0) {
      const proximas = pilares.filter((q) => !q.passou && !q.arquivado && q.x > jog.x && q.x < W + 120).sort((a, b) => a.x - b.x).slice(0, 2);
      lista.push([guiaDe, { x: jog.x, y: jog.y, alvos: proximas.map((q) => { const { topo, base } = bordasDaColuna(q); return [q.x, (topo + base) / 2, (base - topo) / 2]; }) }]);
    }
    const imaLigado: IdPoder | null = ativos.has("eco") ? "eco" : ativos.has("ima") ? imaDe : null;
    if (imaLigado && nv(imaLigado, "visual") > 0) {
      const raio = 170 * (ativos.has("ima") ? 1 + ef("ima") : 1);
      const perto = moedas.filter((m) => !m.pega && (m.x - jog.x) ** 2 + (m.y - jog.y) ** 2 < raio * raio);
      lista.push([imaLigado, { x: jog.x, y: jog.y, raio, alvos: perto.map((m) => [m.x, m.y, 0]) }]);
    }
    if (ativos.has("inquerito") && nv("inquerito", "visual") > 0)
      lista.push(["inquerito", { x: jog.x, y: jog.y, alvos: [[W - 70, (H - CHAO) * (0.5 + 0.32 * Math.sin(tempo * 1.3)), 0]] }]);
    // a geada fica depois que a do momento (ao ativar) cresceu
    const congelar = ativos.get("congelar");
    if (congelar !== undefined && nv("congelar", "visual") > 0 && duracaoPoder(poderPorId("congelar"), melhorias) - congelar > 0.45) {
      const naTela = pilares.filter((q) => !q.arquivado && q.x > -LARG_COL && q.x < W + LARG_COL);
      lista.push(["congelar", { x: jog.x, y: jog.y, alvos: naTela.map((q) => { const { topo, base } = bordasDaColuna(q); return [q.x, (topo + base) / 2, (base - topo) / 2]; }) }]);
    }
    // as colunas arquivadas que ainda não foram para a pasta (o poder já pode ter acabado)
    if (nv("arquivamento", "visual") > 0) {
      const esperando = pilares.filter((q) => q.arquivado && q.x > -LARG_COL && q.x < W + LARG_COL && !colunasComMomento.get(q)?.has("arquivo"));
      if (esperando.length)
        lista.push(["arquivamento", { x: jog.x, y: jog.y, alvos: esperando.map((q) => { const { topo, base } = bordasDaColuna(q); return [q.x, (topo + base) / 2, (base - topo) / 2, q.variante]; }) }]);
    }
    for (const [id, d] of lista) desenharMecanica(c, id, nv(id, "visual"), d, cenaDe(id));
  }
  /** Os momentos do Visual na camada pedida: a aparição atrás do personagem, o resto na frente. */
  function desenharMomentos(c: Ctx, camada: Camada) {
    for (const m of momentos) {
      const cena = cenaDe(m.id);
      // os do personagem e das moedas um pouco maiores que o desenho dele; os de coluna, na medida da coluna (e o raio do
      // chifre, que vai até ela)
      desenharMomento(c, m, cena, camada, TEXTOS_MOMENTO[m.id].ancora === "coluna" || m.id === "chifre" ? 1 : 1.2);
    }
  }

  /**
   * Os outros jogadores, transparentes, onde estão na pista em relação a você: a mesma coluna da pista fica no mesmo
   * lugar da tela para todos. Quem está fora da tela vira uma seta na borda, com quantas colunas à frente (ou atrás).
   */
  function desenharFantasmas(c: Ctx, sb: number) {
    const agora = performance.now();
    const seguidoId = estado === "espectador" ? seguido()?.id : undefined;
    for (const f of fantasmas) {
      if (!f.vivo || f.id === seguidoId) continue;
      const pos = posFantasma(f, agora);
      const pf = pos.p;
      const x = jog.x + (pf - prog) * ESPACO;
      const y = Math.max(20, Math.min(H - CHAO - 20, pos.y * (H - CHAO)));
      if (x > -30 && x < W + 30) {
        // as asas batem rápido subindo e devagar caindo, como as suas
        const vy = Math.min(f.voo.vmax, f.voo.vy + f.voo.g * Math.min(4, (agora - f.t) / 1000));
        c.save();
        c.globalAlpha = 0.32;
        c.translate(x, y);
        c.rotate(f.voo.parado ? 0 : Math.max(-0.45, Math.min(1.1, (vy * (H - CHAO)) / 650)));
        c.scale(0.9, 0.9);
        desenharPersonagem(c, f.personagem, tema, tempo * (vy < 0 ? 22 : 8), tempo, sb);
        c.restore();
        etiqueta(c, x, y - 32, f.voo.parado ? `${f.nome} ?` : f.nome, f.cor, 0.7);
      } else {
        const lado = x >= W + 30 ? 1 : -1;
        // abaixo da faixa do HUD (os poderes e os contadores)
        setaFora(c, lado === 1 ? W - 14 : 14, Math.max(90, y), lado, f.nome, Math.round(pf - prog), f.cor, 0.75);
      }
    }
  }

  function desenhar() {
    const alvo = tema.escala && lowCtx ? lowCtx : ctx;
    if (tema.escala && lowCtx && low) {
      const s = low.height / H;
      lowCtx.setTransform(s, 0, 0, s, 0, 0);
      lowCtx.imageSmoothingEnabled = false;
    } else ctx.setTransform(escala, 0, 0, escala, 0, 0);
    const c = alvo;
    c.save();
    if (tremor > 0) c.translate(Math.sin(tempo * 7) * tremor * 0.5, Math.cos(tempo * 5) * tremor * 0.5);
    const t = ((tod % 4) + 4) % 4;
    const p = tema.paleta;
    const sb = tema.escala && low ? low.height / H : 1;

    // céu
    const [ceuTopo, ceuBaixo] = [ciclo(p.ceu.map((x) => x[0]), t), ciclo(p.ceu.map((x) => x[1]), t)];
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, ceuTopo);
    g.addColorStop(1, ceuBaixo);
    c.fillStyle = g;
    c.fillRect(-20, -20, W + 40, H + 40);

    // estrelas
    const noite = Math.max(0, 1 - Math.abs(t - 3) * 1.4);
    if (noite > 0.02) {
      c.fillStyle = p.estrelas;
      for (const [sx, sy, sp] of estrelas) {
        c.globalAlpha = noite * (0.4 + 0.6 * Math.abs(Math.sin(tempo * 1.5 + sp * 10)));
        c.fillRect(sx * W, sy * H, 2, 2);
      }
      c.globalAlpha = 1;
    }

    // a surpresa do estilo, no fundo (atrás das colunas); com movimento reduzido, não aparece. O cenário pode
    // desenhá-la entre as camadas dele; se não desenhar, ela sai logo depois do cenário
    const fs = reduzido ? null : progressoSurpresa(surpresa, relogioJogo);
    let surpresaFeita = false;
    const desenharSurpresa =
      fs !== null && tema.surpresa
        ? () => {
            if (surpresaFeita) return;
            surpresaFeita = true;
            c.save();
            tema.surpresa?.(c, W, H, fs, tempo, tema);
            c.restore();
          }
        : undefined;
    tema.decor?.(c, W, H, off, t, tempo, tema, desenharSurpresa);
    desenharSurpresa?.();

    // colunas
    for (const q of pilares) {
      if (q.arquivado) continue;
      const { topo, base } = bordasDaColuna(q);
      const desenhaCol = tema.coluna ?? ((cx: Ctx, w: number, len: number, v: number, qb: boolean) => colunaGrega(cx, w, len, v, qb, tema));
      // com o recolhimento, cada metade some pela borda da tela: desenha só o que ainda aparece
      if (base < H) {
        c.save();
        c.translate(q.x, base);
        const desenhaBaixo = () => desenhaCol(c, LARG_COL, H - base, q.variante, q.quebradaBaixo, tema, tempo);
        if (q.rachada) desenharRacha(c, desenhaBaixo, H - base, q, "baixo", tema);
        else desenhaBaixo();
        c.restore();
      }
      if (topo > -20) {
        c.save();
        c.translate(q.x, topo);
        c.scale(1, -1);
        const desenhaCima = () => desenhaCol(c, LARG_COL, topo + 20, (q.variante + 1) % 3, q.quebradaCima, tema, tempo);
        if (q.rachada) desenharRacha(c, desenhaCima, topo + 20, q, "cima", tema);
        else desenhaCima();
        c.restore();
      }
    }

    // chão
    const yChao = H - CHAO;
    if (tema.chao) tema.chao(c, W, H, yChao, off, tema, t);
    else {
      c.fillStyle = p.chao;
      c.fillRect(0, yChao, W, CHAO);
      c.fillStyle = p.chaoLinha;
      c.fillRect(0, yChao, W, 4);
      for (let x = -(off % 48); x < W; x += 48) c.fillRect(x, yChao + 12, 24, 3);
    }
    // os letreiros da surpresa, na frente das colunas
    if (fs !== null && tema.surpresaFrente) {
      c.save();
      tema.surpresaFrente(c, W, H, fs, tempo, tema);
      c.restore();
    }

    // linha do recorde: de cima a baixo, já na coluna que vai quebrar o recorde (antes de ser passada)
    const xLinha = marcaRecordeX ?? previsaoRecordeX();
    if (xLinha !== null && xLinha > -20 && xLinha < W + 20) desenharMarcaRecorde(c, xLinha, H, p.recorde);
    // moedas, e as que voam ao contador (sugadas por quem tem moedas no desenho)
    const emVoo = voos.filter((v) => v.atraso <= 0).map((v) => ({ ...posicaoVoo(v), fase: v.fase }));
    for (const m of [...moedas, ...emVoo]) {
      if (tema.id === "pixel" && pronta(MOEDA)) {
        desenharQuadro(c, MOEDA, 4, Math.floor(m.fase) & 3, m.x, m.y, sb);
        continue;
      }
      const larg = Math.abs(Math.cos(m.fase)) * 9 + 2;
      c.fillStyle = p.moeda[1];
      c.beginPath();
      c.ellipse(m.x, m.y, larg + 1.5, 11, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = p.moeda[0];
      c.beginPath();
      c.ellipse(m.x, m.y, larg, 9.5, 0, 0, Math.PI * 2);
      c.fill();
    }
    // orbes
    for (const o of orbes) {
      const pulso = 1 + Math.sin(tempo * 5) * 0.08;
      const pixel = tema.id === "pixel";
      c.globalAlpha = 0.3;
      c.fillStyle = o.poder.cor;
      c.beginPath();
      c.arc(o.x, o.y, (pixel ? 30 : 24) * pulso, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;
      const pixelArte = pixel ? imagemPoder(o.poder.id) : null;
      if (pronta(pixelArte)) {
        desenharQuadro(c, pixelArte, 1, 0, o.x, o.y, sb);
        continue;
      }
      c.beginPath();
      c.arc(o.x, o.y, 17, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = "#ffffff";
      c.lineWidth = 2;
      c.stroke();
      const arte = arteDoPoder(o.poder.id);
      if (arte.complete && arte.naturalWidth) c.drawImage(arte, o.x - 16, o.y - 16, 32, 32);
    }

    // os outros jogadores da partida online, transparentes (atrás de você)
    if (pista && (verFantasmas || estado === "espectador")) {
      const tf = opcoes.debug ? performance.now() : 0;
      desenharFantasmas(c, sb);
      if (opcoes.debug) medir(medidas.fantasmas, performance.now() - tf);
    }
    desenharExecucaoColunas(c);
    desenharMecanicas(c);
    desenharMomentos(c, "atras");
    desenharExecucaoAtras(c, sb);
    // jogador
    const e = efeitos();
    // asas soltas do Ícaro: no mundo, sem a inclinação do corpo
    for (const a of asasSoltas) {
      c.save();
      c.translate(a.x, a.y);
      c.scale(a.esc, a.esc);
      desenharAsaSolta(c, tema, a.ang, a.atras);
      c.restore();
    }
    // eliminado (jogo online): no lugar do personagem, quem está sendo seguido
    const assistido = estado === "espectador" ? seguido() : null;
    if (estado === "espectador") {
      if (assistido) {
        c.save();
        c.translate(jog.x, seguidoY);
        desenharPersonagem(c, assistido.personagem, tema, jog.fase, tempo, sb);
        c.restore();
        etiqueta(c, jog.x, seguidoY - 36, assistido.nome, assistido.cor);
      }
    } else {
      c.save();
      c.translate(jog.x, jog.y);
      c.rotate(Math.max(-0.45, Math.min(1.1, jog.vy / 650)));
      const s = (e.mini ? 0.6 - ef("mini") : 1) * fatorCrescer();
      c.scale(s, s);
      // a aura do poder ligado (trilha Visual das melhorias), nas cores do estilo
      const aura = auraAtiva();
      if (e.fantasma) c.globalAlpha = 0.45;
      if (jog.graca > 0 && Math.floor(jog.graca * 12) % 2 === 0) c.globalAlpha *= 0.4;
      if (aura) auraAtras(c, aura.nivel, aura.cores, tempo);
      desenharPersonagem(c, personagem.id, tema, jog.fase, tempo, sb, e.sabedoria, semAsas);
      c.globalAlpha = 1;
      if (aura) auraFrente(c, aura.nivel, aura.cores, tempo, aura.motivo, arteDoPoder(aura.id));
      c.restore();
      desenharExecucaoFrente(c);
      // o Homônimo: a cópia falsa, igual a você
      if (copia && copia.volta <= 0) {
        c.save();
        c.translate(jog.x, copia.y);
        c.rotate(Math.max(-0.45, Math.min(1.1, copia.vy / 650)));
        c.scale(s, s);
        // a cópia brilha na cor de quem lançou o Homônimo
        c.shadowColor = corGolpe.get("homonimo") ?? "#ffffff";
        c.shadowBlur = 16;
        desenharPersonagem(c, personagem.id, tema, copia.fase, tempo, sb, e.sabedoria, semAsas);
        c.restore();
      }
      // os ataques que duram: um anel tracejado em volta de você, na cor de quem lançou cada um
      let anel = 0;
      for (const [efeito, cor] of corGolpe) {
        if (!golpes.has(efeito) || efeito === "homonimo" || efeito === "piscar" || efeito === "ligacao") continue;
        c.save();
        c.strokeStyle = cor;
        c.lineWidth = 3;
        c.globalAlpha = 0.85;
        c.setLineDash([7, 6]);
        c.lineDashOffset = -tempo * 30;
        c.beginPath();
        c.arc(jog.x, jog.y - 2, (32 + anel * 7) * s, 0, Math.PI * 2);
        c.stroke();
        c.restore();
        anel++;
      }
    }
    for (const m of misseis) desenharMissil(c, m, W, tempo);
    for (const pj of projeteis) desenharProjetil(c, pj.x0, pj.y0, jog.x, jog.y, Math.min(1, pj.t / pj.dur), pj.a.cor);
    // Prazo fatal (acelerar): riscos de velocidade cruzando a tela, na cor de quem lançou
    const corPressa = golpes.has("acelerar") ? corGolpe.get("acelerar") : undefined;
    if (corPressa && !reduzido) {
      c.save();
      c.strokeStyle = corPressa;
      c.globalAlpha = 0.45;
      c.lineWidth = 2;
      for (let i = 0; i < 7; i++) {
        const y = ((i + 0.5) / 7) * (H - CHAO);
        const x = W - ((tempo * 900 + i * 173) % (W + 200));
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + 80, y);
        c.stroke();
      }
      c.restore();
    }

    // partículas
    for (const q of parts) {
      c.globalAlpha = 1 - q.vida / q.max;
      if (q.motivo) {
        desenharMotivo(c, q.motivo, q.x, q.y, q.tam / 6, q.cor, q.detalhe ?? q.cor, Math.sin(q.vida * 6 + q.tam) * 0.35);
        continue;
      }
      c.fillStyle = q.cor;
      if (q.tipo === 2) {
        // mini moeda de ouro: gira em torno do eixo vertical, com a largura pulsando
        c.beginPath();
        c.ellipse(q.x, q.y, Math.max(0.8, q.tam * Math.abs(Math.cos(q.vida * 12 + q.tam))), q.tam * 0.8, 0, 0, Math.PI * 2);
        c.fill();
      } else c.fillRect(q.x, q.y, q.tam, q.tam * (q.tipo ? 1.8 : 1));
    }
    c.globalAlpha = 1;
    // a execução dos poderes: as rajadas de cada instante e as molduras da tela
    for (const r of rajadas) desenharRajada(c, r, W, H, reduzido);
    desenharVinhetas(c);
    desenharMomentos(c, "frente");
    // efeitos em quadros (tema Pixel)
    for (const f of efeitos8) {
      const ef = EFEITO[f.tipo];
      const k = Math.floor((tempo - f.t0) * ef.fps);
      if (pronta(ef.img) && k >= 0 && k < ef.quadros) desenharQuadro(c, ef.img, ef.quadros, k, f.x, f.y, sb);
    }

    // clima
    if (gotas.length) {
      if (clima === "chuva" || clima === "tempestade") {
        c.strokeStyle = tema.id === "noir" ? "rgba(220,220,220,0.5)" : "rgba(200,220,255,0.55)";
        c.lineWidth = 1.2;
        c.beginPath();
        for (const d of gotas) {
          c.moveTo(d.x, d.y);
          c.lineTo(d.x - 5, d.y + 14);
        }
        c.stroke();
      } else if (clima === "neve") {
        c.fillStyle = "rgba(255,255,255,0.9)";
        for (const d of gotas) {
          c.beginPath();
          c.arc(d.x, d.y, 1.5 + d.s * 2, 0, Math.PI * 2);
          c.fill();
        }
      } else {
        for (const d of gotas) {
          c.save();
          c.translate(d.x, d.y);
          c.rotate(d.r);
          if (tema.folha) tema.folha(c, d.s);
          else {
            c.fillStyle = tema.id === "papiro" ? "rgba(59,42,26,0.55)" : "rgba(255,250,235,0.85)";
            c.fillRect(-5, -3.5, 10, 7);
            c.fillStyle = "rgba(0,0,0,0.25)";
            c.fillRect(-3.5, -1.5, 7, 0.8);
            c.fillRect(-3.5, 0.5, 5, 0.8);
          }
          c.restore();
        }
      }
    }
    if (clima === "neblina") {
      c.fillStyle = p.neblina ?? "rgba(255,255,255,0.18)";
      c.fillRect(0, 0, W, H);
    }
    if (flash > 0) {
      c.fillStyle = `rgba(255,255,255,${Math.max(0, flash) * 0.7})`;
      c.fillRect(0, 0, W, H);
    }
    // Cliente ligando (ataque): a ligação cobre metade da tela
    if (golpes.has("ligacao"))
      desenharLigacao(c, W, H - CHAO, ladoLigacao, ligacaoT, corGolpe.get("ligacao") ?? "#27ae60", reduzido, golpes.get("ligacao") ?? 0);
    // PJe fora do ar (ataque): a tela apaga e volta, devagar
    if (golpes.has("piscar")) desenharApagao(c, W, H, opacidadeApagao(apagaoT, reduzido), tempo, nomeGolpe.get("piscar") ?? "PJe fora do ar", corGolpe.get("piscar") ?? "#5dade2");
    // aviso de recorde quebrado: por cima de tudo que é do mundo, antes da cópia do buffer do tema Pixel
    if (avisoRecordeT > 0) desenharAvisoRecorde(c, tema.paleta.recorde, W, avisoRecordeT, tempo);
    c.restore();

    if (tema.escala && low && lowCtx) {
      if (tema.semAntisserrilhado) tirarAntisserrilhado(lowCtx, low.width, low.height, tema.paleta);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(low, 0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = true;
    }
  }

  // ---------------- laço ----------------
  // só em ?debug=1: quanto cada quadro levou (o trabalho do motor) e o intervalo entre quadros, para medir a fluidez
  const medidas = { trabalho: [] as number[], intervalo: [] as number[], fantasmas: [] as number[] };
  const medir = (lista: number[], v: number) => {
    lista.push(v);
    if (lista.length > 600) lista.shift();
  };
  function quadro(agora: number) {
    if (destruido) return;
    raf = requestAnimationFrame(quadro);
    const t0 = opcoes.debug ? performance.now() : 0;
    if (opcoes.debug && ultimo) medir(medidas.intervalo, agora - ultimo);
    const dt = Math.min(0.1, (agora - (ultimo || agora)) / 1000);
    ultimo = agora;
    if (paradoDebug) acum = 0;
    else if (estado !== "pausado" && estado !== "pergunta" && estado !== "fim") {
      acum += dt;
      while (acum >= PASSO) {
        atualizar(PASSO);
        acum -= PASSO;
      }
    } else if (estado === "pergunta" || estado === "fim") {
      // mantém clima e partículas vivos ao fundo
      atualizarClima(dt);
      tempo += dt;
    }
    contarAosOutros();
    if (estado === "pausado" && !redesenhar) return;
    redesenhar = false;
    desenhar();
    if (opcoes.debug) medir(medidas.trabalho, performance.now() - t0);
  }

  const ro = new ResizeObserver(() => redimensionar());
  ro.observe(canvas);
  redimensionar();
  canvas.addEventListener("pointerdown", onPointer);
  window.addEventListener("keydown", onKey);
  document.addEventListener("visibilitychange", onVis);

  const inst: GameInstance = {
    iniciar() {
      reiniciar();
      ultimo = 0;
      acum = 0;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(quadro);
    },
    pausar() {
      if (estado === "jogando" || estado === "pronto") {
        estadoAntesPausa = estado;
        redesenhar = true; // o último quadro da partida fica como fundo da pausa
        mudarEstado("pausado");
      }
    },
    continuar() {
      if (estado === "pausado") {
        ultimo = 0;
        mudarEstado("pronto"); // retoma parado, esperando o toque
        void estadoAntesPausa;
      }
    },
    configurar(o) {
      if (o.estilo) {
        tema = temaPorId(o.estilo);
        som.onda = tema.onda;
        som.base = tema.somBase;
        if (tema.escala) prepararLow();
        clima = tema.climaFixo ?? "limpo";
      }
      if (o.nivel) nivel = o.nivel;
      if (o.personagem) personagem = achaPersonagem(o.personagem);
      if (o.som !== undefined) som.ligado = o.som;
      if (o.movimentoReduzido !== undefined) reduzido = o.movimentoReduzido;
      if (o.autoPoder !== undefined) autoPoder = o.autoPoder;
      if (o.melhorias) melhorias = o.melhorias;
      // a semente da pista vale a partir da próxima partida (iniciar)
      if (o.multi !== undefined) multiOpc = o.multi;
    },
    ganharMoedas(n, xp = 0) {
      nMoedas += n;
      xpRun += xp;
      // o contador do HUD mostra na hora (o jogo pode estar pausado, com o quiz aberto)
      enviarHud();
    },
    usarPoderProprio() {
      usarPoder();
    },
    multi: {
      fantasmas(f) {
        const agora = performance.now();
        for (const novo of f) {
          const velho = fantasmas.find((x) => x.id === novo.id);
          if (!velho || velho.t === novo.t || !novo.vivo) continue;
          const a = posFantasma(velho, agora);
          const b = preverVoo(novo.voo, (agora - novo.t) / 1000);
          // só correções pequenas são suavizadas; um salto (o jogador renasceu no meio da tela) aparece de uma vez
          if (Math.abs(a.y - b.y) < 0.2 && Math.abs(a.p - b.p) < 1) suavizar.set(novo.id, { dy: a.y - b.y, dp: a.p - b.p, t: agora });
        }
        fantasmas = f;
      },
      mostrarFantasmas(sim) {
        verFantasmas = sim;
      },
      ataque: (a) => receberAtaque(a),
      largar() {
        if (!aguardandoLargada) return;
        aguardandoLargada = false;
        if (estado === "pronto") bater();
      },
      espectar(id) {
        espectando = id;
        if (estado !== "fim" && estado !== "espectador") return;
        if (estado === "fim") {
          // a pista passa a andar com quem é seguido: sem moedas, orbes, ataques e cópia do jogador eliminado
          golpes = new Map();
          corGolpe = new Map();
          projeteis = [];
          rachasPendentes = 0;
          misseis = [];
          copia = null;
          ampMoveis = 0;
          colunasArquivar = colunasGarras = atrasoColuna = 0;
          ativos = new Map();
          const f = seguido();
          if (f) {
            seguidoY = posFantasma(f, performance.now()).y * (H - CHAO);
            reconstruirPista(progressoDe(f, performance.now()));
          }
          ultimo = 0;
          mudarEstado("espectador");
        }
      },
      encerrar() {
        if (estado === "fim" || estado === "espectador") return;
        terminarPartida();
      },
    },
    destruir() {
      destruido = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onVis);
      som.fechar();
    },
  };

  if (opcoes.debug) (window as unknown as { __jogador: typeof jog }).__jogador = jog;
  if (opcoes.debug) {
    (window as unknown as { __flap: unknown }).__flap = {
      get invulneravel() {
        return invulneravel;
      },
      set invulneravel(v: boolean) {
        invulneravel = v;
      },
      parar: (v: boolean) => {
        paradoDebug = v;
      },
      get orbesLigados() {
        return orbesLigados;
      },
      set orbesLigados(v: boolean) {
        orbesLigados = v;
        // as colunas iniciais já podem ter orbes: sem limpar, uma delas ainda abriria o quiz
        if (!v) orbes = [];
      },
      ativar: (id: string) => ativar(poderPorId(id)),
      // recebe um ataque do jogo online (efeito de ataques.ts), na cor dada, e mostra o lançamento de um seu
      golpe: (efeito: string, cor = "#ec7063") => receberAtaque({ efeito, nome: efeito, de: "Bia", deId: "teste", cor }),
      lancar: (cor = "#5dade2") => lancarAtaque(cor),
      // moedas e vidas da partida, e as colunas da tela rachadas (para capturar as Custas, a Denúncia…)
      dar: (o: { moedas?: number; vidas?: number }) => {
        nMoedas += o.moedas ?? 0;
        vidas += o.vidas ?? 0;
      },
      rachadas: () => {
        for (const q of pilares) if (!q.passou && !q.arquivado) q.rachada = true;
      },
      // desliga todos os poderes e ataques e apaga as rajadas (para capturar um de cada vez)
      limparPoderes: () => {
        ativos.clear();
        golpes.clear();
        corGolpe.clear();
        temporarios.clear();
        rajadas = [];
        momentos = [];
        misseis = [];
        projeteis = [];
        copia = null;
        parts.length = 0;
      },
      // abre a pergunta de um poder, como se o orbe tivesse sido pego (para testar a escolha do ataque no online)
      pergunta: (id: string) => {
        const p = PODERES.find((q) => q.id === id) ?? PODERES_OFENSIVOS.find((q) => q.id === id);
        if (p && estado === "jogando") perguntar("poder", p);
      },
      // mostra agora o momento do Visual de um poder, no nível comprado (para capturas): na próxima coluna à frente, se
      // for de coluna
      momento: (id: string) => {
        const pid = id as IdPoder;
        const ancora = TEXTOS_MOMENTO[pid]?.ancora;
        if (!ancora) return;
        comMomento.delete(pid);
        const q = pilares.filter((x) => !x.passou && !x.arquivado && x.x > jog.x + 60 && x.x < W - 40).sort((a, b) => a.x - b.x)[0];
        if (ancora === "coluna" && q) momentoNaColuna(pid, q);
        else if (pid === "chifre" && q) momento(pid, jog.x, jog.y, { dx: q.x - jog.x, dy: q.vao - jog.y });
        else if (ancora === "moeda") momento(pid, jog.x + 24, jog.y - 6);
        else momento(pid, jog.x, jog.y, { n: 1 });
      },
      // hora do dia (0 amanhecer, 1 dia, 2 entardecer, 3 noite), para capturas sem esperar o ciclo
      hora: (h: number) => {
        tod = todAlvo = h;
      },
      // mostra a surpresa do estilo agora (para capturas de tela)
      surpresa: () => {
        surpresa = { ...surpresa, inicio: relogioJogo };
      },
      // liga níveis de melhoria de poder, como `{ "renascer:forca": 5 }` (para testes)
      melhorias: (m: Niveis) => {
        melhorias = { ...melhorias, ...m };
      },
      estado: () => ({
        estado,
        W,
        H,
        rajadas: rajadas.map((r) => r.tipo),
        passagens: nPilares,
        pontos,
        vidas,
        nMoedas,
        voosNoAr: voos.length,
        batidasTeto: batidasTeto.length,
        marcaRecorde: marcaRecordeX,
        avisoRecorde: avisoRecordeT,
        previsaoRecorde: previsaoRecordeX(),
        penalidades: nPenalidades,
        quebradas: nQuebradas,
        garrasPendentes: colunasGarras,
        aviso: aviso?.titulo ?? null,
        ativos: Object.fromEntries(ativos),
        carga,
        efeitos: efeitos(),
        velocidade: velocidade(),
        velocidadeBase: 165 + Math.min(nPilares, 60) * 2,
        gravidade: GRAVIDADE,
        raio: RAIO * (efeitos().mini ? 0.6 - ef("mini") : 1) * fatorCrescer(),
        golpes: Object.fromEntries(golpes),
        copia: copia ? { y: copia.y, volta: copia.volta } : null,
        misseis: misseis.length,
        orbes: orbes.map((o) => o.poder.id),
        soAtaque: !!multiOpc?.soAtaque,
        rachadasAFrente: pilares.filter((q) => !q.passou && q.rachada).length,
        rachasPendentes,
        prog,
        // onde cada adversário está desenhado agora (fração da altura e colunas), e a minha altura na mesma medida
        fantasmas: fantasmas.map((f) => ({ id: f.id, ...posFantasma(f, performance.now()) })),
        yNorm: jog.y / (H - CHAO),
        envios: { ...envios },
        medidas: {
          trabalho: [...medidas.trabalho],
          intervalo: [...medidas.intervalo],
          fantasmas: [...medidas.fantasmas],
        },
        graca: jog.graca,
        segundosCarga: poderDoPersonagem() ? segundosCarga(poderDoPersonagem()!.id, melhorias) : null,
        aberturaBase: aberturaBase(),
        pilares: pilares.map((q) => ({
          x: q.x,
          vao: q.vao,
          centro: q.vao + (q.mov ? Math.sin(q.fase) * q.mov : 0),
          abertura: q.abertura,
          rachada: !!q.rachada,
          passou: q.passou,
          penalizada: !!q.penalizada,
          arquivado: !!q.arquivado,
          recolhido: q.recolhido,
          deslocTopo: q.deslocTopo,
          deslocBase: q.deslocBase,
        })),
        moedas: moedas.map((m) => ({ x: m.x, y: m.y, pega: m.pega })),
        jogador: { x: jog.x, y: jog.y, vy: jog.vy, graca: jog.graca },
      }),
    };
  }

  // Tela de fundo animada antes de iniciar (menu)
  reiniciar();
  raf = requestAnimationFrame(quadro);
  return inst;
}
