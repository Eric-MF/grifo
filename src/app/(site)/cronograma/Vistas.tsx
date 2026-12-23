"use client";

// As cinco formas de ver o cronograma: a semana em cartões, o mês, as semanas em colunas, a linha até a prova e a lista.
// Com o mouse, uma atividade arrastada para outro dia muda de dia; no toque e no teclado, a troca é pelo "…".
import { useEffect, useRef, useState, type DragEvent } from "react";
import { DIAS_CURTOS, DIAS_LONGOS, diaDaSemana, diaMes, difDias, duracao, intervalo, maisTarde, MESES, porExtenso, somarDias } from "@/lib/cronograma/datas";
import { minutosDoDia } from "@/lib/cronograma/plano";
import { casasDoMes, mesSeguinte, type Semana } from "@/lib/cronograma/resumo";
import { nomeMaterial, type Atividade, type Cronograma, type DadosCronograma } from "@/lib/cronograma/tipos";
import styles from "./cronograma.module.css";
import { Icone } from "./icones";
import type { Aberta } from "./Janela";

export interface PropsVista {
  d: DadosCronograma;
  crono: Cronograma;
  hoje: string;
  semanas: Semana[];
  /** as atividades depois do filtro */
  atividades: Atividade[];
  filtrado: boolean;
  /** o dia da 1ª fase do exame escolhido */
  primeiraFase: string | null;
  /** o dia que a vista mostra */
  foco: string;
  onFoco: (dia: string) => void;
  onMarcar: (a: Atividade) => void;
  onAbrir: (a: Aberta) => void;
  onMover: (id: string, dia: string) => void;
  onSemana: (s: Semana) => void;
}

const minutos = (as: Atividade[]) => as.reduce((s, a) => s + a.minutos, 0);
const externo = (href: string) => (href.startsWith("http") ? { target: "_blank", rel: "noopener" } : {});

/** O dia como alvo do arrastar. */
function alvo(p: PropsVista, dia: string) {
  if (dia >= p.crono.config.prova) return {};
  return {
    onDragOver: (e: DragEvent<HTMLElement>) => {
      if (!e.dataTransfer.types.includes("text/x-grifo-atividade")) return;
      e.preventDefault();
      e.currentTarget.dataset.alvo = "";
    },
    onDragLeave: (e: DragEvent<HTMLElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) delete e.currentTarget.dataset.alvo;
    },
    onDrop: (e: DragEvent<HTMLElement>) => {
      delete e.currentTarget.dataset.alvo;
      const id = e.dataTransfer.getData("text/x-grifo-atividade");
      if (!id) return;
      e.preventDefault();
      p.onMover(id, dia);
    },
  };
}
const arrastar = (a: Atividade) => ({
  draggable: true,
  onDragStart: (e: DragEvent<HTMLElement>) => {
    e.dataTransfer.setData("text/x-grifo-atividade", a.id);
    e.dataTransfer.effectAllowed = "move";
  },
});

