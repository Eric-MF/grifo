// O que chega de outro jogador no jogo online: ids, textos, números e a sala do hospedeiro, todos conferidos antes
// de valer (ver src/games/multi/protocolo.ts e rede.ts).
import { describe, expect, it } from "vitest";
import { PODERES_OFENSIVOS, ataqueDe, ehEfeitoAtaque } from "../src/games/flap-suitcase/ataques";
import modulo from "../src/games/flap-suitcase/index";
import { CORES_JOGADORES } from "../src/games/flap-suitcase/multi";
import { PODERES } from "../src/games/flap-suitcase/powers";
import {
  COLUNAS_POR_SEGUNDO_MAX,
  PONTOS_POR_COLUNA_MAX,
  idValido,
  lerSala,
  limitarVoo,
  limparNome,
  limparTexto,
  mensagemValida,
  VIDAS_SALA_MAX,
} from "../src/games/multi/protocolo";
import { limiteDeRitmo } from "../src/games/multi/rede";
import { nomeDeQuestao } from "../src/quiz/nomes";

const A = "AbCdEfGhIjKlMnOpQrSt";
const B = "local-k3j4h5g6";
const catalogo = { personagens: ["maleta", "grifo"], estilos: ["classico", "noite", "pixel", "praia"] };
const salaBoa = () => ({
  chave: "K7P2QX",
  host: A,
  fase: "votacao",
  jogadores: [
    { id: A, nome: "Ana", personagem: "maleta", cor: CORES_JOGADORES[0] },
    { id: B, nome: "Bia", personagem: "grifo", cor: CORES_JOGADORES[1] },
  ],
  modo: "todos",
  nivel: 2,
  times: {},
  mapas: ["classico", "noite"],
  votos: { [B]: "noite" },
  rodada: 1,
  eliminados: [],
  placar: { [A]: 12, [B]: 30 },
  placarRodada: 1,
});
const ler = (x: unknown) => lerSala(x, { chave: "K7P2QX", ...catalogo });

describe("ids de jogador", () => {
  it("aceita os da biblioteca e os do teste local", () => {
    expect(idValido(A)).toBe(true);
    expect(idValido(B)).toBe(true);
  });
  it("recusa o que viraria chave perigosa ou estranha num objeto", () => {
    for (const id of ["__proto__", "constructor", "toString", "hasOwnProperty", "<script>", "a b c d", "abc", "x".repeat(65), 42, null])
      expect(idValido(id), String(id)).toBe(false);
  });
});

describe("textos de outros jogadores", () => {
  it("tira o que não se vê ou vira o texto ao contrário", () => {
    expect(limparTexto("Ana‮odnum‬", 40)).toBe("Anaodnum");
    expect(limparTexto("A​n‍a﻿\u0007\u0000", 40)).toBe("Ana");
    expect(limparTexto("linha outra\nmais", 40)).toBe("linha outra mais");
    expect(limparTexto("oi\u{E0041}\u{E0042}", 40)).toBe("oi");
  });
  it("não empilha acentos (texto que transborda a linha)", () => {
    const zalgo = "a" + "́̂̃̄̅̆".repeat(5);
    expect(limparTexto(zalgo, 40)).toBe("á̂".normalize("NFC"));
  });
  it("corta no tamanho sem partir um emoji", () => {
    const t = limparTexto("😀".repeat(20), 16);
    expect(Array.from(t)).toHaveLength(16);
    expect(t.endsWith("😀")).toBe(true);
  });
  it("HTML continua texto (quem desenha é o React, que escapa)", () => {
    expect(limparNome("<img src=x onerror=alert(1)>")).toBe("<img src=x onerr");
  });
});

