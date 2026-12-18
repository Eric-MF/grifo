// A execução dos poderes (execucao.ts): todos os desenhos rodam, com efeitos completos e com menos efeitos, em
// qualquer momento da rajada, sem erro e sem deixar o pincel mexido (cada um devolve o estado do canvas).
import { beforeAll, describe, expect, it } from "vitest";
import * as exec from "../src/games/flap-suitcase/execucao";
import type { Rajada, TipoRajada } from "../src/games/flap-suitcase/execucao";

// um canvas de mentira: aceita qualquer chamada, conta os save/restore e, como o de verdade, o restore devolve as
// propriedades (opacidade, cor, espessura…) como estavam no save
function canvasFalso() {
  const estado = { pilha: 0, chamadas: 0 };
  const gradiente = { addColorStop: () => {} };
  const alvo: Record<string, unknown> = { globalAlpha: 1, measureText: () => ({ width: 30 }), createRadialGradient: () => gradiente, createLinearGradient: () => gradiente };
  const guardados: Record<string, unknown>[] = [];
  const c = new Proxy(alvo, {
    get(o, k: string) {
      if (k === "save")
        return () => {
          estado.pilha++;
          guardados.push({ ...o });
        };
      if (k === "restore")
        return () => {
          estado.pilha--;
          Object.assign(o, guardados.pop());
        };
      if (k in o) return o[k];
      return () => void estado.chamadas++;
    },
    set(o, k: string, v) {
      o[k] = v;
      return true;
    },
  });
  return { c: c as unknown as CanvasRenderingContext2D, estado };
}

beforeAll(() => {
  // os brilhos saem de imagens prontas (document.createElement("canvas"))
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => canvasFalso().c }) } as unknown as Document;
});

const TIPOS: TipoRajada[] = ["texto", "coracao", "varredura", "feixe", "garras", "chamas", "correntes", "simbolos", "enxame", "anel", "estilhacos", "moedas", "icones", "lancamento", "raios", "pena", "faisca", "gota", "poeira"];

describe("execução dos poderes", () => {
  it("cada rajada desenha do começo ao fim, com e sem menos efeitos, e devolve o canvas como estava", () => {
    for (const reduzido of [false, true])
      for (const tipo of TIPOS)
        for (const k of [0, 0.05, 0.3, 0.6, 0.99]) {
          const { c, estado } = canvasFalso();
          const r: Rajada = { tipo, x: 100, y: 200, idade: k, dur: 1, cor: "#e25b5b", x2: 300, y2: 150, n: tipo === "coracao" && k > 0.5 ? -1 : 3, alvos: [[300, 100]], imgs: [{ complete: true, naturalWidth: 32 } as HTMLImageElement], texto: "+3", semente: 7 };
          exec.desenharRajada(c, r, 800, 600, reduzido);
          expect(estado.pilha, `${tipo} k=${k} reduzido=${reduzido}`).toBe(0);
          if (k >= 0.3) expect(estado.chamadas, `${tipo} desenhou algo`).toBeGreaterThan(0);
        }
  });
  it("os estados desenham sem mexer no pincel", () => {
    const col = { x: 300, topo: 200, base: 340, chao: 560, larg: 74 };
    const chamadas: [string, (c: CanvasRenderingContext2D, red: boolean) => void][] = [
      ["bolhaEscudo", (c, red) => exec.bolhaEscudo(c, 100, 200, 37, 1.3, 0.1, red)],
      ["campoIma", (c, red) => exec.campoIma(c, 100, 200, 170, "#e25b5b", 1.3, red, [[150, 220]])],
      ["relogioPrazo", (c) => exec.relogioPrazo(c, 100, 200, 46, 0.4, "#8f7ad6")],
      ["contornoMini", (c, red) => exec.contornoMini(c, 100, 200, 34, "#4fb38a", 1, red)],
      ["haloDourado", (c, red) => exec.haloDourado(c, 100, 200, 1, red, true)],
      ["guiaSimples", (c, red) => exec.guiaSimples(c, 100, 200, [[300, 250]], 1, red)],
      ["sonar", (c, red) => exec.sonar(c, 100, 200, 170, "#8a76c0", 1, red)],
      ["pomodoro", (c) => exec.pomodoro(c, 100, 200, 42, 0.5)],
      ["setasAgravo", (c, red) => exec.setasAgravo(c, 100, 200, 47, "#c9a64a", 1, red)],
      ["lupaRondando", (c, red) => exec.lupaRondando(c, 100, 200, "#3f6fa8", 1, red)],
      ["estrelasCoruja", (c, red) => exec.estrelasCoruja(c, 100, 200, "#8b80d8", 1, red)],
      ["alcanceBatida", (c) => exec.alcanceBatida(c, 100, 200, 120, "#f5e6b0")],
      ["boleto", (c, red) => exec.boleto(c, 100, 200, "#c0392b", 1, red)],
      ["relogioPressa", (c, red) => exec.relogioPressa(c, 100, 200, "#e67e22", 1, red)],
      ["pesosDeChumbo", (c, red) => exec.pesosDeChumbo(c, 100, 200, "#555555", 1, red)],
      ["fitaVermelha", (c) => exec.fitaVermelha(c, 100, 200, 1, "#95a5a6")],
      ["selo", (c) => exec.selo(c, 100, 200, "×2", "#c98a2e")],
      ["geloNaColuna", (c) => exec.geloNaColuna(c, col)],
      ["vaoEquilibrado", (c, red) => exec.vaoEquilibrado(c, col, "#d9a441", 1, red)],
      ["rachadaInocente", (c) => exec.rachadaInocente(c, col)],
      ["colunaArquivada", (c) => exec.colunaArquivada(c, col, "#a88a5c")],
      ["setaMovel", (c, red) => exec.setaMovel(c, col, "#ec7063", 1, red)],
      ["bilheteEmenda", (c) => exec.bilheteEmenda(c, col, "#ec7063")],
      ["vinheta", (c) => exec.vinheta(c, 800, 600, "#6f5bc0", 0.3)],
    ];
    for (const reduzido of [false, true])
      for (const [nome, f] of chamadas) {
        const { c, estado } = canvasFalso();
        f(c, reduzido);
        expect(estado.pilha, nome).toBe(0);
        expect(c.globalAlpha, `${nome} devolve a opacidade`).toBe(1);
      }
  });
  it("as cores ganham transparência", () => {
    expect(exec.comAlfa("#ff0000", 0.5)).toBe("rgba(255,0,0,0.500)");
    expect(exec.comAlfa("#0f0", 1)).toBe("rgba(0,255,0,1.000)");
    expect(exec.comAlfa("rgb(1,2,3)", 0.5)).toBe("rgb(1,2,3)");
  });
});