/** Uma atividade: a caixa, os links e o "…". A peça e o simulado vão num bloco da cor da peça. */
export function Linha({ a, onMarcar, onAbrir }: { a: Atividade; onMarcar: (a: Atividade) => void; onAbrir: () => void }) {
  const cheio = (a.tipo === "peca" || a.tipo === "simulado") && !!a.peca;
  // a leitura mostra sempre os artigos, um link cada; nas outras, o título é o link
  const varios = a.links.length > 1 || a.tipo === "lei";
  return (
    <li className={styles.linha} data-peca={a.peca} data-cheio={cheio || undefined} data-feito={a.feito ? "" : undefined} {...arrastar(a)}>
      <button type="button" className={styles.marcar} aria-pressed={!!a.feito} aria-label={`${a.feito ? "Feito" : "Marcar como feito"}: ${a.titulo}`} onClick={() => onMarcar(a)}>
        <span aria-hidden>{a.feito ? "✓" : ""}</span>
      </button>
      <div className={styles.linhaTexto}>
        <span className={styles.material} title={duracao(a.minutos)}>
          <Icone nome={a.tipo} tamanho={14} />
          {nomeMaterial(a.tipo)}
          <small> · {duracao(a.minutos)}</small>
        </span>
        {a.links.length === 0 || varios ? <span className={styles.tituloAtividade}>{a.titulo}</span> : null}
        {varios ? (
          <span className={styles.varios}>
            {a.links.map((l) => (
              <a key={l.href} href={l.href} draggable={false} {...externo(l.href)}>
                {l.texto}
              </a>
            ))}
          </span>
        ) : (
          a.links[0] && (
            <a className={styles.tituloAtividade} href={a.links[0].href} draggable={false} {...externo(a.links[0].href)}>
              {a.titulo}
            </a>
          )
        )}
      </div>
      <button type="button" className={styles.opcoes} aria-label={`Opções: ${a.titulo}`} onClick={onAbrir}>
        <Icone nome="opcoes" tamanho={16} />
      </button>
    </li>
  );
}

/** O que há de especial no dia: a prova, a 1ª fase, hoje, folga. */
function marcaDoDia(p: PropsVista, dia: string): { texto: string; tipo: "prova" | "fase" | "hoje" } | null {
  if (dia === p.crono.config.prova) return { texto: "Prova", tipo: "prova" };
  if (dia === p.primeiraFase) return { texto: "1ª fase", tipo: "fase" };
  if (dia === p.hoje) return { texto: "Hoje", tipo: "hoje" };
  return null;
}

function estadoDoDia(p: PropsVista, dia: string, as: Atividade[]): "prova" | "hoje" | "feito" | "atrasado" | "livre" | "proximo" {
  if (dia === p.crono.config.prova) return "prova";
  if (dia === p.hoje) return "hoje";
  if (as.length && as.every((a) => a.feito)) return "feito";
  if (as.some((a) => !a.feito) && dia < p.hoje) return "atrasado";
  return as.length ? "proximo" : "livre";
}

function semNada(p: PropsVista, dia: string) {
  if (dia === p.crono.config.prova) return "A 2ª fase é das 13h às 18h. Leve o Vade Mecum e o documento.";
  if (p.filtrado) return "Nada deste filtro.";
  if (dia < p.crono.config.inicio) return "Antes do começo.";
  if (dia > p.crono.config.prova) return "Depois da prova.";
  return minutosDoDia(p.crono.config, dia) ? "Nada marcado." : "Folga.";
}

const de = (p: PropsVista, dia: string) => p.atividades.filter((a) => a.dia === dia);

