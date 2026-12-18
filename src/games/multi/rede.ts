// A conexão da sala. Em produção: WebRTC entre os navegadores, com o encontro feito pelos relays públicos da rede
// Nostr (biblioteca Trystero). A chave da sala é também a senha que cifra esse encontro: quem não tem a chave não
// entra, e os relays não leem o que passa. Depois do encontro, as mensagens vão direto de um navegador ao outro.
// Em desenvolvimento, `?rede=local` liga as abas do mesmo navegador sem internet (BroadcastChannel), para testar.
//
// A primeira barreira contra quem manda lixo: aqui só passa mensagem de id válido, com a forma esperada
// (mensagemValida), de até 64 KB, e no ritmo de um jogo (limiteDeRitmo). O que passa ainda é conferido pela sala.

import { idValido, MAX_JOGADORES, mensagemValida, type Mensagem } from "./protocolo";

export interface Conexao {
  /** o meu id na sala */
  eu: string;
  /** manda a mensagem a todos, ou só a `para` */
  enviar(msg: Mensagem, para?: string): void;
  aoReceber(fn: (msg: Mensagem, de: string) => void): void;
  aoEntrar(fn: (id: string) => void): void;
  aoSair(fn: (id: string) => void): void;
  /** um problema que a pessoa precisa ver (a sala cheia) */
  aoErro(fn: (mensagem: string) => void): void;
  sair(): void;
}

const APP_ID = "grifo.net.br/jogos";
/** Uma mensagem do jogo tem poucas centenas de bytes (a sala, uns poucos KB): mais que isto, a biblioteca descarta. */
const MAX_BYTES = 64 * 1024;
/** Quantos podem estar conectados à sala ao mesmo tempo: os 8 jogadores e alguns esperando a próxima partida. */
const MAX_CONECTADOS = MAX_JOGADORES + 4;

/**
 * O ritmo de cada um: até 30 mensagens por segundo, com folga de 60 de uma vez. O jogo manda uma a cada batida de asas
 * (umas 2 a 8 por segundo) e um sinal de vida a cada 2 s; quem passa disso está mandando lixo, e o excesso é ignorado.
 */
export function limiteDeRitmo(porSegundo = 30, rajada = 60, agora: () => number = () => performance.now()) {
  const baldes = new Map<string, { fichas: number; t: number }>();
  return {
    aceita(id: string): boolean {
      const t = agora();
      const b = baldes.get(id) ?? { fichas: rajada, t };
      b.fichas = Math.min(rajada, b.fichas + ((t - b.t) / 1000) * porSegundo);
      b.t = t;
      baldes.set(id, b);
      if (b.fichas < 1) return false;
      b.fichas--;
      return true;
    },
    esquecer(id: string) {
      baldes.delete(id);
    },
  };
}

/** O transporte: "p2p" (Trystero) ou "local" (abas do mesmo navegador). */
export type Transporte = "p2p" | "local";

export async function conectar(chave: string, transporte: Transporte): Promise<Conexao> {
  return transporte === "local" ? conectarLocal(chave) : conectarP2p(chave);
}

/** O motivo de a conexão falhar, para a tela mostrar. */
export class ErroConexao extends Error {}

