// A execução dos poderes: o que cada poder mostra enquanto age, para todos (a trilha Visual das melhorias soma os
// momentos e a aura por cima, ver momentos.ts e aura.ts). Cada desenho mostra a mecânica do poder: o relógio do Prazo
// em Dobro marca o tempo que falta, o gelo do Trânsito em Julgado cobre as colunas paradas, o contorno da
// Insignificância lembra o tamanho de antes, o boleto da Anuidade da OAB fica grudado em quem foi atacado…
//
// Dois tipos: os estados, desenhados a cada quadro enquanto o poder dura, e as rajadas, curtas, do instante em que algo
// acontece (o escudo que estilhaça, a varredura da Prescrição, o feixe do Chifre, as moedas levadas pelas Custas…).
// Com menos efeitos (`reduzido`), nada gira, corre, pisca nem solta partículas: o mesmo desenho aparece parado e some
// devagar, e o que é só enfeite em movimento sai.

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- cores e formas

const cacheRgb = new Map<string, [number, number, number] | null>();
function rgb(cor: string): [number, number, number] | null {
  let v = cacheRgb.get(cor);
  if (v === undefined) {
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(cor);
    if (!m) v = null;
    else {
      const h = m[1]!.length === 3 ? [...m[1]!].map((x) => x + x).join("") : m[1]!;
      v = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
    cacheRgb.set(cor, v);
  }
  return v;
}
/** A cor com transparência (as cores dos poderes e dos jogadores são #rrggbb). */
export function comAlfa(cor: string, a: number): string {
  const v = rgb(cor);
  return v ? `rgba(${v[0]},${v[1]},${v[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})` : cor;
}
/** Mais clara (mistura com branco). */
function clara(cor: string, k: number): string {
  const v = rgb(cor);
  if (!v) return cor;
  const f = (x: number) => Math.round(x + (255 - x) * k);
  return `rgb(${f(v[0])},${f(v[1])},${f(v[2])})`;
}

// Os brilhos e as molduras saem de imagens prontas, uma por cor (desenhar um gradiente novo a cada quadro pesa, e
// vários poderes ligados juntos pedem dezenas deles): a imagem é carimbada no tamanho e na opacidade de cada vez.
const sprites = new Map<string, HTMLCanvasElement>();
function sprite(chave: string, lado: number, pintar: (c: Ctx) => void): HTMLCanvasElement {
  let s = sprites.get(chave);
  if (!s) {
    s = document.createElement("canvas");
    s.width = s.height = lado;
    pintar(s.getContext("2d")!);
    sprites.set(chave, s);
  }
  return s;
}

/** Brilho redondo, forte no meio e sumindo na borda. */
export function brilho(c: Ctx, x: number, y: number, r: number, cor: string, a: number) {
  if (r <= 0 || a <= 0) return;
  const img = sprite(`b${cor}`, 96, (s) => {
    const g = s.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, comAlfa(cor, 1));
    g.addColorStop(0.45, comAlfa(cor, 0.45));
    g.addColorStop(1, comAlfa(cor, 0));
    s.fillStyle = g;
    s.fillRect(0, 0, 96, 96);
  });
  const antes = c.globalAlpha;
  c.globalAlpha = antes * Math.min(1, a);
  c.drawImage(img, x - r, y - r, r * 2, r * 2);
  c.globalAlpha = antes;
}
/** Estrelinha de quatro pontas (o cintilar). */
function cintilar(c: Ctx, x: number, y: number, r: number, cor: string) {
  c.fillStyle = cor;
  c.beginPath();
  c.moveTo(x, y - r);
  c.quadraticCurveTo(x, y, x + r, y);
  c.quadraticCurveTo(x, y, x, y + r);
  c.quadraticCurveTo(x, y, x - r, y);
  c.quadraticCurveTo(x, y, x, y - r);
  c.fill();
}
function coracao(c: Ctx, x: number, y: number, s: number, cor: string) {
  c.save();
  c.translate(x, y);
  c.scale(s / 16, s / 16);
  c.fillStyle = cor;
  c.beginPath();
  c.moveTo(0, 6);
  c.bezierCurveTo(-14, -4, -8, -16, 0, -8);
  c.bezierCurveTo(8, -16, 14, -4, 0, 6);
  c.fill();
  c.fillStyle = "rgba(255,255,255,0.55)";
  c.beginPath();
  c.ellipse(-5, -7, 2.6, 1.6, -0.6, 0, TAU);
  c.fill();
  c.restore();
}
/** Texto com contorno escuro, legível em qualquer céu. */
function letreiro(c: Ctx, texto: string, x: number, y: number, tam: number, cor: string) {
  c.font = `900 ${tam}px system-ui, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineJoin = "round";
  c.lineWidth = Math.max(2, tam / 5);
  c.strokeStyle = "rgba(20,16,30,0.7)";
  c.strokeText(texto, x, y);
  c.fillStyle = cor;
  c.fillText(texto, x, y);
}
/** Etiqueta redonda (×2, ½…), presa ao lado do personagem. */
export function selo(c: Ctx, x: number, y: number, texto: string, cor: string) {
  c.save();
  c.font = "900 12px system-ui, sans-serif";
  const w = Math.max(22, c.measureText(texto).width + 12);
  c.fillStyle = cor;
  c.strokeStyle = "rgba(255,255,255,0.9)";
  c.lineWidth = 2;
  c.beginPath();
  c.roundRect(x - w / 2, y - 9, w, 18, 9);
  c.fill();
  c.stroke();
  c.fillStyle = "#ffffff";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(texto, x, y + 0.5);
  c.restore();
}
/** Ruído fixo (0..1) a partir de um número: as rajadas usam para espalhar pedaços sempre do mesmo jeito. */
const ruido = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const suave = (k: number) => k * k * (3 - 2 * k);

// ---------------------------------------------------------------- estados: em volta do personagem

/** Habeas Corpus: uma bolha de vidro azul, com facetas que brilham em onda e o reflexo no alto. Pisca devagar no fim. */
export function bolhaEscudo(c: Ctx, x: number, y: number, r: number, t: number, resto: number, reduzido: boolean) {
  c.save();
  c.globalAlpha = resto < 0.25 && !reduzido ? 0.55 + 0.45 * Math.abs(Math.sin(t * 3)) : 1;
  brilho(c, x, y, r * 1.4, "#7cc4ff", 0.3);
  const g = c.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  g.addColorStop(0, "rgba(255,255,255,0.1)");
  g.addColorStop(0.65, "rgba(90,170,240,0.16)");
  g.addColorStop(1, "rgba(70,160,250,0.6)");
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
  c.strokeStyle = "#5fb4ff";
  c.lineWidth = 3.5;
  c.stroke();
  c.strokeStyle = "rgba(255,255,255,0.7)";
  c.lineWidth = 1.5;
  c.beginPath();
  c.arc(x, y, r - 3, 0, TAU);
  c.stroke();
  // as facetas: seis hexágonos na borda, acendendo um depois do outro
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + (reduzido ? 0.3 : t * 0.5);
    const luz = reduzido ? 0.35 : 0.15 + 0.6 * Math.max(0, Math.sin(t * 2.5 - i * 1.05));
    const hx = x + Math.cos(a) * r * 0.8;
    const hy = y + Math.sin(a) * r * 0.8;
    const s = r * 0.15;
    c.strokeStyle = `rgba(255,255,255,${luz.toFixed(3)})`;
    c.lineWidth = 2;
    c.beginPath();
    for (let j = 0; j < 6; j++) {
      const b = (j / 6) * TAU + a;
      if (j) c.lineTo(hx + Math.cos(b) * s, hy + Math.sin(b) * s);
      else c.moveTo(hx + Math.cos(b) * s, hy + Math.sin(b) * s);
    }
    c.closePath();
    c.stroke();
  }
  // o reflexo
  c.strokeStyle = "rgba(255,255,255,0.8)";
  c.lineWidth = 3;
  c.lineCap = "round";
  c.beginPath();
  c.arc(x, y, r * 0.74, Math.PI * 1.12, Math.PI * 1.42);
  c.stroke();
  if (!reduzido) cintilar(c, x + Math.cos(t * 0.9) * r * 0.55, y - r * 0.5, 3 + Math.sin(t * 5) * 1.5, "rgba(255,255,255,0.9)");
  c.restore();
}

/**
 * O ímã (Vade Mecum, Tesouro, Eco): o alcance tracejado, as ondas do campo vindo para dentro e, em cada moeda presa,
 * uma linha curva com um brilho correndo até você (`moedas` null: a trilha Visual já desenha as linhas).
 */
export function campoIma(c: Ctx, x: number, y: number, raio: number, cor: string, t: number, reduzido: boolean, moedas: [number, number][] | null) {
  c.save();
  c.strokeStyle = cor;
  c.lineWidth = 2.2;
  c.globalAlpha = 0.5;
  c.setLineDash([6, 7]);
  c.lineDashOffset = reduzido ? 0 : t * 12;
  c.beginPath();
  c.arc(x, y, raio, 0, TAU);
  c.stroke();
  c.setLineDash([]);
  if (!reduzido)
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.7 + i / 3) % 1;
      c.globalAlpha = 0.75 * Math.sin(k * Math.PI);
      c.lineWidth = 3;
      c.beginPath();
      c.arc(x, y, raio * (1 - k) + 20 * k, 0, TAU);
      c.stroke();
    }
  if (moedas)
    moedas.forEach(([mx, my], i) => {
      const dx = x - mx;
      const dy = y - my;
      const cx = mx + dx / 2 - dy * 0.25;
      const cy = my + dy / 2 + dx * 0.25;
      c.globalAlpha = 0.75;
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(mx, my);
      c.quadraticCurveTo(cx, cy, x, y);
      c.stroke();
      if (!reduzido) {
        const k = (t * 1.6 + i * 0.37) % 1;
        const u = 1 - k;
        const px = u * u * mx + 2 * u * k * cx + k * k * x;
        const py = u * u * my + 2 * u * k * cy + k * k * y;
        c.globalAlpha = 1;
        brilho(c, px, py, 10, cor, 1);
      }
    });
  c.restore();
}

/** Prazo em Dobro: um relógio atrás de você; o arco é o tempo que falta, e o ponteiro anda devagar até ele acabar. */
export function relogioPrazo(c: Ctx, x: number, y: number, r: number, resto: number, cor: string) {
  c.save();
  brilho(c, x, y, r * 1.3, cor, 0.3);
  c.fillStyle = "rgba(255,255,255,0.16)";
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
  c.strokeStyle = comAlfa(cor, 0.75);
  c.lineWidth = 2.5;
  c.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const dentro = i % 3 === 0 ? r - 7 : r - 4;
    c.beginPath();
    c.moveTo(x + Math.cos(a) * dentro, y + Math.sin(a) * dentro);
    c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    c.stroke();
  }
  c.strokeStyle = clara(cor, 0.25);
  c.lineWidth = 6;
  c.lineCap = "round";
  c.beginPath();
  c.arc(x, y, r + 6, -Math.PI / 2, -Math.PI / 2 + resto * TAU);
  c.stroke();
  const a = -Math.PI / 2 + (1 - resto) * TAU;
  c.strokeStyle = comAlfa(cor, 0.95);
  c.lineWidth = 3.5;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x + Math.cos(a) * (r - 9), y + Math.sin(a) * (r - 9));
  c.stroke();
  c.restore();
}

/** Insignificância: o contorno pontilhado do tamanho de antes, e setas apontando para a maleta pequena. */
export function contornoMini(c: Ctx, x: number, y: number, r: number, cor: string, t: number, reduzido: boolean) {
  c.save();
  c.strokeStyle = comAlfa(cor, 0.95);
  c.lineWidth = 3;
  c.setLineDash([2, 7]);
  c.lineCap = "round";
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.stroke();
  c.setLineDash([]);
  const respira = reduzido ? 0 : Math.sin(t * 4) * 3;
  c.fillStyle = cor;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    const d = r + 9 + respira;
    c.save();
    c.translate(x + Math.cos(a) * d, y + Math.sin(a) * d);
    c.rotate(a + Math.PI);
    c.scale(1.5, 1.5);
    c.beginPath();
    c.moveTo(6, 0);
    c.lineTo(-3, -5);
    c.lineTo(-1, 0);
    c.lineTo(-3, 5);
    c.closePath();
    c.fill();
    c.restore();
  }
  c.restore();
}

/** Asas de Ouro e Voo do Grifo: um halo dourado; no Voo, também as asas grandes do grifo atrás de você. */
export function haloDourado(c: Ctx, x: number, y: number, t: number, reduzido: boolean, grifo: boolean) {
  c.save();
  brilho(c, x, y, 64, "#ffd27a", 0.55);
  // a luz da justiça: raios suaves girando devagar (parados, com menos efeitos)
  c.fillStyle = "rgba(255,226,150,0.28)";
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + (reduzido ? 0 : t * 0.4);
    c.beginPath();
    c.moveTo(x + Math.cos(a - 0.12) * 30, y + Math.sin(a - 0.12) * 30);
    c.lineTo(x + Math.cos(a) * 74, y + Math.sin(a) * 74);
    c.lineTo(x + Math.cos(a + 0.12) * 30, y + Math.sin(a + 0.12) * 30);
    c.closePath();
    c.fill();
  }
  if (grifo) {
    const bate = reduzido ? 0.15 : Math.sin(t * 5) * 0.28;
    for (const lado of [-1, 1]) {
      c.save();
      c.translate(x - 4, y - 4);
      c.scale(lado, 1);
      c.rotate(-0.35 + bate * lado * -1);
      const g = c.createLinearGradient(0, 0, 70, -30);
      g.addColorStop(0, "rgba(240,201,127,0.55)");
      g.addColorStop(1, "rgba(255,236,190,0.05)");
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(4, 0);
      c.bezierCurveTo(24, -34, 58, -44, 76, -36);
      // as pontas das penas
      for (let i = 0; i < 4; i++) {
        const px = 76 - i * 15;
        const py = -36 + i * 13;
        c.quadraticCurveTo(px - 2, py + 12, px - 13, py + 11);
      }
      c.quadraticCurveTo(20, 10, 4, 0);
      c.fill();
      c.strokeStyle = "rgba(255,240,200,0.6)";
      c.lineWidth = 1.5;
      c.stroke();
      c.restore();
    }
  }
  c.strokeStyle = "rgba(255,214,120,0.95)";
  c.lineWidth = 2.5;
  c.beginPath();
  c.arc(x, y - 2, 37, 0, TAU);
  c.stroke();
  c.restore();
}

/** A guia das Asas de Ouro (sem a trilha Visual): a linha dourada pontilhada até o centro do próximo vão. */
export function guiaSimples(c: Ctx, x: number, y: number, alvos: [number, number][], t: number, reduzido: boolean) {
  if (!alvos.length) return;
  c.save();
  c.strokeStyle = "rgba(255,214,120,0.8)";
  c.lineWidth = 3;
  c.lineCap = "round";
  c.setLineDash([1, 10]);
  c.lineDashOffset = reduzido ? 0 : -t * 30;
  c.beginPath();
  c.moveTo(x + 18, y);
  let [px, py] = [x + 18, y];
  for (const [ax, ay] of alvos) {
    c.quadraticCurveTo((px + ax) / 2, py, ax, ay);
    [px, py] = [ax, ay];
  }
  c.stroke();
  c.setLineDash([]);
  for (const [ax, ay] of alvos) cintilar(c, ax, ay, 6, "rgba(255,236,180,0.95)");
  c.restore();
}

/** Eco: o sonar, anéis saindo de você até o alcance (parado, um anel só). */
export function sonar(c: Ctx, x: number, y: number, raio: number, cor: string, t: number, reduzido: boolean) {
  c.save();
  c.strokeStyle = clara(cor, 0.35);
  if (reduzido) {
    c.globalAlpha = 0.55;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(x, y, raio * 0.65, 0, TAU);
    c.stroke();
  } else
    for (let i = 0; i < 3; i++) {
      const k = (t / 1.2 + i / 3) % 1;
      c.globalAlpha = 0.9 * (1 - k);
      c.lineWidth = 4.5 - k * 3;
      c.beginPath();
      c.arc(x, y, 18 + k * raio, -0.9, 0.9);
      c.stroke();
      c.beginPath();
      c.arc(x, y, 18 + k * raio, Math.PI - 0.5, Math.PI + 0.5);
      c.stroke();
    }
  c.restore();
}

/** Foco (pomodoro): o anel do tomate em volta de você, com o tempo que falta, e as folhinhas no alto. */
export function pomodoro(c: Ctx, x: number, y: number, r: number, resto: number) {
  c.save();
  c.lineCap = "round";
  c.strokeStyle = "rgba(216,74,58,0.25)";
  c.lineWidth = 6;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.stroke();
  c.strokeStyle = "#e0533f";
  c.beginPath();
  c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + resto * TAU);
  c.stroke();
  c.fillStyle = "#4caf50";
  for (const a of [-0.5, 0, 0.5]) {
    c.save();
    c.translate(x, y - r - 2);
    c.rotate(a);
    c.beginPath();
    c.ellipse(0, -5, 2.4, 6, 0, 0, TAU);
    c.fill();
    c.restore();
  }
  c.restore();
}

/** Agravo: duas setas curvas girando em volta de você, prontas para desviar a próxima penalidade. */
export function setasAgravo(c: Ctx, x: number, y: number, r: number, cor: string, t: number, reduzido: boolean) {
  c.save();
  c.strokeStyle = cor;
  c.fillStyle = cor;
  c.lineWidth = 3;
  c.lineCap = "round";
  const giro = reduzido ? 0.4 : t * 1.3;
  for (let i = 0; i < 2; i++) {
    const a0 = giro + i * Math.PI;
    const a1 = a0 + 1.7;
    c.beginPath();
    c.arc(x, y, r, a0, a1);
    c.stroke();
    const hx = x + Math.cos(a1) * r;
    const hy = y + Math.sin(a1) * r;
    const d = a1 + Math.PI / 2;
    c.beginPath();
    c.moveTo(hx + Math.cos(d) * 7, hy + Math.sin(d) * 7);
    c.lineTo(hx + Math.cos(d + 2.4) * 6, hy + Math.sin(d + 2.4) * 6);
    c.lineTo(hx + Math.cos(d - 2.4) * 6, hy + Math.sin(d - 2.4) * 6);
    c.closePath();
    c.fill();
  }
  c.restore();
}

/** Inquérito: a lupa rondando você, de olho em onde as moedas surgem. */
export function lupaRondando(c: Ctx, x: number, y: number, cor: string, t: number, reduzido: boolean) {
  const a = reduzido ? -0.6 : t * 1.6;
  const lx = x + Math.cos(a) * 50;
  const ly = y + Math.sin(a) * 34;
  c.save();
  brilho(c, lx, ly, 26, "#bfe0ff", 0.45);
  c.strokeStyle = cor;
  c.lineWidth = 5;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(lx + 10, ly + 10);
  c.lineTo(lx + 20, ly + 20);
  c.stroke();
  c.fillStyle = "rgba(220,240,255,0.45)";
  c.beginPath();
  c.arc(lx, ly, 13, 0, TAU);
  c.fill();
  c.lineWidth = 3.5;
  c.stroke();
  c.strokeStyle = "rgba(255,255,255,0.9)";
  c.lineWidth = 2;
  c.beginPath();
  c.arc(lx, ly, 8, Math.PI * 1.1, Math.PI * 1.5);
  c.stroke();
  c.restore();
}

/** Sabedoria da noite: estrelas cintilando em volta de você (a XP em dobro). */
export function estrelasCoruja(c: Ctx, x: number, y: number, cor: string, t: number, reduzido: boolean) {
  c.save();
  brilho(c, x, y, 58, cor, 0.25);
  for (let i = 0; i < 9; i++) {
    const a = ruido(i) * TAU + (reduzido ? 0 : t * 0.25);
    const d = 34 + ruido(i + 20) * 34;
    const luz = reduzido ? 0.7 : 0.3 + 0.7 * Math.abs(Math.sin(t * 2 + i * 1.7));
    cintilar(c, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, 4 + ruido(i + 40) * 5, `rgba(255,245,200,${luz.toFixed(3)})`);
  }
  c.restore();
}

/** Asas de cera e Voo de pterossauro: o alcance da batida, um círculo leve, que mostra até onde ela empurra as colunas. */
export function alcanceBatida(c: Ctx, x: number, y: number, r: number, cor: string) {
  c.save();
  c.strokeStyle = comAlfa(cor, 0.75);
  c.lineWidth = 2.2;
  c.setLineDash([4, 6]);
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.stroke();
  c.restore();
}

// ---------------------------------------------------------------- estados dos ataques (jogo online)

/** Anuidade da OAB: o boleto grudado em você, balançando com o vento. */
export function boleto(c: Ctx, x: number, y: number, cor: string, t: number, reduzido: boolean) {
  c.save();
  c.translate(x + 22, y - 24);
  c.rotate(0.18 + (reduzido ? 0 : Math.sin(t * 7) * 0.14));
  c.scale(1.3, 1.3);
  c.fillStyle = "#fffdf5";
  c.strokeStyle = cor;
  c.lineWidth = 2;
  c.beginPath();
  c.roundRect(-14, -9, 28, 19, 2);
  c.fill();
  c.stroke();
  c.fillStyle = cor;
  c.fillRect(-14, -9, 28, 6);
  c.fillStyle = "#ffffff";
  c.font = "900 6px system-ui, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("OAB", 0, -5.8);
  c.fillStyle = "#222222";
  // o código de barras
  for (let i = 0; i < 11; i++) c.fillRect(-11 + i * 2.1, -1, ruido(i) > 0.5 ? 1.4 : 0.7, 8);
  c.restore();
}

/** Prazo fatal: um relógio pequeno sobre você, com os ponteiros disparados. */
export function relogioPressa(c: Ctx, x: number, y: number, cor: string, t: number, reduzido: boolean) {
  c.save();
  c.translate(x + 26, y - 40);
  c.scale(1.35, 1.35);
  brilho(c, 0, 0, 20, cor, 0.5);
  c.fillStyle = "#ffffff";
  c.strokeStyle = cor;
  c.lineWidth = 2.5;
  c.beginPath();
  c.arc(0, 0, 10, 0, TAU);
  c.fill();
  c.stroke();
  c.fillRect(-2, -15, 4, 4);
  c.strokeStyle = "#222222";
  c.lineCap = "round";
  const a = reduzido ? -0.3 : t * 9;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(Math.cos(a) * 7, Math.sin(a) * 7);
  c.moveTo(0, 0);
  c.lineTo(Math.cos(a / 12 - 1.4) * 4.5, Math.sin(a / 12 - 1.4) * 4.5);
  c.stroke();
  c.restore();
}

/** Asas de chumbo: dois pesos de chumbo pendurados em você, e setas para baixo. */
export function pesosDeChumbo(c: Ctx, x: number, y: number, cor: string, t: number, reduzido: boolean) {
  c.save();
  for (const lado of [-1, 1]) {
    const balanco = reduzido ? 0 : Math.sin(t * 3 + lado) * 0.18;
    c.save();
    c.translate(x + lado * 11, y + 10);
    c.rotate(balanco);
    c.scale(1.25, 1.25);
    c.strokeStyle = "rgba(60,60,60,0.8)";
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, 16);
    c.stroke();
    c.fillStyle = "#5d6066";
    c.strokeStyle = cor;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-6, 16);
    c.lineTo(6, 16);
    c.lineTo(9, 30);
    c.lineTo(-9, 30);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = "#e8e8e8";
    c.font = "900 7px system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("Pb", 0, 24);
    c.restore();
  }
  // as setas descem (paradas, com menos efeitos)
  c.fillStyle = comAlfa(cor, 0.7);
  for (let i = 0; i < 2; i++) {
    const k = reduzido ? 0.3 + i * 0.4 : (t * 1.4 + i / 2) % 1;
    const sy = y + 40 + k * 26;
    c.globalAlpha = reduzido ? 0.8 : Math.sin(k * Math.PI);
    c.beginPath();
    c.moveTo(x - 8, sy);
    c.lineTo(x, sy + 7);
    c.lineTo(x + 8, sy);
    c.lineTo(x + 8, sy + 3);
    c.lineTo(x, sy + 10);
    c.lineTo(x - 8, sy + 3);
    c.closePath();
    c.fill();
  }
  c.restore();
}

/** Embargos protelatórios: a fita vermelha dos autos amarrando você, com o laço no alto. */
export function fitaVermelha(c: Ctx, x: number, y: number, esc: number, cor: string) {
  c.save();
  c.translate(x, y);
  c.scale(esc, esc);
  c.fillStyle = "#c0392b";
  c.strokeStyle = "rgba(255,255,255,0.7)";
  c.lineWidth = 1;
  for (const a of [-0.6, 0.6]) {
    c.save();
    c.rotate(a);
    c.beginPath();
    c.rect(-24, -3, 48, 6);
    c.fill();
    c.stroke();
    c.restore();
  }
  // o laço, na cor de quem lançou
  c.fillStyle = cor;
  for (const lado of [-1, 1]) {
    c.beginPath();
    c.ellipse(lado * 7, -20, 7, 4, lado * 0.5, 0, TAU);
    c.fill();
  }
  c.beginPath();
  c.arc(0, -20, 3, 0, TAU);
  c.fill();
  c.restore();
}

// ---------------------------------------------------------------- estados nas colunas

/** Uma coluna na tela: o centro, as bordas do vão e o alto do chão. */
export interface ColunaExec {
  x: number;
  topo: number;
  base: number;
  /** onde termina a parte de baixo (o chão) */
  chao: number;
  larg: number;
}

/** Trânsito em Julgado: a camada de gelo nas colunas paradas, os pingentes na borda do vão e a geada no contorno. */
export function geloNaColuna(c: Ctx, q: ColunaExec) {
  const x0 = q.x - q.larg / 2;
  c.save();
  c.fillStyle = "rgba(200,240,255,0.3)";
  c.fillRect(x0, 0, q.larg, q.topo);
  c.fillRect(x0, q.base, q.larg, q.chao - q.base);
  c.strokeStyle = "rgba(225,248,255,0.85)";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x0, q.topo - 40);
  c.lineTo(x0, q.topo);
  c.lineTo(x0 + q.larg, q.topo);
  c.lineTo(x0 + q.larg, q.topo - 40);
  c.moveTo(x0, q.base + 40);
  c.lineTo(x0, q.base);
  c.lineTo(x0 + q.larg, q.base);
  c.lineTo(x0 + q.larg, q.base + 40);
  c.stroke();
  c.fillStyle = "rgba(235,252,255,0.9)";
  for (let i = 0; i < 5; i++) {
    const ix = x0 + 7 + i * ((q.larg - 14) / 4);
    const len = 7 + ((i * 7) % 3) * 4;
    c.beginPath();
    c.moveTo(ix - 4, q.topo);
    c.lineTo(ix + 4, q.topo);
    c.lineTo(ix, q.topo + len);
    c.closePath();
    c.fill();
  }
  // o floco no meio do vão
  c.strokeStyle = "rgba(235,252,255,0.75)";
  c.lineWidth = 1.5;
  const fy = (q.topo + q.base) / 2;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    c.beginPath();
    c.moveTo(q.x - Math.cos(a) * 7, fy - Math.sin(a) * 7);
    c.lineTo(q.x + Math.cos(a) * 7, fy + Math.sin(a) * 7);
    c.stroke();
  }
  c.restore();
}

/** Equilíbrio: as bordas do vão douradas e o travessão da balança nivelado no meio. */
export function vaoEquilibrado(c: Ctx, q: ColunaExec, cor: string, t: number, reduzido: boolean) {
  const x0 = q.x - q.larg / 2;
  c.save();
  // o vão aberto, iluminado de dourado de uma borda à outra
  const g = c.createLinearGradient(0, q.topo, 0, q.base);
  g.addColorStop(0, comAlfa(cor, 0.4));
  g.addColorStop(0.5, comAlfa(cor, 0.06));
  g.addColorStop(1, comAlfa(cor, 0.4));
  c.fillStyle = g;
  c.fillRect(x0 - 6, q.topo, q.larg + 12, q.base - q.topo);
  c.strokeStyle = clara(cor, 0.2);
  c.lineWidth = 4;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(x0, q.topo);
  c.lineTo(x0 + q.larg, q.topo);
  c.moveTo(x0, q.base);
  c.lineTo(x0 + q.larg, q.base);
  c.stroke();
  const my = (q.topo + q.base) / 2;
  c.globalAlpha = reduzido ? 0.85 : 0.7 + 0.25 * Math.sin(t * 3);
  c.lineWidth = 2.5;
  c.beginPath();
  c.moveTo(q.x - 22, my);
  c.lineTo(q.x + 22, my);
  c.moveTo(q.x, my - 8);
  c.lineTo(q.x, my + 4);
  c.stroke();
  for (const lado of [-1, 1]) {
    c.beginPath();
    c.arc(q.x + lado * 22, my + 4, 6, 0, Math.PI);
    c.stroke();
  }
  c.restore();
}

/** Presunção de Inocência: a rachada coberta por uma luz branca e o escudo com o visto no vão. */
export function rachadaInocente(c: Ctx, q: ColunaExec) {
  c.save();
  brilho(c, q.x, q.topo - 6, q.larg * 0.85, "#ffffff", 0.65);
  brilho(c, q.x, q.base + 6, q.larg * 0.85, "#ffffff", 0.65);
  const my = (q.topo + q.base) / 2;
  c.translate(q.x, my);
  c.scale(1.4, 1.4);
  c.fillStyle = "rgba(255,255,255,0.85)";
  c.strokeStyle = "#8fb98b";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(0, -10);
  c.lineTo(8, -6);
  c.quadraticCurveTo(8, 6, 0, 10);
  c.quadraticCurveTo(-8, 6, -8, -6);
  c.closePath();
  c.fill();
  c.stroke();
  c.beginPath();
  c.moveTo(-3.5, 0);
  c.lineTo(-0.5, 3);
  c.lineTo(4, -3);
  c.stroke();
  c.restore();
}

/** Arquivamento (sem a trilha Visual): onde a coluna arquivada estaria, um contorno tracejado e a pasta no vão. */
export function colunaArquivada(c: Ctx, q: ColunaExec, cor: string) {
  const x0 = q.x - q.larg / 2;
  c.save();
  c.strokeStyle = comAlfa(cor, 0.55);
  c.lineWidth = 2;
  c.setLineDash([6, 6]);
  c.strokeRect(x0, -4, q.larg, q.topo + 4);
  c.strokeRect(x0, q.base, q.larg, q.chao - q.base + 4);
  c.setLineDash([]);
  const my = (q.topo + q.base) / 2;
  c.fillStyle = clara(cor, 0.2);
  c.strokeStyle = "rgba(60,40,20,0.6)";
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(q.x - 13, my - 8);
  c.lineTo(q.x - 4, my - 8);
  c.lineTo(q.x - 1, my - 11);
  c.lineTo(q.x + 13, my - 11);
  c.lineTo(q.x + 13, my + 9);
  c.lineTo(q.x - 13, my + 9);
  c.closePath();
  c.fill();
  c.stroke();
  c.restore();
}

/** Recurso pendente (ataque): a seta dupla no vão das colunas que sobem e descem, na cor de quem lançou. */
export function setaMovel(c: Ctx, q: ColunaExec, cor: string, t: number, reduzido: boolean) {
  const my = (q.topo + q.base) / 2 + (reduzido ? 0 : Math.sin(t * 4) * 4);
  c.save();
  c.translate(q.x, my);
  c.scale(1.4, 1.4);
  c.translate(-q.x, -my);
  c.fillStyle = comAlfa(cor, 0.9);
  c.strokeStyle = "rgba(255,255,255,0.85)";
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(q.x, my - 16);
  c.lineTo(q.x + 8, my - 7);
  c.lineTo(q.x + 3, my - 7);
  c.lineTo(q.x + 3, my + 7);
  c.lineTo(q.x + 8, my + 7);
  c.lineTo(q.x, my + 16);
  c.lineTo(q.x - 8, my + 7);
  c.lineTo(q.x - 3, my + 7);
  c.lineTo(q.x - 3, my - 7);
  c.lineTo(q.x - 8, my - 7);
  c.closePath();
  c.fill();
  c.stroke();
  c.restore();
}

/** Emenda à inicial (ataque): o bilhete "EMENDA" colado na coluna rachada, na cor de quem lançou. */
export function bilheteEmenda(c: Ctx, q: ColunaExec, cor: string) {
  c.save();
  c.translate(q.x, q.topo - 30);
  c.rotate(-0.12);
  c.fillStyle = "#fff3a8";
  c.strokeStyle = cor;
  c.lineWidth = 2;
  c.beginPath();
  c.rect(-24, -10, 48, 20);
  c.fill();
  c.stroke();
  c.fillStyle = cor;
  c.font = "900 9px system-ui, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("EMENDA", 0, 1);
  c.restore();
}

// ---------------------------------------------------------------- estados na tela

/** Uma moldura de cor nas bordas da tela (o mundo lento, a noite da coruja, o frio do gelo). */
export function vinheta(c: Ctx, W: number, H: number, cor: string, a: number) {
  const img = sprite(`v${cor}`, 128, (s) => {
    const g = s.createRadialGradient(64, 64, 64 * 0.78, 64, 64, 64 * 1.42);
    g.addColorStop(0, comAlfa(cor, 0));
    g.addColorStop(1, comAlfa(cor, 1));
    s.fillStyle = g;
    s.fillRect(0, 0, 128, 128);
  });
  const antes = c.globalAlpha;
  c.globalAlpha = antes * Math.min(1, a);
  c.drawImage(img, 0, 0, W, H);
  c.globalAlpha = antes;
}

// ---------------------------------------------------------------- rajadas

export type TipoRajada =
  | "texto"
  | "coracao"
  | "varredura"
  | "feixe"
  | "garras"
  | "chamas"
  | "correntes"
  | "simbolos"
  | "enxame"
  | "anel"
  | "estilhacos"
  | "moedas"
  | "icones"
  | "lancamento"
  | "raios"
  | "pena"
  | "faisca"
  | "gota"
  | "poeira";

/** O instante de um poder: dura `dur` segundos; `mundo` corre com o mundo (fica onde a coluna estava). */
export interface Rajada {
  tipo: TipoRajada;
  x: number;
  y: number;
  idade: number;
  dur: number;
  cor: string;
  mundo?: boolean;
  /** o texto, o símbolo ou o "+1" */
  texto?: string;
  tam?: number;
  /** quantos (vidas, moedas, gafanhotos); no coração, n < 0 é o partido */
  n?: number;
  /** o outro ponta do feixe; o tamanho das garras; o deslocamento das moedas */
  x2?: number;
  y2?: number;
  arcoiris?: boolean;
  falhou?: boolean;
  alvos?: [number, number][];
  imgs?: HTMLImageElement[];
  vx?: number;
  vy?: number;
  semente?: number;
}

/** Quanto do começo ela cresce e quanto do fim ela some: a opacidade da rajada em `k` (0..1). */
const opacidade = (k: number, entra = 0.12, sai = 0.35) => Math.min(1, k / entra, (1 - k) / sai);

export function desenharRajada(c: Ctx, r: Rajada, W: number, H: number, reduzido: boolean) {
  const k = Math.min(1, r.idade / r.dur);
  const s = r.semente ?? 0;
  c.save();
  switch (r.tipo) {
    case "texto": {
      const sobe = reduzido ? 0 : suave(k) * 34;
      const pulo = reduzido ? 1 : 1 + 0.35 * Math.max(0, 1 - k * 6);
      c.globalAlpha = opacidade(k, 0.08, 0.4);
      letreiro(c, r.texto ?? "", r.x, r.y - sobe, (r.tam ?? 18) * pulo, r.cor);
      break;
    }
    case "coracao": {
      const n = r.n ?? 1;
      c.globalAlpha = opacidade(k, 0.1, 0.35);
      if (!reduzido) {
        c.strokeStyle = comAlfa(r.cor, 0.8 * (1 - k));
        c.lineWidth = 3;
        c.beginPath();
        c.arc(r.x, r.y, 14 + k * 60, 0, TAU);
        c.stroke();
      }
      if (n < 0) {
        // o coração partido: as metades se separam e caem
        const abre = reduzido ? 5 : 3 + k * 16;
        const cai = reduzido ? 0 : k * k * 40;
        for (const lado of [-1, 1]) {
          c.save();
          c.translate(r.x + lado * abre, r.y - 30 + cai);
          c.rotate(reduzido ? lado * 0.15 : lado * k * 0.6);
          // a metade, cortada em zigue-zague pela rachadura
          c.beginPath();
          c.moveTo(0, -14);
          c.lineTo(-3, -6);
          c.lineTo(3, 0);
          c.lineTo(-2, 6);
          c.lineTo(0, 14);
          c.lineTo(lado * 30, 14);
          c.lineTo(lado * 30, -14);
          c.closePath();
          c.clip();
          coracao(c, 0, 0, 34, "#c0392b");
          c.restore();
        }
      } else {
        const y = r.y - (reduzido ? 30 : 20 + suave(k) * 46);
        const pulo = reduzido ? 1 : 1 + 0.4 * Math.max(0, 1 - k * 5);
        brilho(c, r.x, y, 40, r.cor, 0.5);
        coracao(c, r.x, y, 32 * pulo, r.cor);
        letreiro(c, `+${n}`, r.x + 26, y - 10, 18, "#ffffff");
      }
      break;
    }
    case "varredura": {
      // Prescrição: o tempo passa pela tela, da maleta à borda, e as colunas viram pó
      if (reduzido) {
        c.fillStyle = `rgba(128,112,89,${(0.3 * (1 - k)).toFixed(3)})`;
        c.fillRect(0, 0, W, H);
        break;
      }
      const frente = r.x + suave(k) * (W - r.x + 120);
      const g = c.createLinearGradient(frente - 140, 0, frente + 30, 0);
      g.addColorStop(0, "rgba(128,112,89,0)");
      g.addColorStop(0.75, "rgba(196,170,120,0.42)");
      g.addColorStop(1, "rgba(240,220,170,0)");
      c.fillStyle = g;
      c.fillRect(frente - 140, 0, 170, H);
      c.fillStyle = "rgba(170,150,110,0.8)";
      for (let i = 0; i < 40; i++) {
        const px = frente - 150 * ruido(s + i);
        const py = H * ruido(s + i + 100) - k * 30 * ruido(i);
        c.globalAlpha = (1 - k) * ruido(i + 7);
        c.fillRect(px, py, 2 + ruido(i + 3) * 2, 2 + ruido(i + 3) * 2);
      }
      break;
    }
    case "feixe": {
      const x2 = r.x2 ?? r.x;
      const y2 = r.y2 ?? r.y;
      const larg = reduzido ? 4 : 3 + 9 * (1 - k);
      c.globalAlpha = opacidade(k, 0.05, 0.5);
      c.lineCap = "round";
      let traco: string | CanvasGradient = r.cor;
      if (r.arcoiris) {
        const g = c.createLinearGradient(r.x, r.y, x2, y2);
        ["#ff5e5e", "#ffb347", "#fff275", "#6ee7a8", "#6ec8ff", "#b48cff"].forEach((cor, i) => g.addColorStop(i / 5, cor));
        traco = g;
      }
      c.strokeStyle = traco;
      c.globalAlpha *= 0.35;
      c.lineWidth = larg * 2.6;
      c.beginPath();
      c.moveTo(r.x, r.y);
      c.lineTo(x2, y2);
      c.stroke();
      c.globalAlpha /= 0.35;
      c.lineWidth = larg;
      c.stroke();
      c.strokeStyle = "rgba(255,255,255,0.9)";
      c.lineWidth = Math.max(1, larg / 3);
      c.stroke();
      brilho(c, x2, y2, 26, r.arcoiris ? "#ffffff" : r.cor, 0.7 * (1 - k));
      break;
    }
    case "garras": {
      // três arranhões em brasa atravessando a coluna, riscados um depois do outro
      const alt = r.y2 ?? 120;
      c.lineCap = "round";
      for (let i = 0; i < 3; i++) {
        const ini = reduzido ? 0 : i * 0.08;
        const risca = reduzido ? 1 : Math.min(1, Math.max(0, (k - ini) / 0.18));
        if (risca <= 0) continue;
        const ox = r.x - 22 + i * 22;
        const [ax, ay, bx, by] = [ox - 14, r.y - alt / 2, ox + 14, r.y + alt / 2];
        const ex = ax + (bx - ax) * risca;
        const ey = ay + (by - ay) * risca;
        c.globalAlpha = opacidade(k, 0.02, 0.45);
        c.strokeStyle = "rgba(255,120,40,0.45)";
        c.lineWidth = 12;
        c.beginPath();
        c.moveTo(ax, ay);
        c.lineTo(ex, ey);
        c.stroke();
        c.strokeStyle = "#ffe2a8";
        c.lineWidth = 4;
        c.stroke();
      }
      break;
    }
    case "chamas": {
      c.globalAlpha = opacidade(k, 0.1, 0.4);
      if (r.falhou) {
        // não renasceu: só fumaça subindo
        for (let i = 0; i < 6; i++) {
          const sobe = reduzido ? 10 : k * 70 * (0.6 + ruido(i) * 0.6);
          brilho(c, r.x + (ruido(i + 9) - 0.5) * 30, r.y - sobe, 16 + k * 14, "#8a8a8a", 0.5);
        }
        break;
      }
      brilho(c, r.x, r.y - 20, 70, "#ff8a3d", 0.55);
      if (reduzido) break;
      for (let i = 0; i < 7; i++) {
        const fx = r.x + (i - 3) * 9;
        const alt = (50 + ruido(i) * 50) * Math.sin(Math.min(1, k * 2) * Math.PI * 0.5) * (1 - k * 0.5);
        const ond = Math.sin(r.idade * 18 + i * 2) * 5;
        const g = c.createLinearGradient(fx, r.y + 20, fx, r.y + 20 - alt);
        g.addColorStop(0, "rgba(255,90,30,0.9)");
        g.addColorStop(0.6, "rgba(255,190,60,0.8)");
        g.addColorStop(1, "rgba(255,240,150,0)");
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(fx - 9, r.y + 20);
        c.quadraticCurveTo(fx - 8 + ond, r.y + 20 - alt * 0.5, fx + ond, r.y + 20 - alt);
        c.quadraticCurveTo(fx + 8 + ond, r.y + 20 - alt * 0.5, fx + 9, r.y + 20);
        c.fill();
      }
      break;
    }
    case "correntes": {
      // Liberdade: a corrente se parte no meio e as metades voam para os lados
      c.globalAlpha = opacidade(k, 0.05, 0.4);
      const abre = reduzido ? 8 : 6 + suave(k) * 46;
      c.strokeStyle = "#c9ccd3";
      c.lineWidth = 3.5;
      for (const lado of [-1, 1])
        for (let i = 0; i < 3; i++) {
          c.save();
          c.translate(r.x + lado * (abre + i * 14), r.y + (reduzido ? 0 : k * k * 30) + i * lado * 2);
          c.rotate(lado * (reduzido ? 0.2 : k * 1.2) + (i % 2 ? Math.PI / 2 : 0));
          c.beginPath();
          c.ellipse(0, 0, 8, 4.5, 0, 0, TAU);
          c.stroke();
          c.restore();
        }
      if (!reduzido) for (let i = 0; i < 6; i++) cintilar(c, r.x + (ruido(i) - 0.5) * 60 * k, r.y - 20 * k + (ruido(i + 5) - 0.5) * 40 * k, 4, "#ffffff");
      break;
    }
    case "simbolos": {
      const n = r.n ?? 8;
      c.globalAlpha = opacidade(k, 0.05, 0.45);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + s;
        const d = reduzido ? 30 : 16 + suave(k) * 74;
        c.save();
        c.translate(r.x + Math.cos(a) * d, r.y + Math.sin(a) * d * 0.8);
        if (!reduzido) c.rotate(Math.sin(a) * k * 1.5);
        letreiro(c, r.texto ?? "§", 0, 0, r.tam ?? 20, r.cor);
        c.restore();
      }
      break;
    }
    case "enxame": {
      // Praga: a nuvem de gafanhotos rodopia em volta de você e se espalha
      const n = r.n ?? 26;
      if (reduzido) {
        brilho(c, r.x, r.y, 70, r.cor, 0.45 * (1 - k));
        break;
      }
      c.globalAlpha = opacidade(k, 0.1, 0.3);
      for (let i = 0; i < n; i++) {
        const a = ruido(i + s) * TAU + k * TAU * (1 + ruido(i) * 0.8);
        const d = 20 + ruido(i + 50) * 30 + suave(k) * 110;
        const gx = r.x + Math.cos(a) * d;
        const gy = r.y + Math.sin(a) * d * 0.7;
        c.save();
        c.translate(gx, gy);
        c.rotate(a + Math.PI / 2);
        c.fillStyle = r.cor;
        c.beginPath();
        c.ellipse(0, 0, 4.5, 1.8, 0, 0, TAU);
        c.fill();
        c.fillStyle = "rgba(230,255,200,0.6)";
        const bate = Math.sin(r.idade * 50 + i) * 2;
        c.beginPath();
        c.ellipse(-1, -2 - bate * 0.3, 3, 1.4 + bate * 0.3, -0.6, 0, TAU);
        c.fill();
        c.restore();
      }
      break;
    }
    case "anel": {
      const r0 = r.tam ?? 20;
      const r1 = r.x2 ?? 80;
      const raio = reduzido ? r1 : r0 + (r1 - r0) * suave(k);
      c.strokeStyle = r.cor;
      c.globalAlpha = (1 - k) * 0.85;
      c.lineWidth = reduzido ? 2 : 2 + 5 * (1 - k);
      c.beginPath();
      c.arc(r.x, r.y, raio, 0, TAU);
      c.stroke();
      break;
    }
    case "estilhacos": {
      // o Habeas Corpus estilhaça: os cacos de vidro azul voam para fora
      if (reduzido) {
        c.strokeStyle = `rgba(150,210,255,${(1 - k).toFixed(3)})`;
        c.lineWidth = 2.5;
        c.beginPath();
        c.arc(r.x, r.y, 36, 0, TAU);
        c.stroke();
        break;
      }
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + ruido(i + s) * 0.4;
        const d = 34 + suave(k) * (50 + ruido(i) * 40);
        c.save();
        c.translate(r.x + Math.cos(a) * d, r.y + Math.sin(a) * d + k * k * 30);
        c.rotate(a + k * 4 * (ruido(i + 3) - 0.5));
        c.globalAlpha = 1 - k;
        c.fillStyle = "rgba(170,220,255,0.75)";
        c.strokeStyle = "rgba(255,255,255,0.95)";
        c.lineWidth = 1;
        const t = 5 + ruido(i + 8) * 6;
        c.beginPath();
        c.moveTo(-t, -t * 0.4);
        c.lineTo(t, 0);
        c.lineTo(-t * 0.3, t * 0.6);
        c.closePath();
        c.fill();
        c.stroke();
        c.restore();
      }
      break;
    }
    case "moedas": {
      // moedas saindo de você: para quem as tomou (Bloqueio de bens) ou caindo e sumindo (Custas)
      const n = r.n ?? 6;
      for (let i = 0; i < n; i++) {
        const ini = (i / n) * 0.35;
        const kk = Math.min(1, Math.max(0, (k - ini) / (1 - ini)));
        if (kk <= 0) continue;
        const u = reduzido ? 0.25 : suave(kk);
        const ox = (ruido(i + s) - 0.5) * 26;
        const oy = (ruido(i + s + 9) - 0.5) * 20;
        const mx = r.x + ox + (r.x2 ?? 0) * u;
        const my = r.y + oy + (r.y2 ?? 0) * u - (reduzido ? 0 : Math.sin(u * Math.PI) * 30);
        c.globalAlpha = 1 - kk * kk;
        brilho(c, mx, my, 12, r.cor, 0.5);
        c.fillStyle = "#f4c542";
        c.strokeStyle = "#a8781a";
        c.lineWidth = 1.5;
        c.beginPath();
        c.ellipse(mx, my, reduzido ? 6 : Math.max(1.2, 6 * Math.abs(Math.cos(r.idade * 10 + i))), 6, 0, 0, TAU);
        c.fill();
        c.stroke();
      }
      break;
    }
    case "icones": {
      // Carga dos autos: os poderes ligados são levados embora, girando
      const imgs = r.imgs ?? [];
      imgs.forEach((img, i) => {
        if (!img.complete || !img.naturalWidth) return;
        const u = reduzido ? 0 : suave(k);
        const ix = r.x + (i - (imgs.length - 1) / 2) * 30 - u * 90;
        const iy = r.y - 30 - u * 110;
        const tam = 30 * (1 - u * 0.5);
        c.save();
        c.globalAlpha = 1 - k;
        c.translate(ix, iy);
        if (!reduzido) c.rotate(u * 3 * (i % 2 ? 1 : -1));
        c.drawImage(img, -tam / 2, -tam / 2, tam, tam);
        c.restore();
      });
      if (!reduzido) {
        c.strokeStyle = comAlfa(r.cor, 1 - k);
        c.lineWidth = 2;
        c.setLineDash([4, 5]);
        c.beginPath();
        c.moveTo(r.x, r.y);
        c.quadraticCurveTo(r.x - 20, r.y - 80, r.x - 90 * suave(k), r.y - 140 * suave(k));
        c.stroke();
      }
      break;
    }
    case "lancamento": {
      // o seu ataque saindo: uma bola de luz na sua cor para cada adversário
      const alvos = r.alvos ?? [];
      c.globalAlpha = reduzido ? 1 - k : 1;
      brilho(c, r.x, r.y, 60 * (1 - k), r.cor, 0.8);
      if (!reduzido && k < 0.5) {
        c.strokeStyle = comAlfa(r.cor, 1 - k * 2);
        c.lineWidth = 4;
        c.beginPath();
        c.arc(r.x, r.y, 20 + k * 120, 0, TAU);
        c.stroke();
      }
      for (const [ax, ay] of alvos) {
        if (reduzido) {
          c.strokeStyle = comAlfa(r.cor, 0.7 * (1 - k));
          c.lineWidth = 3;
          c.setLineDash([6, 6]);
          c.beginPath();
          c.moveTo(r.x, r.y);
          c.lineTo(ax, ay);
          c.stroke();
          continue;
        }
        const u = suave(k);
        const cx = (r.x + ax) / 2;
        const cy = Math.min(r.y, ay) - 60;
        const px = (1 - u) ** 2 * r.x + 2 * (1 - u) * u * cx + u * u * ax;
        const py = (1 - u) ** 2 * r.y + 2 * (1 - u) * u * cy + u * u * ay;
        for (let j = 1; j <= 6; j++) {
          const v = Math.max(0, u - j * 0.035);
          const tx = (1 - v) ** 2 * r.x + 2 * (1 - v) * v * cx + v * v * ax;
          const ty = (1 - v) ** 2 * r.y + 2 * (1 - v) * v * cy + v * v * ay;
          brilho(c, tx, ty, 18 - j * 2, r.cor, 0.7 - j * 0.09);
        }
        brilho(c, px, py, 28, r.cor, 1);
        c.fillStyle = "#ffffff";
        c.beginPath();
        c.arc(px, py, 6, 0, TAU);
        c.fill();
        cintilar(c, px, py, 12, "rgba(255,255,255,0.9)");
      }
      break;
    }
    case "raios": {
      // Tesouro: o baú abre e a luz dourada sai em raios
      brilho(c, r.x, r.y, 70 * (reduzido ? 1 : 0.5 + k), r.cor, 0.6 * (1 - k));
      if (reduzido) break;
      c.globalAlpha = 1 - k;
      c.fillStyle = comAlfa(r.cor, 0.45);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + k * 0.8;
        const r0 = 16;
        const r1 = 40 + suave(k) * 70;
        c.beginPath();
        c.moveTo(r.x + Math.cos(a - 0.08) * r0, r.y + Math.sin(a - 0.08) * r0);
        c.lineTo(r.x + Math.cos(a) * r1, r.y + Math.sin(a) * r1);
        c.lineTo(r.x + Math.cos(a + 0.08) * r0, r.y + Math.sin(a + 0.08) * r0);
        c.closePath();
        c.fill();
      }
      break;
    }
    case "pena": {
      const t = r.idade;
      const px = r.x + (r.vx ?? -40) * t + Math.sin(t * 5 + s) * 8;
      const py = r.y + (r.vy ?? 30) * t;
      c.globalAlpha = opacidade(k, 0.15, 0.5) * 0.9;
      c.translate(px, py);
      c.rotate(Math.sin(t * 4 + s) * 0.6 + 0.4);
      c.fillStyle = r.cor;
      c.beginPath();
      c.moveTo(0, -7);
      c.quadraticCurveTo(4, -2, 0, 7);
      c.quadraticCurveTo(-4, -2, 0, -7);
      c.fill();
      c.strokeStyle = "rgba(255,255,255,0.7)";
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(0, -6);
      c.lineTo(0, 8);
      c.stroke();
      break;
    }
    case "faisca": {
      const t = r.idade;
      c.globalAlpha = 1 - k;
      cintilar(c, r.x + (r.vx ?? 0) * t, r.y + (r.vy ?? 0) * t, (r.tam ?? 4) * (1 - k * 0.5), r.cor);
      break;
    }
    case "poeira": {
      // a poeira levantada pelo galope: uma nuvem clara que cresce e some
      c.globalAlpha = (1 - k) * 0.7;
      brilho(c, r.x + (r.vx ?? -90) * r.idade, r.y + (r.vy ?? -10) * r.idade, 8 + k * 22, r.cor, 0.8);
      break;
    }
    case "gota": {
      const t = r.idade;
      const gy = r.y + 0.5 * 420 * t * t;
      c.globalAlpha = 1 - k;
      c.fillStyle = r.cor;
      c.beginPath();
      c.moveTo(r.x, gy - 5);
      c.quadraticCurveTo(r.x + 3.5, gy + 1, r.x, gy + 3);
      c.quadraticCurveTo(r.x - 3.5, gy + 1, r.x, gy - 5);
      c.fill();
      break;
    }
  }
  c.restore();
}