export function VistaSemana(p: PropsVista) {
  const i = Math.max(0, p.semanas.findIndex((s) => p.foco >= s.de && p.foco <= s.ate));
  const s = p.semanas[i];
  if (!s) return null;
  const ir = (passo: number) => {
    const x = p.semanas[i + passo];
    if (x) p.onFoco(p.hoje >= x.de && p.hoje <= x.ate ? p.hoje : x.de);
  };
  return (
    <section aria-labelledby="vista-titulo">
      <div className={styles.vistaTopo}>
        <div>
          <h2 id="vista-titulo">
            Semana {s.n} de {p.semanas.length}: {s.foco}
          </h2>
          <span>{intervalo(s.de, s.ate)}</span>
        </div>
        <Setas antes={i > 0} depois={i < p.semanas.length - 1} onIr={ir} que="semana" onHoje={p.hoje >= s.de && p.hoje <= s.ate ? undefined : () => p.onFoco(p.hoje)} />
      </div>
      <div className={styles.tira} role="group" aria-label="Dias da semana">
        {s.dias.map((dia) => {
          const as = de(p, dia);
          return (
            <button key={dia} type="button" aria-pressed={dia === p.foco} data-estado={estadoDoDia(p, dia, as)} onClick={() => p.onFoco(dia)} aria-label={`${DIAS_LONGOS[diaDaSemana(dia)]}, ${porExtenso(dia, false)}`}>
              <span>{DIAS_CURTOS[diaDaSemana(dia)]}</span>
              <b>{dia.slice(8)}</b>
              <i data-peca={as.find((a) => a.peca)?.peca} data-tem={as.length ? "" : undefined} aria-hidden />
            </button>
          );
        })}
      </div>
      <ol className={styles.semana}>
        {s.dias.map((dia) => {
          const as = de(p, dia);
          const estado = estadoDoDia(p, dia, as);
          const marca = marcaDoDia(p, dia);
          const feitos = as.filter((a) => a.feito);
          const f = as.length ? minutos(feitos) / Math.max(1, minutos(as)) : 0;
          return (
            <li key={dia} className={styles.dia} data-estado={estado} data-foco={dia === p.foco || undefined} data-fase={marca?.tipo === "fase" || undefined} {...alvo(p, dia)}>
              <header>
                <span>{DIAS_LONGOS[diaDaSemana(dia)]}</span>
                <strong>{diaMes(dia)}</strong>
                {marca ? <em data-marca={marca.tipo}>{marca.texto}</em> : estado === "feito" ? <em data-marca="feito">✓ Feito</em> : estado === "atrasado" ? <em data-marca="atrasado">Por fazer</em> : null}
              </header>
              {as.length ? (
                <ul>
                  {as.map((a) => (
                    <Linha key={a.id} a={a} onMarcar={p.onMarcar} onAbrir={() => p.onAbrir({ tipo: "atividade", id: a.id })} />
                  ))}
                </ul>
              ) : (
                <p>{semNada(p, dia)}</p>
              )}
              {dia !== p.crono.config.prova && dia < p.crono.config.prova && (
                <footer>
                  <span>
                    {as.length > 0 && (feitos.length && feitos.length < as.length ? `${duracao(minutos(feitos))} de ${duracao(minutos(as))}` : duracao(minutos(as)))}
                    {as.length > 0 && <b>{Math.round(f * 100)}%</b>}
                  </span>
                  <span className={styles.barra} aria-hidden>
                    <span style={{ width: `${f * 100}%` }} />
                  </span>
                  <button type="button" onClick={() => p.onAbrir({ tipo: "dia", dia })} aria-label={`Acrescentar ou mudar ${porExtenso(dia, false)}`}>
                    <Icone nome="mais" tamanho={15} /> Mexer no dia
                  </button>
                </footer>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Setas({ antes, depois, onIr, que, onHoje }: { antes: boolean; depois: boolean; onIr: (passo: 1 | -1) => void; que: "semana" | "mês"; onHoje?: () => void }) {
  const [anterior, seguinte] = que === "semana" ? ["Semana anterior", "Semana seguinte"] : ["Mês anterior", "Mês seguinte"];
  return (
    <div className={styles.setas}>
      {onHoje && (
        <button type="button" data-hoje onClick={onHoje}>
          Hoje
        </button>
      )}
      <button type="button" onClick={() => onIr(-1)} disabled={!antes} aria-label={anterior}>
        ‹
      </button>
      <button type="button" onClick={() => onIr(1)} disabled={!depois} aria-label={seguinte}>
        ›
      </button>
    </div>
  );
}

export function VistaMes(p: PropsVista) {
  const mes = p.foco.slice(0, 7);
  const primeiro = (p.semanas[0]?.de ?? p.foco) < p.crono.config.inicio ? p.crono.config.inicio.slice(0, 7) : (p.semanas[0]?.de ?? p.foco).slice(0, 7);
  const ultimo = p.crono.config.prova.slice(0, 7);
  const [ano, m] = mes.split("-").map(Number) as [number, number];
  const doMes = p.crono.atividades.filter((a) => a.dia.startsWith(mes));
  return (
    <section aria-labelledby="vista-titulo">
      <div className={styles.vistaTopo}>
        <div>
          <h2 id="vista-titulo">
            {MESES[m - 1]!.charAt(0).toUpperCase() + MESES[m - 1]!.slice(1)} de {ano}
          </h2>
          <span>
            {duracao(minutos(doMes))} de estudo, {doMes.filter((a) => a.tipo === "peca" || a.tipo === "simulado").length} peças e simulados
          </span>
        </div>
        <Setas
          antes={mes > primeiro}
          depois={mes < ultimo}
          que="mês"
          onIr={(passo) => {
            const x = mesSeguinte(mes, passo);
            p.onFoco(p.hoje.startsWith(x) ? p.hoje : `${x}-01`);
          }}
          onHoje={p.hoje.startsWith(mes) ? undefined : () => p.onFoco(p.hoje)}
        />
      </div>
      <div className={styles.mesNomes} aria-hidden>
        {DIAS_CURTOS.map((n) => (
          <span key={n}>{n}</span>
        ))}
      </div>
      <ol className={styles.mes}>
        {casasDoMes(mes).map((dia) => {
          const as = de(p, dia);
          const marca = marcaDoDia(p, dia);
          const cheias = as.filter((a) => (a.tipo === "peca" || a.tipo === "simulado") && a.peca);
          const resto = as.length - cheias.length;
          const curto = (a: Atividade) => p.d.pecas.find((x) => x.tipo === a.peca)?.curto ?? a.titulo;
          return (
            <li key={dia} data-estado={estadoDoDia(p, dia, as)} data-fora={!dia.startsWith(mes) || undefined} data-fase={marca?.tipo === "fase" || undefined} {...alvo(p, dia)}>
              <button type="button" onClick={() => p.onAbrir({ tipo: "dia", dia })} aria-label={`${porExtenso(dia, false)}: ${as.length ? as.map((a) => a.titulo).join("; ") : semNada(p, dia)}`}>
                <b>
                  {Number(dia.slice(8))}
                  {marca && <em data-marca={marca.tipo}>{marca.texto}</em>}
                </b>
                {cheias.map((a) => (
                  <span key={a.id} className={styles.fita} data-peca={a.peca} data-feito={a.feito ? "" : undefined} {...arrastar(a)}>
                    {a.tipo === "simulado" ? `Simulado ${p.d.exames.find((e) => e.id === a.exame)?.numeral ?? ""}` : curto(a)}
                  </span>
                ))}
                <small>
                  {as.length === 0 ? "" : as.every((a) => a.feito) ? "✓ Feito" : resto ? `${cheias.length ? "+ " : ""}${resto} ${resto === 1 ? "atividade" : "atividades"}` : ""}
                </small>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const NOMES_ESTADO = { feito: "✓ Concluído", hoje: "→ Hoje", atrasado: "! Por fazer", proximo: "", prova: "Prova", livre: "" } as const;

export function VistaColunas(p: PropsVista) {
  const trilho = useRef<HTMLDivElement>(null);
  const atual = Math.max(0, p.semanas.findIndex((s) => s.estado === "agora"));
  // abre na semana de agora
  useEffect(() => {
    const t = trilho.current;
    const x = t?.children[atual] as HTMLElement | undefined;
    if (t && x) t.scrollLeft = x.offsetLeft - t.offsetLeft;
  }, [atual]);
  return (
    <section aria-labelledby="vista-titulo">
      <div className={styles.vistaTopo}>
        <div>
          <h2 id="vista-titulo">Semana a semana, até a prova</h2>
          <span>Toque num dia para ver tudo dele</span>
        </div>
      </div>
      <div className={styles.colunas} ref={trilho} tabIndex={0} role="group" aria-label="Semanas em colunas: role para o lado">
        {p.semanas.map((s) => (
          <section key={s.n} data-estado={s.estado} aria-label={`Semana ${s.n}`}>
            <h3>
              Semana {s.n} | {s.foco}
            </h3>
            <span>
              {diaMes(s.de)} a {diaMes(s.ate)}
              {s.simulados > 0 && ` · ${s.simulados === 1 ? "1 simulado" : `${s.simulados} simulados`}`}
            </span>
            <ol>
              {s.dias
                .map((dia) => ({ dia, as: de(p, dia) }))
                .filter(({ dia, as }) => as.length || dia === p.crono.config.prova || dia === p.hoje)
                .map(({ dia, as }) => {
                  const estado = estadoDoDia(p, dia, as);
                  const principal = as.find((a) => a.tipo === "peca" || a.tipo === "simulado") ?? as.find((a) => a.tipo === "lei") ?? as[0];
                  const leituras = as.filter((a) => a.tipo === "lei").flatMap((a) => a.links.map((l) => l.texto));
                  const questoes = as.filter((a) => a.tipo === "questoes").map((a) => a.titulo.replace(/^\d+ questões: /, ""));
                  return (
                    <li key={dia} data-estado={estado} data-peca={principal?.peca} {...alvo(p, dia)}>
                      <button type="button" onClick={() => p.onAbrir({ tipo: "dia", dia })}>
                        <span className={styles.numero}>
                          <b>{dia.slice(8)}</b>
                          <small>{DIAS_CURTOS[diaDaSemana(dia)]}</small>
                        </span>
                        <span className={styles.resumoDia}>
                          <span>
                            <strong>{dia === p.crono.config.prova ? `2ª fase${p.crono.config.exame ? ` do ${p.crono.config.exame}º Exame` : ""}` : (principal?.titulo ?? "Folga")}</strong>
                            {NOMES_ESTADO[estado] && <em>{NOMES_ESTADO[estado]}</em>}
                          </span>
                          {leituras.length > 0 && (
                            <span>
                              <b>Ler:</b> {leituras.join("; ")}
                            </span>
                          )}
                          {questoes.length > 0 && (
                            <span>
                              <b>Questões:</b> {questoes.join("; ")}
                            </span>
                          )}
                          {as.length > 0 && (
                            <span>
                              <b>Meta:</b> {as.length} {as.length === 1 ? "atividade" : "atividades"}, {duracao(minutos(as))}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
            </ol>
          </section>
        ))}
      </div>
    </section>
  );
}

export function VistaLinha(p: PropsVista) {
  const primeiro = p.semanas[0]!.de;
  const total = difDias(primeiro, p.crono.config.prova);
  const x = (dia: string) => `${(difDias(primeiro, dia) / total) * 100}%`;
  const pecas = p.d.pecas.map((k) => ({ k, as: p.atividades.filter((a) => a.peca === k.tipo && (a.tipo === "peca" || a.tipo === "simulado") && !a.id.endsWith(":b")) })).filter((l) => l.as.length);
  return (
    <section aria-labelledby="vista-titulo">
      <div className={styles.vistaTopo}>
        <div>
          <h2 id="vista-titulo">Do começo ao dia da prova</h2>
          <span>{intervalo(p.crono.config.inicio, p.crono.config.prova)}</span>
        </div>
      </div>
      <ol className={styles.marcos}>
        {p.semanas.map((s) => (
          <li key={s.n} data-estado={s.n === p.semanas.length ? "prova" : s.estado}>
            <button type="button" onClick={() => p.onSemana(s)}>
              <strong>Semana {s.n}</strong>
              <span>
                {diaMes(s.de)} a {diaMes(s.ate)}
              </span>
              <b>{s.foco}</b>
              <span>
                {s.atividades.length > 0 && duracao(minutos(s.atividades))}
                {s.simulados > 0 && `, ${s.simulados === 1 ? "1 simulado" : `${s.simulados} simulados`}`}
              </span>
              <em>{s.estado === "feita" ? "✓ Concluída" : s.estado === "agora" ? "Semana atual" : s.estado === "passada" ? "Incompleta" : s.n === p.semanas.length ? "Prova" : "Próxima"}</em>
              <span className={styles.barra} aria-hidden>
                <span style={{ width: `${s.atividades.length ? (s.feitas / s.atividades.length) * 100 : 0}%` }} />
              </span>
            </button>
          </li>
        ))}
      </ol>
      <h3 className={styles.subtitulo}>Quando você escreve cada peça</h3>
      <div className={styles.raias}>
        {pecas.map(({ k, as }) => (
          <div key={k.tipo} data-peca={k.tipo}>
            <span>
              {k.curto} <small>{as.length}×</small>
            </span>
            <div>
              {as.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  style={{ left: x(a.dia) }}
                  data-simulado={a.tipo === "simulado" || undefined}
                  data-feito={a.feito ? "" : undefined}
                  title={`${diaMes(a.dia)}: ${a.titulo}`}
                  aria-label={`${porExtenso(a.dia, false)}: ${a.titulo}${a.feito ? " (feita)" : ""}`}
                  onClick={() => p.onAbrir({ tipo: "dia", dia: a.dia })}
                />
              ))}
              {p.hoje >= primeiro && p.hoje < p.crono.config.prova && <i data-marca="hoje" style={{ left: x(p.hoje) }} aria-hidden />}
              {p.primeiraFase && p.primeiraFase > primeiro && <i data-marca="fase" style={{ left: x(p.primeiraFase) }} aria-hidden />}
            </div>
          </div>
        ))}
        <p>
          <span data-legenda="peca">peça</span>
          <span data-legenda="simulado">simulado completo</span>
          <span data-legenda="hoje">hoje</span>
          {p.primeiraFase && p.primeiraFase > primeiro && <span data-legenda="fase">1ª fase</span>}
          <span>o fim da linha é a prova</span>
        </p>
      </div>
    </section>
  );
}

const DIAS_NA_LISTA = 14;

export function VistaLista(p: PropsVista) {
  const [passados, setPassados] = useState(false);
  const [ate, setAte] = useState(DIAS_NA_LISTA);
  const comeco = maisTarde(p.hoje, p.crono.config.inicio);
  const limite = somarDias(comeco, ate);
  const antes = p.atividades.filter((a) => a.dia < comeco);
  const depois = p.atividades.filter((a) => a.dia >= limite);
  const lista = p.atividades.filter((a) => (passados || a.dia >= comeco) && a.dia < limite);
  const dias = [...new Set(lista.map((a) => a.dia))];
  const rotulo = (dia: string) => (dia === p.hoje ? "Hoje" : dia === somarDias(p.hoje, 1) ? "Amanhã" : DIAS_LONGOS[diaDaSemana(dia)]);
  return (
    <section aria-labelledby="vista-titulo">
      <div className={styles.vistaTopo}>
        <div>
          <h2 id="vista-titulo">O que vem pela frente</h2>
          <span>Marque o que já fez; o que o site registra se marca sozinho</span>
        </div>
      </div>
      {antes.length > 0 && (
        <button type="button" className={styles.linkBotao} aria-expanded={passados} onClick={() => setPassados((x) => !x)}>
          {passados ? "Esconder os dias que passaram" : `Ver os dias que passaram (${antes.filter((a) => a.feito).length} de ${antes.length} feitas)`}
        </button>
      )}
      {dias.length === 0 && <p className={styles.nota}>Nada aqui{p.filtrado ? " com este filtro" : ""}.</p>}
      <ol className={styles.lista}>
        {dias.map((dia) => {
          const as = lista.filter((a) => a.dia === dia);
          return (
            <li key={dia} data-estado={estadoDoDia(p, dia, as)}>
              <h3>
                <b>{rotulo(dia)}</b> {porExtenso(dia, false)} <small>{duracao(minutos(as))}</small>
              </h3>
              <ul>
                {as.map((a) => (
                  <Linha key={a.id} a={a} onMarcar={p.onMarcar} onAbrir={() => p.onAbrir({ tipo: "atividade", id: a.id })} />
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
      {depois.length > 0 && (
        <button type="button" className="btn btn-ghost" onClick={() => setAte((n) => n + DIAS_NA_LISTA)}>
          Mostrar mais duas semanas
        </button>
      )}
    </section>
  );
}