async function conectarP2p(chave: string): Promise<Conexao> {
  // a cifra do encontro usa a criptografia do navegador, que só existe em página segura (https)
  if (!window.isSecureContext || !crypto?.subtle) throw new ErroConexao("O jogo online precisa de uma conexão segura (https).");
  // carregada só quando alguém abre a sala: o jogo sozinho não baixa a biblioteca
  const { joinRoom } = await import("trystero");
  const room = joinRoom({ appId: APP_ID, password: chave, identity: "none", maxUsers: MAX_CONECTADOS, maxReceiveBytes: MAX_BYTES }, `sala-${chave}`);
  const { peerId } = await Promise.race([
    room.getSelf(),
    new Promise<never>((_, falhar) => setTimeout(() => falhar(new ErroConexao("A conexão demorou demais. Verifique a internet e tente de novo.")), 20000)),
  ]);
  const acao = room.makeAction<Mensagem>("m");
  const receber: ((msg: Mensagem, de: string) => void)[] = [];
  const entrar: ((id: string) => void)[] = [];
  const saiu: ((id: string) => void)[] = [];
  const ritmo = limiteDeRitmo();
  acao.onMessage((data, ctx) => {
    const de = ctx.peerId;
    if (!idValido(de) || !ritmo.aceita(de) || !mensagemValida(data)) return;
    for (const fn of receber) fn(data, de);
  });
  room.onPeerJoin(({ peerId: id }) => {
    if (idValido(id)) entrar.forEach((fn) => fn(id));
  });
  room.onPeerLeave(({ peerId: id }) => {
    ritmo.esquecer(id);
    if (idValido(id)) saiu.forEach((fn) => fn(id));
  });
  const erros: ((mensagem: string) => void)[] = [];
  room.onError((e) => {
    // cheia para mim (não entrei com ninguém); "cheia" depois de dentro é outro que ficou de fora
    if (e.code === "room-full" && !Object.keys(room.getPeers()).length) erros.forEach((fn) => fn(`A sala está cheia (até ${MAX_CONECTADOS} pessoas).`));
  });
  return {
    eu: peerId,
    enviar(msg, para) {
      void acao.send(msg, para ? { target: para } : undefined).catch(() => {
        /* o par saiu no meio do envio */
      });
    },
    aoReceber: (fn) => void receber.push(fn),
    aoEntrar: (fn) => void entrar.push(fn),
    aoSair: (fn) => void saiu.push(fn),
    aoErro: (fn) => void erros.push(fn),
    sair() {
      void room.leave();
    },
  };
}

/** Abas do mesmo navegador: cada aba anuncia que está viva; quem para de anunciar por 4 s saiu. */
function conectarLocal(chave: string): Promise<Conexao> {
  const canal = new BroadcastChannel(`grifo-sala-${chave}`);
  const eu = `local-${Math.random().toString(36).slice(2, 10)}`;
  const receber: ((msg: Mensagem, de: string) => void)[] = [];
  const entrar: ((id: string) => void)[] = [];
  const saiu: ((id: string) => void)[] = [];
  const vistos = new Map<string, number>();
  const ritmo = limiteDeRitmo();
  const anunciar = () => canal.postMessage({ de: eu, oi: true });
  canal.onmessage = (ev: MessageEvent<{ de: string; para?: string; msg?: unknown; oi?: boolean; tchau?: boolean }>) => {
    const { de, para, msg, oi, tchau } = ev.data ?? {};
    if (!idValido(de) || de === eu) return;
    if (tchau) {
      if (vistos.delete(de)) saiu.forEach((fn) => fn(de));
      return;
    }
    if (!vistos.has(de)) {
      vistos.set(de, Date.now());
      entrar.forEach((fn) => fn(de));
      anunciar();
    }
    vistos.set(de, Date.now());
    if (oi || (para && para !== eu) || !ritmo.aceita(de) || !mensagemValida(msg)) return;
    for (const fn of receber) fn(msg, de);
  };
  const vigia = setInterval(() => {
    anunciar();
    const agora = Date.now();
    for (const [id, t] of vistos)
      if (agora - t > 4000) {
        vistos.delete(id);
        saiu.forEach((fn) => fn(id));
      }
  }, 1000);
  anunciar();
  return Promise.resolve({
    eu,
    enviar(msg, para) {
      canal.postMessage({ de: eu, para, msg });
    },
    aoReceber: (fn) => void receber.push(fn),
    aoEntrar: (fn) => void entrar.push(fn),
    aoSair: (fn) => void saiu.push(fn),
    aoErro: () => {},
    sair() {
      clearInterval(vigia);
      canal.postMessage({ de: eu, tchau: true });
      canal.close();
    },
  });
}
