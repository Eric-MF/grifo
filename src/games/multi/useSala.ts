"use client";

// A sala do jogo online, do lado de cada jogador. O hospedeiro decide (quem entra, o modo, os times, o mapa, quem foi
// eliminado e quando a partida acaba) e repete a sala a todos; os outros só mostram o que ele manda. Se o hospedeiro
// sai, o próximo da lista assume. O voo de cada jogador chega só quando muda (batida de asas, física nova) e vai direto
// ao motor, que calcula a posição entre uma mensagem e outra; nada disso passa pelo estado do React. O placar é lido
// por quem precisa (o painel de quem assiste e o resultado), sem redesenhar o jogo.
//
// Sem servidor, cada um confere o que chega (a rede já barrou o que não tem a forma certa ou vem rápido demais): a sala
// só vale de quem é o hospedeiro (ou de quem o substitui pela ordem da lista), e cada mensagem só vale na fase em que
// faz sentido e de quem pode mandá-la. O resto é ignorado em silêncio.

import { useCallback, useEffect, useRef, useState } from "react";
import { perguntaPorId } from "@/quiz/banco";
import { nomeDeQuestao } from "@/quiz/nomes";
import { ataqueDe, MOEDAS_PENHORA, poderOfensivoPorId } from "../flap-suitcase/ataques";
import { CORES_JOGADORES } from "../flap-suitcase/multi";
import type { AtaqueRecebido, EstadoMulti, Fantasma } from "../types";
import { gerarChave } from "./chave";
import {
  compactar,
  expandir,
  lerSala,
  limitarVoo,
  limparNome,
  limparTexto,
  MAX_JOGADORES,
  VIDAS_SALA_MAX,
  type EstadoSala,
  type JogadorSala,
  type Mensagem,
} from "./protocolo";
import { lembrarSala } from "./recentes";
import { conectar, ErroConexao, type Conexao, type Transporte } from "./rede";
import { apurarVotos, colocacoes, montarTimes, MODOS, oponentesVivos, sortearMapas, terminou, type Modo } from "./sala";

/** O que a sala pede ao jogo (o GameHost liga isto ao motor). */
export interface EventosSala {
  /** um ataque para mim: aplica no motor e devolve as moedas tomadas (Bloqueio de bens) */
  aoAtaque?(a: AtaqueRecebido): number;
  /** as moedas que voltaram do Bloqueio de bens */
  aoPenhora?(moedas: number): void;
  /** os outros jogadores, a cada posição nova */
  aoFantasmas?(f: Fantasma[]): void;
  /** uma partida nova começou (a contagem) */
  aoComecar?(sala: EstadoSala): void;
  /** o hospedeiro me eliminou (fiquei sem sinal) */
  aoEliminado?(): void;
  /** a partida acabou */
  aoResultado?(sala: EstadoSala): void;
}

export type StatusSala = "fora" | "conectando" | "conectado";

/** Sem sinal (nenhuma posição) por este tempo no meio da partida, o jogador é eliminado. */
const SEM_SINAL_MS = 25000;
/** Depois do resultado, quanto esperar para somar os pontos ao ranking (o último voo de quem venceu, com os pontos finais). */
const SOMA_PLACAR_MS = 1500;
/** Entre dois ataques do mesmo jogador, no mínimo (ninguém acerta duas perguntas tão rápido). */
const INTERVALO_ATAQUE_MS = 5000;
/** A contagem antes da largada. */
export const CONTAGEM_MS = 3500;

/** Os personagens e mapas que existem no jogo: o que vem de fora fora destas listas é trocado ou ignorado. */
export interface CatalogoSala {
  personagens: readonly string[];
  estilos: readonly string[];
}

/** Está na partida (tem time)? Object.hasOwn, e não `in`: um id como "constructor" não vale por herança. */
const naPartida = (s: EstadoSala, id: string) => Object.hasOwn(s.times, id);

