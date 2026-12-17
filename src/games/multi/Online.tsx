"use client";

// A interface do jogo online: a sala (criar, entrar com a chave, modo, times e a votação do mapa), a contagem, o
// contador de adversários, a escolha do alvo do ataque, o painel de quem foi eliminado (assistir e palpitar) e o
// resultado com o bônus de moedas.

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { perguntaPorId } from "@/quiz/banco";
import { lerJSON, gravarJSON } from "@/lib/storage";
import { NOME_NIVEL } from "@/quiz/pontuacao";
import { ATAQUE_DO_PODER, PODERES_OFENSIVOS, type Ataque } from "../flap-suitcase/ataques";
import { PODERES } from "../flap-suitcase/powers";
import type { ItemJogo } from "../types";
import gameCss from "../games.module.css";
import { normalizarChave } from "./chave";
import type { EstadoSala, JogadorSala } from "./protocolo";
import { BONUS_COLOCACAO, MODOS, aliadosVivos, oponentesVivos, type Modo } from "./sala";
import type { ApiSala } from "./useSala";
import { CONTAGEM_MS } from "./useSala";
import styles from "./online.module.css";

const CHAVE_NOME = "grifo:jogo:nome-online";

/** Um jogador na lista: a cor dele, o nome, e se é o hospedeiro ou você. */
function Nome({ j, eu, host }: { j: JogadorSala; eu: string; host: string }) {
  return (
    <span className={styles.nome}>
      <span className={styles.cor} style={{ background: j.cor }} aria-hidden />
      <span className={styles.nomeTexto}>{j.nome}</span>
      {j.id === host && <span className={styles.selo} title="Criou a sala">anfitrião</span>}
      {j.id === eu && <span className={styles.selo}>você</span>}
    </span>
  );
}

/** Os pontos de cada um, lidos uma vez por segundo só enquanto o painel que os mostra está aberto. */
function usePlacar(api: ApiSala) {
  const { lerPlacar } = api;
  const [placar, setPlacar] = useState(lerPlacar);
  useEffect(() => {
    const id = window.setInterval(() => setPlacar(lerPlacar()), 1000);
    return () => window.clearInterval(id);
  }, [lerPlacar]);
  return placar;
}

const rotuloTime = (sala: EstadoSala, time: number) => (sala.modo === "um-contra-todos" ? (time === 0 ? "Sozinho" : "Todos") : `Time ${time + 1}`);

/**
 * Os poderes do jogo online, para ler no menu e na sala: os que só atacam (aparecem nos orbes da partida online) e a
 * versão de ataque de cada poder geral. Para pegar um ou atacar com ele, é preciso acertar a pergunta.
 */
