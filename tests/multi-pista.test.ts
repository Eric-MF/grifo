import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ATAQUE_DO_PODER, DURACAO_EFEITO, PODERES_OFENSIVOS, ataqueDe, ehEfeitoAtaque, poderesDoOrbe } from "../src/games/flap-suitcase/ataques";
import { criarPista, opacidadeApagao, PASSO_FISICA, preverVoo } from "../src/games/flap-suitcase/multi";
import { PODERES } from "../src/games/flap-suitcase/powers";
import { compactar, expandir, limparNome, mensagemValida } from "../src/games/multi/protocolo";

describe("pista do jogo online", () => {
  it("a mesma semente dá a mesma pista, em qualquer ordem de consulta", () => {
    const a = criarPista(1234);
    const b = criarPista(1234);
    const vaosA = Array.from({ length: 60 }, (_, k) => a.vao(k));
    // b consulta de trás para frente (o espectador pula direto para uma coluna adiante)
    const vaosB = Array.from({ length: 60 }, (_, k) => b.vao(59 - k)).reverse();
    expect(vaosB).toEqual(vaosA);
    expect(Array.from({ length: 200 }, (_, k) => a.temOrbe(k))).toEqual(Array.from({ length: 200 }, (_, k) => b.temOrbe(199 - k)).reverse());
    expect(a.rng(7)()).toBe(b.rng(7)());
  });
  it("sementes diferentes dão pistas diferentes", () => {
    const a = criarPista(1);
    const b = criarPista(2);
    expect(Array.from({ length: 20 }, (_, k) => a.vao(k))).not.toEqual(Array.from({ length: 20 }, (_, k) => b.vao(k)));
  });
  it("o vão fica entre 0 e 1 e anda no máximo 0,7 da faixa por coluna", () => {
    const p = criarPista(99);
    let antes = 0.5;
    for (let k = 0; k < 500; k++) {
      const v = p.vao(k);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      expect(Math.abs(v - antes)).toBeLessThanOrEqual(0.7 + 1e-9);
      antes = v;
    }
  });
  it("o primeiro orbe vem na 5ª coluna, e os outros a cada 6 a 11", () => {
    const p = criarPista(5);
    const orbes = Array.from({ length: 300 }, (_, k) => k).filter((k) => p.temOrbe(k));
    expect(orbes[0]).toBe(4);
    for (let i = 1; i < orbes.length; i++) {
      expect(orbes[i]! - orbes[i - 1]!).toBeGreaterThanOrEqual(6);
      expect(orbes[i]! - orbes[i - 1]!).toBeLessThanOrEqual(11);
    }
  });
});

describe("apagão (PJe fora do ar)", () => {
  it("com menos efeitos, não pisca", () => {
    for (const t of [0, 0.3, 0.8, 1.5, 4]) expect(opacidadeApagao(t, true)).toBe(0.55);
  });
  it("escurece e volta devagar: um ciclo de 1,6 s, entre 0 e 0,93", () => {
    expect(opacidadeApagao(0, false)).toBe(0);
    expect(opacidadeApagao(0.8, false)).toBeCloseTo(0.93);
    for (let t = 0; t < 6; t += 0.05) {
      const a = opacidadeApagao(t, false);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(0.93 + 1e-9);
    }
  });
});

describe("ataques", () => {
  it("todo poder geral tem versão ofensiva; os dos personagens não", () => {
    for (const p of PODERES) expect(!!ataqueDe(p.id), p.id).toBe(!p.personagem);
  });
  it("os efeitos existem e os poderes só de ataque têm ícone", () => {
    for (const a of [...Object.values(ATAQUE_DO_PODER), ...PODERES_OFENSIVOS]) {
      expect(ehEfeitoAtaque(a!.efeito)).toBe(true);
      expect(a!.duracao).toBe(DURACAO_EFEITO[a!.efeito]);
    }
    for (const p of PODERES_OFENSIVOS) expect(existsSync(`public${p.icone}`), p.icone).toBe(true);
  });
  it("os poderes pedidos: crescer, acelerar, míssil, piscar e a cópia falsa, e os cinco a mais", () => {
    expect(PODERES_OFENSIVOS.map((p) => p.efeito).sort()).toEqual(["acelerar", "cancelar", "crescer", "custas", "fraco", "homonimo", "ligacao", "missil", "piscar", "rachar"]);
    expect(PODERES_OFENSIVOS.map((p) => p.nome)).toEqual(
      expect.arrayContaining(["Anuidade da OAB", "PJe fora do ar", "Honorários indeferidos", "Custas processuais", "Cliente ligando", "Embargos protelatórios", "Emenda à inicial", "Carga dos autos"]),
    );
    // ids e nomes sem repetir
    expect(new Set(PODERES_OFENSIVOS.map((p) => p.id)).size).toBe(PODERES_OFENSIVOS.length);
    expect(new Set(PODERES_OFENSIVOS.map((p) => p.nome)).size).toBe(PODERES_OFENSIVOS.length);
  });
});

