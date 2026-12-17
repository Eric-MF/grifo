// A conexão da sala. Em produção: WebRTC entre os navegadores, com o encontro feito pelos relays públicos da rede
// Nostr (biblioteca Trystero). A chave da sala é também a senha que cifra esse encontro: quem não tem a chave não
// entra, e os relays não leem o que passa. Depois do encontro, as mensagens vão direto de um navegador ao outro.
// Em desenvolvimento, `?rede=local` liga as abas do mesmo navegador sem internet (BroadcastChannel), para testar.

import { mensagemValida, type Mensagem } from "./protocolo";

export interface Conexao {
  /** o meu id na sala */
  eu: string;
  /** manda a mensagem a todos, ou só a `para` */
  enviar(msg: Mensagem, para?: string): void;
  aoReceber(fn: (msg: Mensagem, de: string) => void): void;
  aoEntrar(fn: (id: string) => void): void;
  aoSair(fn: (id: string) => void): void;
  sair(): void;
}

const APP_ID = "grifo.net.br/jogos";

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
  const room = joinRoom({ appId: APP_ID, password: chave, identity: "none" }, `sala-${chave}`);
  const { peerId } = await Promise.race([
    room.getSelf(),
    new Promise<never>((_, falhar) => setTimeout(() => falhar(new ErroConexao("A conexão demorou demais. Verifique a internet e tente de novo.")), 20000)),
  ]);
  const acao = room.makeAction<Mensagem>("m");
  const receber: ((msg: Mensagem, de: string) => void)[] = [];
  const entrar: ((id: string) => void)[] = [];
  const saiu: ((id: string) => void)[] = [];
  acao.onMessage((data, ctx) => {
    if (!mensagemValida(data)) return;
    for (const fn of receber) fn(data, ctx.peerId);
  });
  room.onPeerJoin(({ peerId: id }) => entrar.forEach((fn) => fn(id)));
  room.onPeerLeave(({ peerId: id }) => saiu.forEach((fn) => fn(id)));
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
  const anunciar = () => canal.postMessage({ de: eu, oi: true });
  canal.onmessage = (ev: MessageEvent<{ de: string; para?: string; msg?: unknown; oi?: boolean; tchau?: boolean }>) => {
    const { de, para, msg, oi, tchau } = ev.data;
    if (!de || de === eu) return;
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
    if (oi || (para && para !== eu) || !mensagemValida(msg)) return;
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
    sair() {
      clearInterval(vigia);
      canal.postMessage({ de: eu, tchau: true });
      canal.close();
    },
  });
}