export function useSala(transporte: Transporte, catalogo: CatalogoSala = { personagens: [], estilos: [] }) {
  const [status, setStatus] = useState<StatusSala>("fora");
  const [erro, setErro] = useState<string | null>(null);
  // a chave procurada sem resposta (ninguém na sala): a tela oferece abrir a sala com ela
  const [naoAchou, setNaoAchou] = useState<string | null>(null);
  const [sala, setSalaEstado] = useState<EstadoSala | null>(null);
  const [eu, setEu] = useState("");
  // as perguntas abertas agora (jogador → pergunta), para os eliminados palpitarem
  const [perguntas, setPerguntas] = useState<Record<string, { id: string; nomes?: string[]; titulo: string; opcoes?: string[] }>>({});
  // os palpites que chegaram para a minha pergunta aberta
  const [palpites, setPalpites] = useState<{ de: string; nome: string; texto: string; aliado: boolean }[]>([]);
  // os ataques da partida, para todos verem quem atacou quem
  const [feed, setFeed] = useState<{ chave: number; texto: string; cor: string }[]>([]);

  const conexao = useRef<Conexao | null>(null);
  const salaRef = useRef<EstadoSala | null>(null);
  const euRef = useRef("");
  const perfil = useRef({ nome: "", personagem: "maleta" });
  const posicoes = useRef(new Map<string, { s: EstadoMulti; t: number }>());
  const sinal = useRef(new Map<string, number>());
  const inicioPartida = useRef(0);
  const eventos = useRef<EventosSala>({});
  const timers = useRef<number[]>([]);
  // o último ataque recebido de cada jogador, e de quem espero as moedas do Bloqueio de bens
  const ultimoAtaque = useRef(new Map<string, number>());
  // a pergunta aberta foi mandada aos eliminados? (sem ninguém eliminado, ninguém palpita: ela não vai)
  const perguntaMandada = useRef(false);
  // quantas mensagens e bytes saíram (só para medir: aparece em window.__sala no ?debug=1)
  const trafego = useRef({ mensagens: 0, bytes: 0, desde: 0 });
  const esperandoPenhora = useRef(new Set<string>());
  // quem está conectado agora (para saber quem substitui o hospedeiro que saiu)
  const presentes = useRef(new Set<string>());
  // a sala que chegou de quem ainda não podia mandá-la (o substituto antes de eu ver o hospedeiro sair)
  const salaPendente = useRef<{ de: string; sala: unknown } | null>(null);
  // as listas do jogo e a chave da sala, para conferir a sala que chega
  const catalogoRef = useRef(catalogo);
  useEffect(() => {
    catalogoRef.current = catalogo;
  });
  const chaveRef = useRef("");
  // quando o hospedeiro mandou a sala, sem ela mudar, a quem está fora da lista (no máximo uma vez a cada 2 s)
  const respondido = useRef(new Map<string, number>());
  // a última troca de nome ou personagem e o último voto de cada um: cada troca faz a sala ir a todos, então tem ritmo
  const ultimaTroca = useRef(new Map<string, number>());

  /** Manda uma mensagem (e conta o tráfego). */
  const mandar = useCallback((msg: Mensagem, para?: string) => {
    const c = conexao.current;
    if (!c) return;
    trafego.current.mensagens++;
    trafego.current.bytes += JSON.stringify(msg).length;
    c.enviar(msg, para);
  }, []);
  const nomeDe = useCallback((id: string) => salaRef.current?.jogadores.find((j) => j.id === id)?.nome ?? "Alguém", []);

  const montarFantasmas = useCallback((): Fantasma[] => {
    const s = salaRef.current;
    if (!s) return [];
    const meuTime = s.times[euRef.current];
    return s.jogadores.flatMap((j) => {
      const pos = posicoes.current.get(j.id);
      if (j.id === euRef.current || !pos) return [];
      return [
        {
          id: j.id,
          nome: j.nome,
          personagem: j.personagem,
          cor: j.cor,
          aliado: meuTime !== undefined && s.times[j.id] === meuTime,
          voo: pos.s.voo,
          vivo: pos.s.vivo && !s.eliminados.includes(j.id),
          t: pos.t,
        },
      ];
    });
  }, []);

  /** A sala nova (do hospedeiro, ou a minha, se sou eu): avisa o jogo do que mudou. */
  const aplicarSala = useCallback(
    (nova: EstadoSala) => {
      const antes = salaRef.current;
      salaRef.current = nova;
      setSalaEstado(nova);
      const eu = euRef.current;
      if (nova.fase === "contagem" && (!antes || antes.rodada !== nova.rodada)) {
        posicoes.current.clear();
        sinal.current.clear();
        ultimoAtaque.current.clear();
        esperandoPenhora.current.clear();
        inicioPartida.current = Date.now();
        trafego.current = { mensagens: 0, bytes: 0, desde: Date.now() };
        setPerguntas({});
        setPalpites([]);
        setFeed([]);
        if (nova.jogadores.some((j) => j.id === eu)) eventos.current.aoComecar?.(nova);
      }
      if (nova.eliminados.includes(eu) && !antes?.eliminados.includes(eu) && nova.fase !== "resultado") eventos.current.aoEliminado?.();
      if (nova.fase === "resultado" && antes?.fase !== "resultado") eventos.current.aoResultado?.(nova);
      // fora da lista com a sala aberta (entrei durante uma partida): me apresento de novo
      if (nova.fase === "lobby" && eu && !nova.jogadores.some((j) => j.id === eu) && nova.host !== eu)
        mandar({ t: "ola", nome: perfil.current.nome, personagem: perfil.current.personagem }, nova.host);
      eventos.current.aoFantasmas?.(montarFantasmas());
    },
    [montarFantasmas, mandar],
  );

  /** Só o hospedeiro: muda a sala e a manda a todos. */
  const publicar = useCallback(
    (mudar: (s: EstadoSala) => EstadoSala, forcar = false) => {
      const s = salaRef.current;
      if (!s || s.host !== euRef.current) return;
      const nova = mudar(s);
      // nada mudou: não manda de novo (quem repete a mesma mensagem não faz a sala inteira ir a todos)
      if (nova === s && !forcar) return;
      aplicarSala(nova);
      mandar({ t: "sala", sala: nova });
    },
    [aplicarSala, mandar],
  );

  /** Só o hospedeiro: soma ao ranking da sala os pontos da partida `rodada` (uma vez por partida). */
  const somarPlacar = useCallback(
    (rodada: number) =>
      publicar((s) => {
        if (s.rodada !== rodada || s.placarRodada >= rodada) return s;
        // o ranking só de quem ainda está na sala (quem saiu e voltou entra com outro id)
        const naSala = new Set(s.jogadores.map((j) => j.id));
        const placar = Object.fromEntries(Object.entries(s.placar).filter(([id]) => naSala.has(id)));
        for (const id of Object.keys(s.times)) if (naSala.has(id)) placar[id] = (placar[id] ?? 0) + (posicoes.current.get(id)?.s.pontos ?? 0);
        return { ...s, placar, placarRodada: rodada };
      }),
    [publicar],
  );

  /** Só o hospedeiro: tira um jogador da partida (morreu, saiu ou ficou sem sinal); o último time de pé vence. */
  const eliminar = useCallback(
    (id: string) => {
      publicar((s) => {
        if ((s.fase !== "partida" && s.fase !== "contagem") || s.eliminados.includes(id) || !naPartida(s, id)) return s;
        const eliminados = [...s.eliminados, id];
        if (!terminou(s.times, eliminados)) return { ...s, eliminados };
        return { ...s, eliminados, fase: "resultado", colocacoes: colocacoes(s.times, eliminados) };
      });
      // acabou: os pontos entram no ranking da sala logo depois (quando chegam os pontos finais de quem venceu)
      const s = salaRef.current;
      if (s?.fase === "resultado" && s.placarRodada < s.rodada) {
        const rodada = s.rodada;
        timers.current.push(window.setTimeout(() => somarPlacar(rodada), SOMA_PLACAR_MS));
      }
    },
    [publicar, somarPlacar],
  );

  /**
   * Quem pode mandar a sala agora: o hospedeiro, se ainda está conectado; se ele saiu, o primeiro da lista que ficou
   * (eu, ou alguém conectado). Ninguém mais: quem manda uma sala dizendo que é o hospedeiro não vira hospedeiro.
   */
  const hostEsperado = useCallback((s: EstadoSala): string | undefined => {
    const eu = euRef.current;
    if (s.host === eu || presentes.current.has(s.host)) return s.host;
    return s.jogadores.find((j) => j.id !== s.host && (j.id === eu || presentes.current.has(j.id)))?.id;
  }, []);

  /** A sala que chegou: vale se vem de quem pode mandá-la e tem a forma esperada (ver lerSala). */
  const receberSala = useCallback(
    (bruta: unknown, de: string) => {
      const atual = salaRef.current;
      if (atual) {
        const esperado = hostEsperado(atual);
        if (esperado === euRef.current) {
          // sou o hospedeiro: a sala é a minha. Só cedo se dois abriram a mesma chave ao mesmo tempo e eu ainda estou
          // sozinho esperando: fica a sala com mais gente (no empate, a do menor id), e eu entro nela
          if (atual.fase !== "lobby" || atual.jogadores.length > 1) return;
          const outra = lerSala(bruta, { chave: chaveRef.current, ...catalogoRef.current });
          if (!outra || outra.host !== de || !(outra.jogadores.length > 1 || de < euRef.current)) return;
          salaRef.current = null;
        } else if (de !== esperado) {
          // talvez o substituto do hospedeiro que saiu (e eu ainda não vi a saída): guarda para quando vir
          if (atual.host !== de) salaPendente.current = { de, sala: bruta };
          return;
        }
      }
      const nova = lerSala(bruta, { chave: chaveRef.current, ...catalogoRef.current });
      if (!nova || nova.host !== de) return;
      salaPendente.current = null;
      // achei a sala: ela entra nas recentes, com o nome de quem a criou
      if (!salaRef.current) lembrarSala({ chave: nova.chave, host: nova.jogadores.find((j) => j.id === nova.host)?.nome ?? "", sua: false });
      setStatus("conectado");
      setErro(null);
      setNaoAchou(null);
      aplicarSala(nova);
    },
    [aplicarSala, hostEsperado],
  );

  /** Alguém saiu da sala. Se era o hospedeiro, o primeiro da lista que ficou assume. */
  const aoSair = useCallback(
    (id: string) => {
      presentes.current.delete(id);
      posicoes.current.delete(id);
      const s = salaRef.current;
      if (!s) return;
      if (id === s.host) {
        if (hostEsperado(s) !== euRef.current) {
          // o novo hospedeiro manda a sala; se ela já chegou (antes de eu ver o antigo sair), vale agora
          const p = salaPendente.current;
          salaPendente.current = null;
          if (p) receberSala(p.sala, p.de);
          return;
        }
        salaRef.current = { ...s, host: euRef.current };
      }
      if (salaRef.current?.host !== euRef.current) return;
      const fase = salaRef.current.fase;
      if (fase === "partida" || fase === "contagem") {
        publicar((x) => x, true);
        eliminar(id);
      } else
        publicar((x) => {
          const votos = { ...x.votos };
          delete votos[id];
          const placar = { ...x.placar };
          delete placar[id];
          return { ...x, jogadores: x.jogadores.filter((j) => j.id !== id), votos, placar, unico: x.unico === id ? undefined : x.unico };
        }, true);
    },
    [publicar, eliminar, hostEsperado, receberSala],
  );

  const receber = useCallback(
    (msg: Mensagem, de: string) => {
      // quem manda mensagem está conectado (mesmo que o aviso de entrada ainda não tenha chegado)
      presentes.current.add(de);
      const s = salaRef.current;
      const eu = euRef.current;
      const souHost = !!s && s.host === eu;
      // está na partida, voando (tem time, não foi eliminado)
      const voando = (id: string) => !!s && (s.fase === "partida" || s.fase === "contagem") && naPartida(s, id) && !s.eliminados.includes(id);
      switch (msg.t) {
        case "ola": {
          if (!souHost) return;
          const nome = limparNome(msg.nome) || "Jogador";
          const { personagens } = catalogoRef.current;
          const personagem = !personagens.length || personagens.includes(msg.personagem) ? msg.personagem : "maleta";
          // trocar o nome ou o personagem: no máximo uma vez por segundo
          const ja = s?.jogadores.find((j) => j.id === de);
          if (ja && (ja.nome !== nome || ja.personagem !== personagem)) {
            const t = Date.now();
            if (t - (ultimaTroca.current.get(`ola:${de}`) ?? 0) < 1000) return;
            ultimaTroca.current.set(`ola:${de}`, t);
          }
          let entrou = false;
          publicar((x) => {
            const existe = x.jogadores.find((j) => j.id === de);
            // quem já está na sala trocou o nome ou o personagem (o personagem só fora da partida)
            if (existe) {
              const p = x.fase !== "contagem" && x.fase !== "partida" ? personagem : existe.personagem;
              if (existe.nome === nome && existe.personagem === p) return x;
              return { ...x, jogadores: x.jogadores.map((j) => (j.id === de ? { ...j, nome, personagem: p } : j)) };
            }
            // na partida, quem chega espera a próxima (recebe a sala e se apresenta quando ela voltar ao início)
            if (x.fase !== "lobby" && x.fase !== "votacao") return x;
            if (x.jogadores.length >= MAX_JOGADORES) return x;
            const usadas = new Set(x.jogadores.map((j) => j.cor));
            const cor = CORES_JOGADORES.find((c) => !usadas.has(c)) ?? CORES_JOGADORES[x.jogadores.length % CORES_JOGADORES.length]!;
            const novo: JogadorSala = { id: de, nome, personagem, cor };
            entrou = true;
            return { ...x, jogadores: [...x.jogadores, novo] };
          });
          // quem ficou de fora (chegou na partida, ou a sala está cheia) recebe a sala assim mesmo, no máximo a cada 2 s
          // (quem entrou já recebeu com todos; quem repete o "olá" não faz a sala ir de novo a cada vez)
          const agora = Date.now();
          const atual = salaRef.current;
          if (!entrou && atual && !atual.jogadores.some((j) => j.id === de) && agora - (respondido.current.get(de) ?? 0) > 2000) {
            respondido.current.set(de, agora);
            mandar({ t: "sala", sala: atual }, de);
          }
          return;
        }
        case "sala":
          receberSala(msg.sala, de);
          return;
        case "voto": {
          if (!souHost || s?.votos[de] === msg.mapa) return;
          // mudar o voto: no máximo duas vezes por segundo
          const t = Date.now();
          if (t - (ultimaTroca.current.get(`voto:${de}`) ?? 0) < 500) return;
          ultimaTroca.current.set(`voto:${de}`, t);
          publicar((x) => (x.fase === "votacao" && x.mapas.includes(msg.mapa) && x.jogadores.some((j) => j.id === de) && x.votos[de] !== msg.mapa ? { ...x, votos: { ...x.votos, [de]: msg.mapa } } : x));
          return;
        }
        case "v": {
          // só de quem está na partida (ou acabou de sair dela: o último voo traz os pontos finais), dentro do possível
          if (!s || (s.fase !== "partida" && s.fase !== "contagem" && s.fase !== "resultado") || !naPartida(s, de)) return;
          const est = limitarVoo(expandir(msg), (Date.now() - inicioPartida.current) / 1000);
          posicoes.current.set(de, { s: est, t: performance.now() });
          sinal.current.set(de, Date.now());
          eventos.current.aoFantasmas?.(montarFantasmas());
          return;
        }
        case "ataque": {
          // sem servidor, cada um confere o ataque que chega: de quem está na partida e vivo, de um poder que existe (e,
          // na sala só de ataque, dos só de ataque), sem atacar duas vezes em menos de 5 s (para atacar é preciso
          // acertar uma pergunta antes). O nome e o efeito saem da minha lista, pelo id do poder. Ele vale para todos os
          // adversários de quem o lançou, conforme o modo: no cada um por si, todos os outros; nos times, os dos outros
          // times; no Todos contra um, quem está sozinho atinge todos, e os outros atingem só ele
          if (!s || s.fase !== "partida" || !voando(de)) return;
          const ataque = ataqueDe(msg.poder);
          if (!ataque || (s.soAtaque && !poderOfensivoPorId(msg.poder))) return;
          const agora = Date.now();
          if (agora - (ultimoAtaque.current.get(de) ?? 0) < INTERVALO_ATAQUE_MS) return;
          ultimoAtaque.current.set(de, agora);
          const contraMim = voando(eu) && s.times[eu] !== s.times[de];
          const cor = s.jogadores.find((j) => j.id === de)?.cor ?? "#ffffff";
          const texto = `${nomeDe(de)} lançou ${ataque.nome}${contraMim ? " em você" : naPartida(s, eu) && s.times[eu] === s.times[de] ? " (seu time)" : ""}`;
          setFeed((f) => [...f.slice(-3), { chave: Date.now() + Math.random(), texto, cor }]);
          if (!contraMim) return;
          const tomadas = eventos.current.aoAtaque?.({ efeito: ataque.efeito, nome: ataque.nome, de: nomeDe(de), deId: de, cor }) ?? 0;
          if (tomadas > 0) mandar({ t: "penhora", moedas: Math.min(tomadas, MOEDAS_PENHORA) }, de);
          return;
        }
        case "penhora":
          // só de quem eu ataquei com o Bloqueio de bens (cada adversário devolve uma vez)
          if (!esperandoPenhora.current.delete(de)) return;
          eventos.current.aoPenhora?.(Math.min(msg.moedas, MOEDAS_PENHORA));
          return;
        case "morri":
          if (souHost && s && msg.rodada === s.rodada) eliminar(de);
          return;
        case "pergunta": {
          // a pergunta de quem ainda voa, só para quem assiste (eliminado ou fora da partida)
          // a questão tem de existir aqui (o texto que aparece é o meu, pelo id) e os nomes, ser dos que as questões usam
          if (!s || s.fase !== "partida" || !voando(de) || voando(eu)) return;
          if ((msg.nomes && !msg.nomes.every(nomeDeQuestao)) || !perguntaPorId(msg.id)) return;
          const pergunta = {
            id: msg.id,
            nomes: msg.nomes,
            titulo: limparTexto(msg.titulo, 120),
            opcoes: msg.opcoes?.map((o) => limparTexto(o, 400)),
          };
          setPerguntas((p) => ({ ...p, [de]: pergunta }));
          return;
        }
        case "pergunta-fim":
          setPerguntas((p) => {
            if (!Object.hasOwn(p, de)) return p;
            const n = { ...p };
            delete n[de];
            return n;
          });
          return;
        case "palpite": {
          // só para a minha pergunta aberta, e só de quem assiste (quem ainda voa não palpita)
          if (!s || s.fase !== "partida" || !perguntaMandada.current || voando(de) || !s.jogadores.some((j) => j.id === de)) return;
          const texto = limparTexto(msg.texto, 120);
          if (!texto) return;
          const aliado = naPartida(s, de) && naPartida(s, eu) && s.times[de] === s.times[eu];
          setPalpites((p) => [...p.filter((x) => x.de !== de), { de, nome: nomeDe(de), texto, aliado }]);
          return;
        }
      }
    },
    [publicar, eliminar, montarFantasmas, nomeDe, mandar, receberSala],
  );

  const limpar = () => {
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
  };

  const abrir = useCallback(
    async (chave: string, nome: string, personagem: string, criar: boolean) => {
      conexao.current?.sair();
      limpar();
      perfil.current = { nome: limparNome(nome) || "Jogador", personagem };
      setStatus("conectando");
      setErro(null);
      setNaoAchou(null);
      setSalaEstado(null);
      salaRef.current = null;
      salaPendente.current = null;
      presentes.current.clear();
      chaveRef.current = chave;
      try {
        const c = await conectar(chave, transporte);
        conexao.current = c;
        euRef.current = c.eu;
        setEu(c.eu);
        c.aoReceber(receber);
        c.aoSair(aoSair);
        c.aoErro((m) => {
          if (!salaRef.current) setErro(m);
        });
        c.aoEntrar((id) => {
          presentes.current.add(id);
          const s = salaRef.current;
          // o hospedeiro manda a sala a quem chega; quem procura a sala se apresenta a cada um que encontra
          if (s && s.host === euRef.current) c.enviar({ t: "sala", sala: s }, id);
          else if (!s || !s.jogadores.some((j) => j.id === euRef.current))
            c.enviar({ t: "ola", nome: perfil.current.nome, personagem: perfil.current.personagem }, id);
        });
        if (criar) {
          const nova: EstadoSala = {
            chave,
            host: c.eu,
            fase: "lobby",
            jogadores: [{ id: c.eu, nome: perfil.current.nome, personagem, cor: CORES_JOGADORES[0]! }],
            modo: "todos",
            nivel: 2,
            times: {},
            mapas: [],
            votos: {},
            rodada: 0,
            eliminados: [],
            placar: {},
            placarRodada: 0,
          };
          aplicarSala(nova);
          setStatus("conectado");
          lembrarSala({ chave, host: "", sua: true });
        } else {
          c.enviar({ t: "ola", nome: perfil.current.nome, personagem });
          // ninguém respondeu: avisa (e continua procurando; se a sala aparecer, o aviso some)
          timers.current.push(
            window.setTimeout(() => {
              if (salaRef.current) return;
              setErro("Ninguém respondeu nesta sala. Confira a chave, ou abra a sala você mesmo: quem tiver a chave entra.");
              setNaoAchou(chave);
            }, 10000),
          );
        }
      } catch (e) {
        setStatus("fora");
        setErro(e instanceof ErroConexao ? e.message : "Não foi possível conectar. Verifique a internet e tente de novo.");
      }
    },
    [transporte, receber, aoSair, aplicarSala],
  );

  /** Cria a sala: com uma chave nova, ou com uma já usada (a sala recente vazia, que você reabre). */
  const criar = useCallback((nome: string, personagem: string, chave?: string) => abrir(chave ?? gerarChave(), nome, personagem, true), [abrir]);
  const entrar = useCallback((chave: string, nome: string, personagem: string) => abrir(chave, nome, personagem, false), [abrir]);
  const sair = useCallback(() => {
    conexao.current?.sair();
    conexao.current = null;
    limpar();
    salaRef.current = null;
    setSalaEstado(null);
    setStatus("fora");
    setErro(null);
    setNaoAchou(null);
  }, []);

  // ---------------- o hospedeiro ----------------
  const definir = useCallback(
    (patch: { modo?: Modo; unico?: string; nivel?: 1 | 2 | 3; soAtaque?: boolean; vidas?: number }) =>
      publicar((s) => {
        if (s.fase !== "lobby") return s;
        const n = { ...s, ...patch };
        if (patch.vidas === undefined) return n;
        // as vidas extras do começo: de 0 a 10 (0 não vai na sala)
        const vidas = Math.max(0, Math.min(VIDAS_SALA_MAX, Math.round(patch.vidas) || 0));
        if (vidas) n.vidas = vidas;
        else delete n.vidas;
        return n;
      }),
    [publicar],
  );
  const abrirVotacao = useCallback(
    (estilos: string[]) =>
      publicar((s) => {
        if (s.fase !== "lobby" && s.fase !== "resultado") return s;
        // quem saiu no meio da partida ficou nela como eliminado (para as colocações); acabada a partida, sai da sala
        const fora = new Set(s.jogadores.filter((j) => j.id !== euRef.current && !presentes.current.has(j.id)).map((j) => j.id));
        const ficam = <T,>(r: Record<string, T>) => Object.fromEntries(Object.entries(r).filter(([id]) => !fora.has(id)));
        return {
          ...s,
          fase: "votacao",
          mapas: sortearMapas(estilos, 4),
          votos: {},
          jogadores: s.jogadores.filter((j) => !fora.has(j.id)),
          placar: ficam(s.placar),
          unico: s.unico && fora.has(s.unico) ? undefined : s.unico,
        };
      }),
    [publicar],
  );
  const comecar = useCallback(() => {
    const s = salaRef.current;
    if (!s || s.host !== euRef.current || s.fase !== "votacao") return;
    const minimo = MODOS.find((m) => m.id === s.modo)?.minimo ?? 2;
    if (s.jogadores.length < minimo) return;
    const rodada = s.rodada + 1;
    publicar((x) => ({
      ...x,
      fase: "contagem",
      mapa: apurarVotos(x.mapas, x.votos),
      times: montarTimes(
        x.jogadores.map((j) => j.id),
        x.modo,
        Math.random,
        x.unico,
      ),
      semente: Math.floor(Math.random() * 2 ** 31),
      rodada,
      eliminados: [],
      colocacoes: undefined,
    }));
    timers.current.push(window.setTimeout(() => publicar((x) => (x.fase === "contagem" && x.rodada === rodada ? { ...x, fase: "partida" } : x)), CONTAGEM_MS));
  }, [publicar]);
  const voltarAoLobby = useCallback(() => publicar((s) => ({ ...s, fase: "lobby", mapas: [], votos: {}, eliminados: [], colocacoes: undefined, times: {} })), [publicar]);

  // ---------------- todos ----------------
  const votar = useCallback(
    (mapa: string) => {
      const s = salaRef.current;
      if (!s) return;
      if (s.host === euRef.current) publicar((x) => (x.fase === "votacao" && x.mapas.includes(mapa) ? { ...x, votos: { ...x.votos, [euRef.current]: mapa } } : x));
      else mandar({ t: "voto", mapa }, s.host);
    },
    [publicar, mandar],
  );
  const enviarPos = useCallback(
    (s: EstadoMulti) => {
      // a minha posição entra no placar também (os meus pontos no resultado)
      posicoes.current.set(euRef.current, { s, t: performance.now() });
      mandar(compactar(s));
    },
    [mandar],
  );
  /** Os pontos de cada um agora (o painel de quem assiste e o resultado leem quando precisam). */
  const lerPlacar = useCallback((): Record<string, { pontos: number }> => Object.fromEntries([...posicoes.current].map(([k, v]) => [k, { pontos: v.s.pontos }])), []);
  /** O tráfego que saiu desde o começo da partida: mensagens, bytes e por segundo. */
  const lerTrafego = useCallback(() => {
    const { mensagens, bytes, desde } = trafego.current;
    const s = Math.max(1, (Date.now() - desde) / 1000);
    return { mensagens, bytes, porSegundo: +(mensagens / s).toFixed(2), bytesPorSegundo: Math.round(bytes / s) };
  }, []);
  /** Lança o poder (pelo id) em todos os adversários vivos (conforme o modo). */
  const atacar = useCallback((poder: string) => {
    const s = salaRef.current;
    const ataque = ataqueDe(poder);
    if (!s || !ataque) return;
    const nome = ataque.nome;
    const alvos = oponentesVivos(euRef.current, s.times, s.eliminados);
    if (ataque.efeito === "penhorar") for (const id of alvos) esperandoPenhora.current.add(id);
    mandar({ t: "ataque", poder });
    const cor = s.jogadores.find((j) => j.id === euRef.current)?.cor ?? "#ffffff";
    const quem = alvos.length === 1 ? nomeDe(alvos[0]!) : `${alvos.length} adversários`;
    setFeed((f) => [...f.slice(-3), { chave: Date.now() + Math.random(), texto: `Você lançou ${nome} em ${quem}`, cor }]);
  }, [nomeDe, mandar]);
  const avisarMorte = useCallback(() => {
    const s = salaRef.current;
    if (!s) return;
    if (s.host === euRef.current) eliminar(euRef.current);
    else mandar({ t: "morri", rodada: s.rodada });
  }, [eliminar, mandar]);
  const abrirPergunta = useCallback(
    (id: string, nomes: string[] | undefined, titulo: string, opcoes: string[] | null) => {
      setPalpites([]);
      // só vale a pena se há eliminados para palpitar
      perguntaMandada.current = !!salaRef.current?.eliminados.length;
      if (perguntaMandada.current) mandar({ t: "pergunta", id, nomes, titulo, opcoes: opcoes ?? undefined });
    },
    [mandar],
  );
  const fecharPergunta = useCallback(() => {
    setPalpites([]);
    if (perguntaMandada.current) mandar({ t: "pergunta-fim" });
    perguntaMandada.current = false;
  }, [mandar]);
  const palpitar = useCallback((para: string, texto: string) => mandar({ t: "palpite", texto: limparTexto(texto, 120) }, para), [mandar]);
  /** Troca o personagem na sala (fora da partida): o hospedeiro muda a lista; os outros avisam a ele. */
  const trocarPersonagem = useCallback(
    (personagem: string) => {
      perfil.current = { ...perfil.current, personagem };
      const s = salaRef.current;
      if (!s || s.fase === "contagem" || s.fase === "partida") return;
      if (s.host === euRef.current) publicar((x) => ({ ...x, jogadores: x.jogadores.map((j) => (j.id === euRef.current ? { ...j, personagem } : j)) }));
      else mandar({ t: "ola", nome: perfil.current.nome, personagem }, s.host);
    },
    [publicar, mandar],
  );
  /** Liga o jogo à sala: o que fazer com os ataques, as posições, o começo e o fim da partida. */
  const ligar = useCallback((e: EventosSala) => {
    eventos.current = e;
  }, []);

  // o hospedeiro elimina quem ficou sem sinal (o sinal de vida vem a cada 2 s)
  useEffect(() => {
    if (status !== "conectado") return;
    const id = window.setInterval(() => {
      const s = salaRef.current;
      if (!s || s.host !== euRef.current || s.fase !== "partida") return;
      const agora = Date.now();
      for (const j of s.jogadores) {
        if (j.id === euRef.current || s.eliminados.includes(j.id) || !(j.id in s.times)) continue;
        const ultimo = sinal.current.get(j.id) ?? inicioPartida.current;
        if (agora - ultimo > SEM_SINAL_MS) eliminar(j.id);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [status, eliminar]);

  useEffect(
    () => () => {
      conexao.current?.sair();
      limpar();
    },
    [],
  );

  return {
    status,
    erro,
    naoAchou,
    sala,
    eu,
    souHost: !!sala && sala.host === eu,
    lerPlacar,
    lerTrafego,
    perguntas,
    palpites,
    feed,
    ligar,
    trocarPersonagem,
    criar,
    entrar,
    sair,
    definir,
    abrirVotacao,
    comecar,
    voltarAoLobby,
    votar,
    enviarPos,
    atacar,
    avisarMorte,
    abrirPergunta,
    fecharPergunta,
    palpitar,
  };
}

export type ApiSala = ReturnType<typeof useSala>;