describe("poderes dos orbes", () => {
  const ids = (o: Parameters<typeof poderesDoOrbe>[0]) => poderesDoOrbe(o).map((p) => p.id);
  const ofensivos = PODERES_OFENSIVOS.map((p) => p.id);
  it("sozinho: os gerais e o do personagem (com peso dois), sem os de ataque", () => {
    const x = ids({ personagem: "balanca", revisao: true, online: false, soAtaque: false });
    expect(x.filter((id) => id === "equilibrio")).toHaveLength(2);
    expect(x).toContain("escudo");
    expect(x.some((id) => ofensivos.includes(id as never))).toBe(false);
  });
  it("online: também os só de ataque", () => {
    const x = ids({ personagem: "maleta", revisao: true, online: true, soAtaque: false });
    for (const id of ofensivos) expect(x).toContain(id);
    expect(x).toContain("escudo");
  });
  it("online com “Só poderes de ataque”: apenas eles", () => {
    expect(ids({ personagem: "maleta", revisao: true, online: true, soAtaque: true }).sort()).toEqual([...ofensivos].sort());
  });
  it("a Revisão Criminal sai quando o limite de vidas foi atingido", () => {
    expect(ids({ personagem: "maleta", revisao: false, online: false, soAtaque: false })).not.toContain("revisao");
  });
});

describe("mensagens da rede", () => {
  it("aceita as válidas e recusa as malformadas", () => {
    expect(mensagemValida({ t: "v", y: 0.4, v: -0.68, g: 2.4, m: 1.2, p: 3.2, s: 0.7, e: 0, pt: 3 })).toBe(true);
    expect(mensagemValida({ t: "v", y: 0.4, v: -0.68, g: 2.4, m: 1.2, p: 3.2, s: 0.7, e: 5, pt: 3 })).toBe(false);
    expect(mensagemValida({ t: "ataque", poder: "honorarios" })).toBe(true);
    expect(mensagemValida({ t: "ataque", efeito: "missil", nome: "Mandado de prisão" })).toBe(false);
    expect(mensagemValida({ t: "v", y: "0.4" })).toBe(false);
    expect(mensagemValida({ t: "penhora", moedas: 9999 })).toBe(false);
    expect(mensagemValida({ t: "palpite", texto: "x".repeat(500) })).toBe(false);
    expect(mensagemValida({ t: "desconhecida" })).toBe(false);
    expect(mensagemValida(null)).toBe(false);
  });
  it("limpa o nome", () => {
    expect(limparNome("  Ana   Maria  ")).toBe("Ana Maria");
    expect(limparNome("a".repeat(30))).toHaveLength(16);
  });
});

describe("voo dos outros jogadores (a conta entre uma mensagem e outra)", () => {
  // o integrador do motor (engine.ts): a velocidade soma a gravidade até a queda máxima, e depois a posição anda
  const motor = (v: { y: number; vy: number; g: number; vmax: number }, segundos: number) => {
    let { y, vy } = v;
    for (let i = 0; i < Math.round(segundos / PASSO_FISICA); i++) {
      vy = Math.min(v.vmax, vy + v.g * PASSO_FISICA);
      y += vy * PASSO_FISICA;
    }
    return y;
  };
  // um mundo de 1200 px de altura (celular em pé): em frações dele, a gravidade (1450 px/s²), a batida (-410 px/s) e a
  // queda máxima (720 px/s); começa alto, para não chegar ao chão no tempo do teste
  const H = 1200;
  const voo = { p: 2, vp: 0.8, y: 0.15, vy: -410 / H, g: 1450 / H, vmax: 720 / H, parado: false };
  it("a conta acompanha a física do motor: menos de 1 px em 1,5 s, depois da batida de asas", () => {
    for (const t of [0.1, 0.3, 0.6, 1, 1.5]) expect(Math.abs(preverVoo(voo, t).y - motor(voo, t)) * H, `t=${t}`).toBeLessThan(1);
  });
  it("na queda máxima, desce em linha reta", () => {
    const caindo = { ...voo, y: 0.1, vy: 720 / H };
    expect(Math.abs(preverVoo(caindo, 1).y - motor(caindo, 1)) * H).toBeLessThan(1);
  });
  it("o avanço na pista é constante; parado, não se mexe", () => {
    expect(preverVoo(voo, 2).p).toBeCloseTo(2 + 0.8 * 2);
    expect(preverVoo({ ...voo, parado: true }, 2)).toEqual({ y: 0.15, p: 2 });
  });
  it("sem mensagem por mais de 4 s, para de andar; e fica dentro da tela", () => {
    expect(preverVoo(voo, 10).p).toBeCloseTo(preverVoo(voo, 4).p);
    expect(preverVoo(voo, 10).y).toBe(1);
  });
  it("a mensagem curta guarda o voo com precisão de menos de 0,1 px", () => {
    const est = { voo: { p: 12.3456789, vp: 0.87654321, y: 0.43219876, vy: -0.6833333, g: 2.4166667, vmax: 1.2, parado: false }, vivo: true, pontos: 37 };
    const m = compactar(est);
    expect(JSON.stringify(m).length).toBeLessThan(90);
    const de = expandir(m);
    expect(Math.abs(preverVoo(de.voo, 1).y - preverVoo(est.voo, 1).y) * H).toBeLessThan(0.1);
    expect(de.vivo).toBe(true);
    expect(de.pontos).toBe(37);
    expect(expandir(compactar({ ...est, vivo: false })).vivo).toBe(false);
  });
});
