// Partida online do Flap Suitcase: a pista igual para todos (colunas, moedas e orbes sorteados da mesma semente), os
// adversários transparentes e os ataques que precisam de desenho próprio (míssil, apagão). O motor (engine.ts) usa.

import type { Voo } from "../types";

/** Gerador determinístico (mulberry32) a partir de uma semente. */
export function mulberry32(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mistura números numa semente só (para um gerador por coluna: a mesma coluna sai igual em qualquer aparelho). */
export function misturar(...xs: number[]): number {
  let h = 2166136261 >>> 0;
  for (const x of xs) {
    h ^= Math.floor(x) >>> 0;
    h = Math.imul(h, 16777619) >>> 0;
    h ^= h >>> 13;
  }
  return h >>> 0;
}

/** Quanto o vão anda de uma coluna para a seguinte, na fração da faixa em que ele pode ficar. */
const PASSO_VAO = 0.7;
/** O primeiro orbe (a 5ª coluna, como no jogo sozinho) e o intervalo entre eles (6 a 11 colunas). */
const PRIMEIRO_ORBE = 4;

/**
 * A pista de uma partida: tudo o que as colunas sorteiam vem daqui, pela posição da coluna na pista (`k`, a contar de
 * 0). Assim, a coluna 37 é a mesma para todos, mesmo que um jogador tenha arquivado ou quebrado colunas antes dela.
 */
export function criarPista(semente: number) {
  const vaos: number[] = [];
  const orbes = new Set<number>();
  let ultimoOrbe = PRIMEIRO_ORBE;
  orbes.add(PRIMEIRO_ORBE);
  return {
    semente,
    /** o gerador da coluna `k` (moedas, rachada, móvel, orbe…) */
    rng: (k: number) => mulberry32(misturar(semente, k, 1)),
    /**
     * Onde fica o vão da coluna `k`, de 0 (o mais alto possível) a 1 (o mais baixo): anda a partir do anterior, no
     * máximo PASSO_VAO da faixa, e volta para dentro nas bordas. É a mesma fração em telas de qualquer altura.
     */
    vao(k: number): number {
      for (let i = vaos.length; i <= k; i++) {
        const anterior = i ? vaos[i - 1]! : 0.5;
        let u = anterior + (mulberry32(misturar(semente, i, 2))() - 0.5) * 2 * PASSO_VAO;
        if (u < 0) u = -u;
        if (u > 1) u = 2 - u;
        vaos.push(Math.max(0, Math.min(1, u)));
      }
      return vaos[k]!;
    },
    /** a coluna `k` traz um orbe de poder? */
    temOrbe(k: number): boolean {
      while (ultimoOrbe < k) {
        ultimoOrbe += 6 + Math.floor(mulberry32(misturar(semente, ultimoOrbe, 3))() * 6);
        orbes.add(ultimoOrbe);
      }
      return orbes.has(k);
    },
  };
}
export type Pista = ReturnType<typeof criarPista>;

// ---------------- voo dos outros jogadores ----------------
/** Quanto tempo, no máximo, a posição de um jogador é calculada sem mensagem nova (depois disso, ele para). */
export const PREVISAO_MAX_S = 4;
/** O passo da física do motor (1/120 s): a conta segue o mesmo passo, para não se afastar do voo de verdade. */
export const PASSO_FISICA = 1 / 120;

/**
 * Onde o jogador está `dt` segundos depois do voo `v`: a mesma física do jogo (gravidade até a queda máxima, avanço
 * constante na pista). Quem manda e quem recebe usam esta conta; quando ela deixa de valer (batida de asas, teto,
 * colisão, velocidade nova), quem manda avisa.
 */
export function preverVoo(v: Voo, dt: number): { y: number; p: number } {
  if (v.parado || dt <= 0) return { y: v.y, p: v.p };
  const t = Math.min(dt, PREVISAO_MAX_S);
  // até atingir a queda máxima, acelera; depois, cai com ela
  // (o motor soma a velocidade antes de mover, a cada passo: daí o meio passo a mais da gravidade)
  const tc = v.vy < v.vmax && v.g > 0 ? (v.vmax - v.vy) / v.g : 0;
  const cair = (s: number) => v.vy * s + (v.g * s * s) / 2 + (v.g * s * PASSO_FISICA) / 2;
  const y = t <= tc ? v.y + cair(t) : v.y + cair(tc) + v.vmax * (t - tc);
  return { y: Math.max(0, Math.min(1, y)), p: v.p + v.vp * t };
}

// ---------------- míssil ----------------
export interface Missil {
  x: number;
  y: number;
  /** a cor de quem lançou */
  cor: string;
  /** segundos de aviso antes de ele entrar na tela */
  aviso: number;
  /** já bateu ou saiu */
  fim: boolean;
}
export const AVISO_MISSIL = 1.2;
export const RAIO_MISSIL = 13;

export const criarMissil = (y: number, W: number, cor: string): Missil => ({ x: W + 40, y, cor, aviso: AVISO_MISSIL, fim: false });

/** O míssil avança: depois do aviso, cruza a tela da direita para a esquerda, mais rápido que o mundo. */
export function passoMissil(m: Missil, dt: number, velMundo: number) {
  if (m.aviso > 0) {
    m.aviso -= dt;
    return;
  }
  m.x -= (380 + velMundo) * dt;
  if (m.x < -60) m.fim = true;
}

/** O aviso na borda direita (o ponto de exclamação que pisca devagar) e o míssil com o carimbo de indeferido. */
export function desenharMissil(c: CanvasRenderingContext2D, m: Missil, W: number, tempo: number) {
  if (m.aviso > 0) {
    // pisca duas vezes por segundo: longe do limite de três clarões por segundo (WCAG 2.3.1)
    const aceso = Math.floor(tempo * 4) % 2 === 0;
    c.save();
    c.translate(W - 26, m.y);
    c.globalAlpha = aceso ? 1 : 0.45;
    c.fillStyle = m.cor;
    c.beginPath();
    c.moveTo(0, -18);
    c.lineTo(17, 13);
    c.lineTo(-17, 13);
    c.closePath();
    c.fill();
    c.fillStyle = "#ffffff";
    c.fillRect(-2, -7, 4, 11);
    c.fillRect(-2, 6, 4, 4);
    c.restore();
    return;
  }
  c.save();
  c.translate(m.x, m.y);
  // a chama atrás (à direita: ele vai para a esquerda)
  const chama = 10 + Math.sin(tempo * 40) * 3;
  c.fillStyle = "#f1c40f";
  c.beginPath();
  c.moveTo(22, -6);
  c.lineTo(22 + chama, 0);
  c.lineTo(22, 6);
  c.closePath();
  c.fill();
  // aletas
  c.fillStyle = "#5b2c6f";
  c.beginPath();
  c.moveTo(12, -7);
  c.lineTo(24, -15);
  c.lineTo(24, -7);
  c.closePath();
  c.moveTo(12, 7);
  c.lineTo(24, 15);
  c.lineTo(24, 7);
  c.closePath();
  c.fill();
  // corpo e ponta, na cor de quem lançou
  c.fillStyle = m.cor;
  c.beginPath();
  c.moveTo(-26, 0);
  c.lineTo(-14, -8);
  c.lineTo(22, -8);
  c.lineTo(22, 8);
  c.lineTo(-14, 8);
  c.closePath();
  c.fill();
  // a faixa do carimbo
  c.fillStyle = "#ffffff";
  c.fillRect(-6, -4, 20, 8);
  c.fillStyle = "#c0392b";
  c.fillRect(-4, -2, 16, 1.6);
  c.fillRect(-4, 1, 11, 1.6);
  c.restore();
}

// ---------------- apagão (PJe fora do ar) ----------------
/**
 * Quanto a tela está apagada `t` segundos depois do ataque: escurece, fica um pouco apagada e volta, num ciclo de
 * 1,6 s (bem abaixo de três clarões por segundo). Com menos efeitos, não pisca: fica meio escura o tempo todo.
 */
export function opacidadeApagao(t: number, reduzido: boolean): number {
  if (reduzido) return 0.55;
  const ciclo = 1.6;
  const f = (t % ciclo) / ciclo;
  // sobe em 0,4 do ciclo, segura 0,2 e desce em 0,4
  const a = f < 0.4 ? f / 0.4 : f < 0.6 ? 1 : (1 - f) / 0.4;
  return 0.93 * a * a * (3 - 2 * a);
}

export function desenharApagao(c: CanvasRenderingContext2D, W: number, H: number, alfa: number, tempo: number, texto: string, cor: string) {
  if (alfa <= 0.01) return;
  c.save();
  c.fillStyle = `rgba(4,8,20,${alfa})`;
  c.fillRect(0, 0, W, H);
  // um véu na cor de quem lançou
  c.globalAlpha = alfa * 0.16;
  c.fillStyle = cor;
  c.fillRect(0, 0, W, H);
  c.globalAlpha = 1;
  if (alfa > 0.4) {
    c.globalAlpha = Math.min(1, (alfa - 0.4) / 0.4);
    c.fillStyle = "#e8eef8";
    c.font = "bold 22px system-ui, sans-serif";
    c.textAlign = "center";
    c.fillText(texto, W / 2, H / 2 - 8);
    // o carregando que não carrega, na cor de quem lançou
    c.strokeStyle = cor;
    c.lineWidth = 4;
    c.beginPath();
    c.arc(W / 2, H / 2 + 26, 12, tempo * 5, tempo * 5 + Math.PI * 1.4);
    c.stroke();
  }
  c.restore();
}

// ---------------- adversários ----------------
// a largura de cada texto de etiqueta, medida uma vez (as etiquetas são desenhadas a cada quadro)
const larguras = new Map<string, number>();
function largura(c: CanvasRenderingContext2D, texto: string): number {
  let w = larguras.get(texto);
  if (w === undefined) {
    w = c.measureText(texto).width;
    if (larguras.size > 200) larguras.clear();
    larguras.set(texto, w);
  }
  return w;
}

/** O nome do adversário em cima dele, numa etiqueta. */
export function etiqueta(c: CanvasRenderingContext2D, x: number, y: number, nome: string, cor: string, alfa = 1) {
  c.save();
  c.globalAlpha = alfa;
  c.font = "600 12px system-ui, sans-serif";
  const w = Math.min(120, largura(c, nome)) + 12;
  c.fillStyle = "rgba(3,17,44,0.7)";
  c.beginPath();
  c.roundRect(x - w / 2, y - 9, w, 18, 9);
  c.fill();
  c.fillStyle = cor;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(nome, x, y + 0.5, 108);
  c.restore();
}

/** Adversário fora da tela: uma seta na borda, com o nome e quantas colunas à frente (ou atrás) ele está. */
export function setaFora(c: CanvasRenderingContext2D, x: number, y: number, lado: 1 | -1, nome: string, colunas: number, cor: string, alfa: number) {
  c.save();
  c.globalAlpha = alfa;
  c.translate(x, y);
  c.fillStyle = cor;
  c.beginPath();
  c.moveTo(lado * 10, 0);
  c.lineTo(-lado * 4, -8);
  c.lineTo(-lado * 4, 8);
  c.closePath();
  c.fill();
  c.restore();
  const texto = `${nome} ${colunas > 0 ? "+" : ""}${colunas}`;
  c.save();
  c.font = "600 12px system-ui, sans-serif";
  const w = Math.min(120, largura(c, texto)) + 12;
  etiqueta(c, x - lado * (w / 2 + 12), y, texto, cor, alfa);
  c.restore();
}

/**
 * Cliente ligando (ataque): a tela de uma ligação cobre a metade de cima (lado -1) ou de baixo (1) da tela, com a cor
 * de quem lançou no alto. Entra deslizando em 0,3 s (com menos efeitos, aparece direto). `t`: segundos desde o começo.
 */
export function desenharLigacao(c: CanvasRenderingContext2D, W: number, H: number, lado: 1 | -1, t: number, cor: string, reduzido: boolean, restante: number) {
  const alto = H * 0.48;
  const entra = reduzido ? 1 : Math.min(1, t / 0.3);
  const sai = reduzido ? 1 : Math.min(1, restante / 0.3);
  const k = Math.min(entra, sai);
  const y0 = lado === -1 ? -alto * (1 - k) : H - alto * k;
  c.save();
  c.fillStyle = "rgba(14,22,40,0.96)";
  c.beginPath();
  c.roundRect(10, y0 + (lado === -1 ? 0 : 8), W - 20, alto - 8, 22);
  c.fill();
  // a faixa da cor de quem lançou e o telefone tocando
  c.fillStyle = cor;
  c.beginPath();
  c.roundRect(10, y0 + (lado === -1 ? 0 : 8), W - 20, 10, [22, 22, 0, 0]);
  c.fill();
  const cx = W / 2;
  const cy = y0 + (lado === -1 ? alto * 0.42 : alto * 0.48);
  const balanco = reduzido ? 0 : Math.sin(t * 18) * 0.18;
  c.save();
  c.translate(cx, cy - 26);
  c.rotate(balanco);
  c.fillStyle = "#2ecc71";
  c.beginPath();
  c.arc(0, 0, 26, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "#ffffff";
  c.lineWidth = 5;
  c.lineCap = "round";
  c.beginPath();
  c.arc(0, 4, 11, Math.PI * 1.1, Math.PI * 1.9);
  c.stroke();
  c.restore();
  c.fillStyle = "#ffffff";
  c.textAlign = "center";
  c.font = "700 22px system-ui, sans-serif";
  c.fillText("Cliente ligando…", cx, cy + 28);
  c.fillStyle = "rgba(255,255,255,0.75)";
  c.font = "500 15px system-ui, sans-serif";
  c.fillText("“Doutor(a), é rapidinho, sobre aquele processo…”", cx, cy + 52, W - 60);
  c.restore();
}

/** O ataque voando de quem o lançou até você (`p` de 0 a 1): uma bola na cor dele, num arco, com rastro. */
export function desenharProjetil(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, p: number, cor: string) {
  c.save();
  for (let i = 3; i >= 0; i--) {
    const q = Math.max(0, p - i * 0.06);
    const x = x0 + (x1 - x0) * q;
    const y = y0 + (y1 - y0) * q - Math.sin(q * Math.PI) * 70;
    c.globalAlpha = i ? 0.25 / i : 1;
    c.fillStyle = cor;
    c.beginPath();
    c.arc(x, y, i ? 7 : 10, 0, Math.PI * 2);
    c.fill();
    if (!i) {
      c.fillStyle = "#ffffff";
      c.beginPath();
      c.arc(x - 2, y - 2, 3.5, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.restore();
}

/** As cores dos jogadores (na ordem em que entram na sala). */
export const CORES_JOGADORES = ["#f4d03f", "#5dade2", "#ec7063", "#58d68d", "#af7ac5", "#f5b041", "#48c9b0", "#f1948a"];