describe("mensagens com números e textos fora do esperado", () => {
  const v = { t: "v", y: 0.4, v: -0.68, g: 2.4, m: 1.2, p: 3.2, s: 0.7, e: 0, pt: 3 };
  it("recusa voo fora do possível", () => {
    expect(mensagemValida(v)).toBe(true);
    for (const muda of [{ y: 1e9 }, { p: -1e9 }, { s: 99 }, { pt: 1.5 }, { pt: -1 }, { pt: 1e12 }, { g: -3 }, { y: Infinity }, { v: Number.NaN }])
      expect(mensagemValida({ ...v, ...muda }), JSON.stringify(muda)).toBe(false);
  });
  it("o ataque é só o id de um poder (o nome sai da lista de cada um)", () => {
    expect(mensagemValida({ t: "ataque", poder: "anuidade" })).toBe(true);
    expect(mensagemValida({ t: "ataque", poder: "Anuidade <b>" })).toBe(false);
    expect(ataqueDe("constructor")).toBeUndefined();
    expect(ataqueDe("__proto__")).toBeUndefined();
    expect(ataqueDe("anuidade")?.nome).toBe("Anuidade da OAB");
    expect(ehEfeitoAtaque("toString")).toBe(false);
  });
  it("pergunta com id estranho ou alternativas demais não passa", () => {
    const ok = { t: "pergunta", id: "apelacao:12345", titulo: "Poder: Escudo", opcoes: ["A) x", "B) y"] };
    expect(mensagemValida(ok)).toBe(true);
    expect(mensagemValida({ ...ok, id: "../../etc" })).toBe(false);
    expect(mensagemValida({ ...ok, id: "a b" })).toBe(false);
    expect(mensagemValida({ ...ok, opcoes: ["1", "2", "3", "4", "5"] })).toBe(false);
    expect(mensagemValida({ ...ok, titulo: "x".repeat(121) })).toBe(false);
  });
  it("os nomes das questões são só os da mitologia", () => {
    expect(nomeDeQuestao("Fulano")).toBe(true);
    expect(nomeDeQuestao("Clique aqui")).toBe(false);
  });
});

describe("a sala do hospedeiro, refeita campo a campo", () => {
  it("a sala certa passa igual", () => {
    expect(ler(salaBoa())).toEqual(salaBoa());
  });
  it("recusa a de outra chave, sem o hospedeiro na lista, com jogadores demais ou repetidos", () => {
    expect(ler({ ...salaBoa(), chave: "OUTRA1" })).toBeNull();
    expect(ler({ ...salaBoa(), host: "ZzZzZzZzZzZzZzZzZzZz" })).toBeNull();
    const muitos = Array.from({ length: 9 }, (_, i) => ({ id: `local-jogador${i}`, nome: `J${i}`, personagem: "maleta", cor: CORES_JOGADORES[0] }));
    expect(ler({ ...salaBoa(), jogadores: [{ id: A, nome: "Ana", personagem: "maleta", cor: CORES_JOGADORES[0] }, ...muitos] })).toBeNull();
    expect(ler({ ...salaBoa(), jogadores: [salaBoa().jogadores[0], salaBoa().jogadores[0]] })).toBeNull();
    expect(ler({ ...salaBoa(), fase: "hackeada" })).toBeNull();
    expect(ler({ ...salaBoa(), modo: "deus" })).toBeNull();
    expect(ler({ ...salaBoa(), mapas: ["classico", "mapa-que-nao-existe"] })).toBeNull();
  });
  it("troca cor fora da paleta, personagem desconhecido e nome com invisíveis", () => {
    const s = salaBoa();
    s.jogadores[1] = { id: B, nome: "Bi‮a​", personagem: "constructor", cor: "url(https://exemplo.invalid/rastreio)" };
    const lida = ler(s)!;
    expect(lida.jogadores[1]).toEqual({ id: B, nome: "Bia", personagem: "maleta", cor: CORES_JOGADORES[1] });
  });
  it("registros só de quem está na sala, com valores esperados, e nada de campos a mais", () => {
    const bruta = JSON.parse(
      JSON.stringify({ ...salaBoa(), extra: "<script>", votos: { [B]: "praia", [A]: "noite" }, placar: { [A]: 1e12, [B]: 7.6, ["local-fantasma1"]: 99 } }).replace(
        '"votos":{',
        '"votos":{"__proto__":"noite",',
      ),
    );
    const lida = ler(bruta)!;
    expect(lida).not.toHaveProperty("extra");
    // "praia" não está entre os mapas da votação; __proto__ não é jogador
    expect(lida.votos).toEqual({ [A]: "noite" });
    expect(Object.getPrototypeOf(lida.votos)).toBe(Object.prototype);
    expect(lida.placar).toEqual({ [B]: 8 });
  });
  it("vidas extras do começo: inteiro de 1 a 10 (0 não vai na sala); fora disso, nenhuma", () => {
    expect(ler({ ...salaBoa(), vidas: 3 })!.vidas).toBe(3);
    expect(ler({ ...salaBoa(), vidas: VIDAS_SALA_MAX })!.vidas).toBe(10);
    for (const v of [0, -1, 11, 99, 2.5, "3", null, Infinity]) expect(ler({ ...salaBoa(), vidas: v })).not.toHaveProperty("vidas");
  });
  it("eliminados e colocações só de quem está na partida", () => {
    const s = { ...salaBoa(), fase: "resultado", times: { [A]: 0, [B]: 1 }, eliminados: [B, B, "local-fantasma1"], colocacoes: { [A]: 1, [B]: 2, x: 3 } };
    const lida = ler(s)!;
    expect(lida.eliminados).toEqual([B]);
    expect(lida.colocacoes).toEqual({ [A]: 1, [B]: 2 });
  });
});