export function PoderesOnline() {
  return (
    <div className={styles.poderesOnline}>
      <p className={styles.dica}>
        No jogo online, acertar a pergunta de um orbe deixa escolher: usar o poder em você ou lançá-lo, na sua cor, em
        todos os adversários (no Todos contra um, quem está sozinho atinge todos, e os outros atingem só ele).
      </p>
      <h4>Só de ataque ({PODERES_OFENSIVOS.length})</h4>
      <p className={styles.dica}>Aparecem só nas partidas online. Na sala, quem cria pode marcar “Só poderes de ataque”: aí os orbes trazem apenas estes.</p>
      <ul className={styles.listaPoderes}>
        {PODERES_OFENSIVOS.map((p) => (
          <li key={p.id}>
            <img src={p.icone} alt="" width={36} height={36} />
            <span>
              <strong>{p.nome}</strong>
              {p.descricao}
            </span>
          </li>
        ))}
      </ul>
      <h4>A versão de ataque dos poderes</h4>
      <ul className={styles.listaPoderes}>
        {PODERES.filter((p) => ATAQUE_DO_PODER[p.id]).map((p) => {
          const a = ATAQUE_DO_PODER[p.id]!;
          return (
            <li key={p.id}>
              <img src={p.icone} alt="" width={36} height={36} />
              <span>
                <strong>
                  {p.nome} → {a.nome}
                </strong>
                {a.descricao}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Os poderes do jogo online numa dobra (fechada até a pessoa abrir), para o menu e a sala. */
export function DobraPoderesOnline({ titulo = "Poderes do jogo online" }: { titulo?: string }) {
  return (
    <details className={styles.dobra}>
      <summary>{titulo}</summary>
      <PoderesOnline />
    </details>
  );
}

/** A sala do jogo online: entrar e, dentro, o modo, os jogadores (no ranking da sala) e a votação do mapa. */
export function SalaOnline({
  api,
  estilos,
  disponiveis,
  personagem,
  personagemNome,
  chaveInicial,
  link,
  seletorPersonagem,
  onTreinar,
  onVoltar,
}: {
  api: ApiSala;
  estilos: ItemJogo[];
  /** os estilos do hospedeiro (os liberados), dos quais saem os mapas da votação */
  disponiveis: string[];
  personagem: string;
  personagemNome: string;
  chaveInicial?: string;
  /** o endereço da página, para o convite com a chave */
  link: string;
  /** o seletor de personagens do jogo, para trocar na sala */
  seletorPersonagem?: ReactNode;
  /** abre o treino de perguntas enquanto a partida não começa */
  onTreinar?: () => void;
  onVoltar: () => void;
}) {
  const [nome, setNome] = useState("");
  const [chave, setChave] = useState(chaveInicial ?? "");
  const [copiado, setCopiado] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lê o nome guardado após montar (site estático)
    setNome(lerJSON<string>(CHAVE_NOME, ""));
  }, []);
  const guardarNome = () => gravarJSON(CHAVE_NOME, nome.trim().slice(0, 16));
  const chaveValida = normalizarChave(chave);
  const { sala, eu, souHost } = api;
  const nomeDoEstilo = (id: string) => estilos.find((e) => e.id === id)?.nome ?? id;
  const amostra = (id: string) => estilos.find((e) => e.id === id)?.amostra;

  if (!sala) {
    const procurando = api.status === "conectando";
    return (
      <div className={styles.caixa}>
        <h2 className={gameCss.menuTitulo}>Jogar online</h2>
        <p className={styles.explica}>
          Um jogador cria a sala e passa a chave; os outros entram com ela. Todos voam na mesma pista, se veem
          transparentes e podem atacar com os poderes. Até 8 pessoas.
        </p>
        <label className={styles.campo}>
          <span>Seu nome no jogo</span>
          <input value={nome} maxLength={16} onChange={(e) => setNome(e.target.value)} onBlur={guardarNome} placeholder="Como os outros vão ver você" autoComplete="nickname" />
        </label>
        <p className={styles.dica}>Personagem: {personagemNome} (dá para trocar dentro da sala).</p>
        <div className={styles.acoes}>
          <button
            type="button"
            className="btn btn-gold"
            disabled={!nome.trim() || procurando}
            onClick={() => {
              guardarNome();
              void api.criar(nome, personagem);
            }}
          >
            Criar sala
          </button>
        </div>
        <div className={styles.ou}>ou</div>
        <label className={styles.campo}>
          <span>Chave da sala</span>
          <input
            value={chave}
            onChange={(e) => setChave(e.target.value)}
            placeholder="Ex.: K7P-3QX"
            autoCapitalize="characters"
            spellCheck={false}
            aria-invalid={!!chave && !chaveValida}
          />
        </label>
        <div className={styles.acoes}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!nome.trim() || !chaveValida || procurando}
            onClick={() => {
              guardarNome();
              if (chaveValida) void api.entrar(chaveValida, nome, personagem);
            }}
          >
            {procurando ? "Procurando a sala…" : "Entrar"}
          </button>
          {procurando && (
            <button type="button" className="btn btn-ghost" onClick={api.sair}>
              Cancelar
            </button>
          )}
        </div>
        {api.erro && (
          <p className={styles.erro} role="alert">
            {api.erro}
          </p>
        )}
        <p className={styles.privacidade}>
          A conexão é direta entre os navegadores; o encontro passa por servidores públicos, que veem o seu IP.{" "}
          <a href="/privacidade/#online" target="_blank" rel="noopener">
            Privacidade
          </a>
        </p>
        <button type="button" className="btn btn-ghost" onClick={onVoltar}>
          Voltar ao menu
        </button>
      </div>
    );
  }

  const modo = MODOS.find((m) => m.id === sala.modo)!;
  const naSala = sala.jogadores.some((j) => j.id === eu);
  const convite = `${link}?sala=${sala.chave}`;
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(convite);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2000);
    } catch {
      /* sem permissão: a chave continua à vista */
    }
  };
  const votos = (mapa: string) => Object.values(sala.votos).filter((v) => v === mapa).length;
  // o ranking da sala: mais pontos somados primeiro; no empate, a ordem de chegada (e o mesmo lugar)
  const ordem = sala.jogadores.map((j, i) => ({ j, i, pontos: sala.placar[j.id] ?? 0 })).sort((a, b) => b.pontos - a.pontos || a.i - b.i);
  const ranking = ordem.map((x) => ({ ...x, lugar: ordem.findIndex((y) => y.pontos === x.pontos) + 1 }));
  const esperando = sala.fase === "lobby" || sala.fase === "votacao";
  const faltam = Math.max(0, modo.minimo - sala.jogadores.length);

  return (
    <div className={styles.caixa}>
      <div className={styles.topo}>
        <div>
          <p className={styles.rotulo}>Chave da sala</p>
          <p className={styles.chave}>{sala.chave}</p>
        </div>
        <button type="button" className={gameCss.botaoRotulo} onClick={copiar}>
          {copiado ? "Copiado!" : "Copiar convite"}
        </button>
      </div>

      {!naSala && <p className={styles.aviso}>Uma partida está em andamento. Você entra na próxima.</p>}

      <section className={styles.bloco} aria-labelledby="jogadores-online">
        <h3 id="jogadores-online">
          {sala.placarRodada > 0 ? "Ranking da sala" : "Jogadores"} ({sala.jogadores.length}/8)
        </h3>
        <ol className={styles.jogadores}>
          {ranking.map(({ j, lugar, pontos }) => (
            <li key={j.id} data-eu={j.id === eu || undefined}>
              {sala.placarRodada > 0 && <span className={styles.lugarSala}>{lugar}º</span>}
              <Nome j={j} eu={eu} host={sala.host} />
              {sala.placarRodada > 0 && <span className={styles.pontosSala}>{pontos.toLocaleString("pt-BR")} pts</span>}
              {sala.modo === "um-contra-todos" &&
                (souHost && sala.fase === "lobby" ? (
                  <label className={styles.unico}>
                    <input type="radio" name="unico" checked={sala.unico === j.id} onChange={() => api.definir({ unico: j.id })} /> sozinho
                  </label>
                ) : (
                  sala.unico === j.id && <span className={styles.selo}>sozinho</span>
                ))}
            </li>
          ))}
        </ol>
        {sala.placarRodada > 0 && (
          <p className={styles.dica}>
            Pontos somados nas {sala.placarRodada === 1 ? "partida" : `${sala.placarRodada} partidas`} desta sala.
          </p>
        )}
        {sala.modo === "um-contra-todos" && !sala.unico && <p className={styles.dica}>Sem ninguém marcado, quem joga sozinho é sorteado.</p>}
      </section>

      {sala.fase === "lobby" &&
        (souHost ? (
          <>
            <fieldset className={styles.bloco}>
              <legend>Modo</legend>
              <div className={styles.modos}>
                {MODOS.map((m) => (
                  <label key={m.id} className={styles.modo} data-marcado={sala.modo === m.id || undefined}>
                    <input type="radio" name="modo" checked={sala.modo === m.id} onChange={() => api.definir({ modo: m.id as Modo })} />
                    <span>
                      <strong>{m.nome}</strong>
                      <small>
                        {m.descricao} {sala.jogadores.length < m.minimo && `(a partir de ${m.minimo} jogadores)`}
                      </small>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className={styles.opcaoSala}>
              <input type="checkbox" checked={!!sala.soAtaque} onChange={(e) => api.definir({ soAtaque: e.target.checked })} />
              <span>
                <strong>Só poderes de ataque</strong>
                <small>Os orbes trazem apenas os poderes que vão contra os adversários ({PODERES_OFENSIVOS.length} poderes).</small>
              </span>
            </label>
            <label className={styles.campo}>
              <span>Dificuldade da pista</span>
              <select value={sala.nivel} onChange={(e) => api.definir({ nivel: Number(e.target.value) as 1 | 2 | 3 })}>
                {([1, 2, 3] as const).map((n) => (
                  <option key={n} value={n}>
                    {NOME_NIVEL[n]}
                  </option>
                ))}
              </select>
            </label>
            <div className={styles.acoes}>
              <button type="button" className="btn btn-gold" onClick={() => api.abrirVotacao(disponiveis)} disabled={disponiveis.length === 0}>
                Sortear 4 mapas para votar
              </button>
            </div>
          </>
        ) : (
          <p className={styles.dica}>
            {modo.nome}
            {sala.soAtaque ? " · só poderes de ataque" : ""} · pista {NOME_NIVEL[sala.nivel]}. Aguardando quem criou a sala sortear os mapas.
          </p>
        ))}

      {sala.fase === "votacao" && (
        <section className={styles.bloco} aria-labelledby="votacao-online">
          <h3 id="votacao-online">Vote no mapa</h3>
          <p className={styles.dica}>
            {modo.nome}
            {sala.soAtaque ? " · só poderes de ataque" : ""} · pista {NOME_NIVEL[sala.nivel]}. Empate: sorteio entre os mais votados.
          </p>
          <div className={styles.mapas}>
            {sala.mapas.map((m) => (
              <button key={m} type="button" className={styles.mapa} aria-pressed={sala.votos[eu] === m} onClick={() => api.votar(m)} disabled={!naSala}>
                <span className={gameCss.swatch} data-estilo={m} style={amostra(m) ? { background: amostra(m) } : undefined} aria-hidden />
                <span className={styles.mapaNome}>{nomeDoEstilo(m)}</span>
                <span className={styles.votos} aria-label={`${votos(m)} votos`}>
                  {sala.jogadores
                    .filter((j) => sala.votos[j.id] === m)
                    .map((j) => (
                      <span key={j.id} className={styles.cor} style={{ background: j.cor }} title={j.nome} />
                    ))}
                </span>
              </button>
            ))}
          </div>
          {souHost ? (
            <div className={styles.acoes}>
              <button type="button" className="btn btn-gold" onClick={api.comecar} disabled={faltam > 0}>
                ▶ Começar a partida
              </button>
              <button type="button" className="btn btn-ghost" onClick={api.voltarAoLobby}>
                Mudar o modo
              </button>
            </div>
          ) : (
            <p className={styles.dica}>A partida começa quando quem criou a sala mandar.</p>
          )}
          {faltam > 0 && <p className={styles.dica}>Faltam {faltam} jogador(es) para o modo {modo.nome}.</p>}
        </section>
      )}

      {(esperando || !naSala) && (
        <section className={styles.bloco} aria-label="Enquanto espera">
          <div className={styles.acoes}>
            {onTreinar && (
              <button type="button" className="btn btn-primary" onClick={onTreinar}>
                Treinar perguntas enquanto espera
              </button>
            )}
          </div>
          {seletorPersonagem && naSala && (
            <details className={styles.dobra}>
              <summary>Trocar personagem · {personagemNome}</summary>
              {seletorPersonagem}
            </details>
          )}
          <DobraPoderesOnline />
        </section>
      )}

      <div className={styles.acoes}>
        <button type="button" className="btn btn-ghost" onClick={api.sair}>
          Sair da sala
        </button>
      </div>
    </div>
  );
}

/** A contagem antes da largada (3, 2, 1, já!). */
export function ContagemOnline({ inicio }: { inicio: number }) {
  const [agora, setAgora] = useState(inicio);
  useEffect(() => {
    const id = window.setInterval(() => setAgora(Date.now()), 100);
    return () => window.clearInterval(id);
  }, []);
  const resto = Math.ceil((CONTAGEM_MS - (agora - inicio)) / 1000);
  if (resto < -1) return null;
  return (
    <div className={styles.contagem} aria-live="assertive">
      {resto > 0 ? resto : "Já!"}
    </div>
  );
}

/** No alto da partida: quantos adversários (e aliados) ainda voam, e o botão que mostra ou esconde os transparentes. */
export function ContadorOnline({ sala, eu, ver, onAlternar }: { sala: EstadoSala; eu: string; ver: boolean; onAlternar: () => void }) {
  const adversarios = oponentesVivos(eu, sala.times, sala.eliminados).length;
  const aliados = aliadosVivos(eu, sala.times, sala.eliminados).length;
  const emTimes = sala.modo !== "todos";
  return (
    <div className={styles.contador}>
      <span title="Adversários ainda voando">⚔ {adversarios}</span>
      {emTimes && <span title="Aliados ainda voando">🤝 {aliados}</span>}
      <button type="button" onClick={onAlternar} aria-pressed={ver} title={ver ? "Esconder os outros jogadores" : "Mostrar os outros jogadores"} aria-label="Outros jogadores transparentes">
        👻
      </button>
    </div>
  );
}

/** Os últimos ataques da partida (quem lançou o quê), cada um na cor de quem lançou. */
export function FeedOnline({ feed }: { feed: { chave: number; texto: string; cor: string }[] }) {
  if (!feed.length) return null;
  return (
    <ul className={styles.feed} aria-live="polite">
      {feed.map((f) => (
        <li key={f.chave} style={{ "--cor": f.cor } as CSSProperties}>
          <span className={styles.cor} style={{ background: f.cor }} aria-hidden /> {f.texto}
        </li>
      ))}
    </ul>
  );
}

/**
 * Acertou a pergunta de um poder com ataque: usar em si ou lançar em todos os adversários (conforme o modo: no cada um
 * por si, todos os outros; nos times, os dos outros times; no Todos contra um, o sozinho ou todos os outros).
 */
export function EscolhaAtaque({
  sala,
  eu,
  poderNome,
  ataque,
  soAtaque,
  onEscolher,
}: {
  sala: EstadoSala;
  eu: string;
  poderNome: string;
  ataque: Ataque;
  soAtaque: boolean;
  onEscolher: (atacar: boolean) => void;
}) {
  const alvos = oponentesVivos(eu, sala.times, sala.eliminados)
    .map((id) => sala.jogadores.find((j) => j.id === id)!)
    .filter(Boolean);
  const minhaCor = sala.jogadores.find((j) => j.id === eu)?.cor ?? "#ffffff";
  useEffect(() => {
    // ninguém para atacar: o poder fica com você (o só de ataque se perde)
    if (!alvos.length) onEscolher(false);
  }, [alvos.length, onEscolher]);
  return (
    <div className={gameCss.menu} role="dialog" aria-modal="true" aria-labelledby="escolha-ataque">
      <div className={`${gameCss.menuBox} ${styles.escolha}`}>
        <p className={styles.rotulo}>Acertou! {poderNome}</p>
        <h2 id="escolha-ataque" className={styles.escolhaTitulo}>
          {soAtaque ? `Lançar ${ataque.nome}?` : "Usar em você ou atacar?"}
        </h2>
        <p className={styles.dica}>
          Ataque: <strong>{ataque.nome}</strong>. {ataque.descricao}
        </p>
        <p className={styles.atingidos}>
          Atinge {alvos.length === 1 ? "o adversário" : `os ${alvos.length} adversários`}:{" "}
          {alvos.map((j, i) => (
            <span key={j.id} className={styles.nome}>
              <span className={styles.cor} style={{ background: j.cor }} aria-hidden />
              <span className={styles.nomeTexto}>
                {j.nome}
                {i < alvos.length - 1 ? "," : ""}
              </span>
            </span>
          ))}
        </p>
        <button type="button" className={styles.alvo} onClick={() => onEscolher(true)} style={{ "--cor": minhaCor } as CSSProperties} autoFocus={soAtaque}>
          <span className={styles.cor} style={{ background: minhaCor }} aria-hidden />
          <span>Lançar {ataque.nome}</span>
          <small>{alvos.length === 1 ? "1 alvo" : `${alvos.length} alvos`}</small>
        </button>
        {!soAtaque && (
          <button type="button" className="btn btn-gold" onClick={() => onEscolher(false)} autoFocus>
            Usar {poderNome} em mim
          </button>
        )}
      </div>
    </div>
  );
}

/** As sugestões que os eliminados mandam para a sua pergunta (de aliados e de adversários: confie com cuidado). */
export function PalpitesOnline({ palpites }: { palpites: { de: string; nome: string; texto: string; aliado: boolean }[] }) {
  if (!palpites.length) return null;
  return (
    <div className={styles.palpites} aria-live="polite">
      <p className={styles.rotulo}>Palpites da plateia</p>
      <ul>
        {palpites.map((p) => (
          <li key={p.de} data-aliado={p.aliado || undefined}>
            <strong>{p.nome}</strong> <small>{p.aliado ? "aliado" : "adversário"}</small>: {p.texto}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** O caso e o comando da pergunta aberta (pelo id; os nomes das pessoas vêm junto), sem a resposta. */
function textoDaPergunta(id: string, nomes?: string[]): { caso: string; comando: string } | null {
  const p = perguntaPorId(id, nomes);
  return p ? { caso: p.caso, comando: p.comando } : null;
}

/** Eliminado: quem ainda voa (para assistir), as perguntas abertas deles e o palpite. */
export function PainelEspectador({
  api,
  seguindo,
  onSeguir,
}: {
  api: ApiSala;
  seguindo: string | null;
  onSeguir: (id: string) => void;
}) {
  const { sala, eu, perguntas } = api;
  const placar = usePlacar(api);
  const [texto, setTexto] = useState("");
  const [enviado, setEnviado] = useState<string | null>(null);
  const vivos = useMemo(() => (sala ? sala.jogadores.filter((j) => j.id in sala.times && !sala.eliminados.includes(j.id)) : []), [sala]);
  const assistido = vivos.find((j) => j.id === seguindo) ?? vivos[0];
  // a pergunta aberta de quem é assistido (ou de qualquer um, se ele não está respondendo)
  const deQuem = assistido && perguntas[assistido.id] ? assistido.id : Object.keys(perguntas).find((id) => vivos.some((j) => j.id === id));
  const pergunta = deQuem ? perguntas[deQuem] : undefined;
  const dados = useMemo(() => (pergunta ? textoDaPergunta(pergunta.id, pergunta.nomes) : null), [pergunta]);
  // as alternativas que quem responde vê, na mesma ordem (sem elas, a resposta é digitada)
  const opcoes = pergunta?.opcoes ?? [];
  if (!sala) return null;
  // no cada um por si, a colocação de quem saiu: os que estavam na partida menos os que saíram antes
  const naPartida = Object.keys(sala.times).length;
  const saida = sala.eliminados.indexOf(eu);
  const mandar = (t: string) => {
    if (!deQuem || !t.trim()) return;
    api.palpitar(deQuem, t.trim());
    setEnviado(t.trim());
    setTexto("");
  };
  const jogadorDe = (id: string) => sala.jogadores.find((j) => j.id === id);
  return (
    <div className={styles.espectador}>
      <p className={styles.rotulo}>Você foi eliminado{sala.modo === "todos" && saida >= 0 ? ` · ${naPartida - saida}º lugar` : ""}</p>
      <div className={styles.seguir} role="group" aria-label="Assistir a">
        {vivos.map((j) => (
          <button key={j.id} type="button" aria-pressed={assistido?.id === j.id} onClick={() => onSeguir(j.id)} style={{ "--cor": j.cor } as CSSProperties}>
            <span className={styles.cor} style={{ background: j.cor }} aria-hidden /> {j.nome}
            <small>{(placar[j.id]?.pontos ?? 0).toLocaleString("pt-BR")}</small>
          </button>
        ))}
      </div>
      {pergunta && deQuem && dados && (
        <div className={styles.perguntaEspectador}>
          <p className={styles.rotulo}>
            {jogadorDe(deQuem)?.nome} está respondendo · {pergunta.titulo}
          </p>
          <p className={styles.caso}>{dados.caso}</p>
          <p className={styles.comando}>{dados.comando}</p>
          {opcoes.length > 0 ? (
            <div className={styles.opcoesPalpite}>
              {opcoes.map((o, i) => (
                <button key={i} type="button" onClick={() => mandar(o.slice(0, 120))} aria-pressed={enviado === o.slice(0, 120)}>
                  {o}
                </button>
              ))}
            </div>
          ) : (
            <p className={styles.dica}>A resposta é digitada: escreva o seu palpite.</p>
          )}
          <form
            className={styles.palpiteLivre}
            onSubmit={(e) => {
              e.preventDefault();
              mandar(texto);
            }}
          >
            <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={120} placeholder="Ou escreva o seu palpite" aria-label="Seu palpite" />
            <button type="submit" className="btn btn-primary btn-sm" disabled={!texto.trim()}>
              Mandar
            </button>
          </form>
          {enviado && <p className={styles.dica}>Palpite mandado: “{enviado}”. Ajude o seu time… ou atrapalhe o outro.</p>}
        </div>
      )}
    </div>
  );
}

/** O fim da partida: a colocação de cada um e o bônus de moedas (5%, 3% e 1% das moedas da partida). */
export function ResultadoOnline({
  api,
  resultado,
  onNova,
  onSair,
}: {
  api: ApiSala;
  resultado: { lugar: number; moedas: number; bonus: number } | null;
  onNova: () => void;
  onSair: () => void;
}) {
  const { sala, eu, souHost } = api;
  const placar = usePlacar(api);
  if (!sala?.colocacoes) return null;
  const linhas = sala.jogadores
    .filter((j) => j.id in sala.colocacoes!)
    .map((j) => ({ j, lugar: sala.colocacoes![j.id]!, time: sala.times[j.id] ?? 0 }))
    .sort((a, b) => a.lugar - b.lugar || (placar[b.j.id]?.pontos ?? 0) - (placar[a.j.id]?.pontos ?? 0));
  const venceu = resultado?.lugar === 1;
  return (
    <div className={gameCss.menu}>
      <div className={`${gameCss.menuBox} ${styles.resultado}`}>
        <p className={styles.rotulo}>Fim da partida</p>
        <h2 className={gameCss.menuTitulo}>{venceu ? "Vitória!" : resultado ? `${resultado.lugar}º lugar` : "Resultado"}</h2>
        {resultado && (
          <p className={styles.bonus}>
            {resultado.bonus > 0
              ? `Bônus de ${Math.round((BONUS_COLOCACAO[resultado.lugar] ?? 0) * 100)}%: +${resultado.bonus} moedas (sobre ${resultado.moedas} da partida).`
              : resultado.lugar <= 3
                ? "Sem moedas nesta partida, sem bônus."
                : "Bônus só para os três primeiros lugares."}
          </p>
        )}
        <ol className={styles.placar}>
          {linhas.map(({ j, lugar, time }) => (
            <li key={j.id} data-eu={j.id === eu || undefined}>
              <span className={styles.lugar}>{lugar}º</span>
              <Nome j={j} eu={eu} host={sala.host} />
              {sala.modo !== "todos" && <small>{rotuloTime(sala, time)}</small>}
              <span className={styles.pontos}>{(placar[j.id]?.pontos ?? 0).toLocaleString("pt-BR")} pts</span>
            </li>
          ))}
        </ol>
        <div className={styles.acoes}>
          {souHost ? (
            <button type="button" className="btn btn-gold" onClick={onNova}>
              Nova partida
            </button>
          ) : (
            <p className={styles.dica}>Aguardando quem criou a sala começar outra.</p>
          )}
          <button type="button" className="btn btn-ghost" onClick={onSair}>
            Sair da sala
          </button>
        </div>
      </div>
    </div>
  );
}