describe("o voo dentro do possível", () => {
  const e = (p: number, pontos: number) => ({ voo: { p, vp: 1, y: 0.5, vy: 0, g: 2, vmax: 1, parado: false }, vivo: true, pontos });
  it("ninguém chega mais longe do que daria no tempo, nem tem pontos demais para as colunas que passou", () => {
    const l = limitarVoo(e(10_000, 9_999_999), 10);
    expect(l.voo.p).toBe(COLUNAS_POR_SEGUNDO_MAX * 10 + 5);
    expect(l.pontos).toBe(PONTOS_POR_COLUNA_MAX * l.voo.p + 500);
  });
  it("o voo de quem joga de verdade passa igual", () => {
    const ok = e(25, 80);
    expect(limitarVoo(ok, 30)).toBe(ok);
  });
});

describe("o ritmo de mensagens de cada jogador", () => {
  it("passa a rajada, barra o excesso e volta a aceitar com o tempo", () => {
    let t = 0;
    const r = limiteDeRitmo(30, 60, () => t);
    const aceitas = Array.from({ length: 100 }, () => r.aceita(A)).filter(Boolean).length;
    expect(aceitas).toBe(60);
    // o outro jogador não paga pelo excesso deste
    expect(r.aceita(B)).toBe(true);
    t += 1000;
    expect(Array.from({ length: 100 }, () => r.aceita(A)).filter(Boolean).length).toBe(30);
  });
  it("o ritmo do jogo (10 batidas de asas por segundo, por 1 minuto) nunca é barrado", () => {
    let t = 0;
    const r = limiteDeRitmo(30, 60, () => t);
    for (let i = 0; i < 600; i++, t += 100) expect(r.aceita(A)).toBe(true);
  });
});

describe("os ids do jogo têm o formato que a rede aceita", () => {
  it("personagens, estilos e poderes", () => {
    const ids = [...modulo.estilos.map((e) => e.id), ...(modulo.personagens ?? []).map((p) => p.id), ...PODERES.map((p) => p.id), ...PODERES_OFENSIVOS.map((p) => p.id)];
    expect(ids.filter((id) => !/^[a-z0-9-]{1,30}$/.test(id))).toEqual([]);
  });
});
