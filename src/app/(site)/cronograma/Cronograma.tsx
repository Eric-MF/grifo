"use client";

// A página do Cronograma: a contagem até a prova, a avaliação com o botão de recalcular, as cinco vistas do calendário e
// a visão geral, que também filtra por peça e por material.
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { DIAS_LONGOS, diaDaSemana, difDias, duracao, porExtenso } from "@/lib/cronograma/datas";
import { alternar, mudarDia } from "@/lib/cronograma/estado";
import { dataNova, NOME_CERTEZA } from "@/lib/cronograma/exames";
import { avaliar, semanas, type Avaliacao, type Semana } from "@/lib/cronograma/resumo";
import { MATERIAIS, type Atividade, type DadosCronograma } from "@/lib/cronograma/tipos";
import styles from "./cronograma.module.css";
import { Icone } from "./icones";
import { Janela, type Aberta } from "./Janela";
import { Personalizar } from "./Personalizar";
import { ProximosExames } from "./ProximosExames";
import { useCronograma, type EstadoCronograma } from "./usarCronograma";
import { VistaColunas, VistaLinha, VistaLista, VistaMes, VistaSemana, type PropsVista } from "./Vistas";

const VISTAS = [
  { id: "semana", nome: "Semana", Vista: VistaSemana },
  { id: "mes", nome: "Mês", Vista: VistaMes },
  { id: "colunas", nome: "Colunas", Vista: VistaColunas },
  { id: "linha", nome: "Linha", Vista: VistaLinha },
  { id: "lista", nome: "Lista", Vista: VistaLista },
] as const;
type IdVista = (typeof VISTAS)[number]["id"];

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

const SITUACOES: Record<Avaliacao["situacao"], (a: Avaliacao) => { titulo: string; sub: string; tom?: "ok" | "aviso" }> = {
  comecando: () => ({ titulo: "Pronto para começar", sub: "Marque o que fizer; o site marca sozinho os simulados e o treino" }),
  "em-dia": (a) => ({ titulo: "Em dia", sub: `${plural(a.passados.feitas, "dia de estudo feito", "dias de estudo feitos")} até ontem`, tom: "ok" }),
  adiantado: (a) => ({ titulo: `${plural(a.dias, "dia", "dias")} à frente`, sub: `${a.passados.feitas} de ${plural(a.passados.total, "dia de estudo feito", "dias de estudo feitos")} até ontem`, tom: "ok" }),
  atrasado: (a) => ({ titulo: `${plural(a.dias, "dia", "dias")} para trás`, sub: `${plural(a.atrasadas, "atividade ficou", "atividades ficaram")} por fazer: recalcule para encaixar`, tom: "aviso" }),
  terminado: () => ({ titulo: "Tudo feito", sub: "Você cumpriu o cronograma inteiro. Boa prova!", tom: "ok" }),
};

function Avaliar({ a, onRecalcular }: { a: Avaliacao; onRecalcular: () => void }) {
  const s = SITUACOES[a.situacao](a);
  const volta = 2 * Math.PI * 36;
  const pct = Math.round(a.fracao * 100);
  return (
    <section className={styles.avaliacao} aria-label="Avaliação do cronograma">
      <div className={styles.anel} data-tom={s.tom}>
        <svg viewBox="0 0 84 84" role="img" aria-label={`${pct}% do cronograma feito`}>
          <circle cx="42" cy="42" r="36" />
          <circle cx="42" cy="42" r="36" data-parte="feito" strokeDasharray={volta} strokeDashoffset={volta * (1 - a.fracao)} transform="rotate(-90 42 42)" />
        </svg>
        <strong aria-hidden>{pct}%</strong>
      </div>
      <div className={styles.situacao} data-tom={s.tom}>
        <strong>{s.titulo}</strong>
        <span>{s.sub}</span>
      </div>
      <button type="button" className={styles.recalcular} data-chama={a.atrasadas > 0 || undefined} onClick={onRecalcular} aria-label="Recalcular o que estudar" title="Recalcular o que estudar daqui até a prova">
        <Icone nome="recalcular" tamanho={28} />
        <span>Recalcular</span>
      </button>
      <div className={styles.andamento}>
        <ul>
          {MATERIAIS.map((m) => {
            const c = a.porMaterial[m.id];
            return c ? (
              <li key={m.id}>
                {m.nome} <b>{c.feitas}</b>/{c.total}
              </li>
            ) : null;
          })}
        </ul>
        <div className={styles.barra} aria-hidden>
          <span style={{ width: `${a.fracao * 100}%` }} />
        </div>
      </div>
    </section>
  );
}

function Contagem({ e }: { e: EstadoCronograma }) {
  const { prova, exame } = e.crono.config;
  const faltam = difDias(e.hoje, prova);
  const info = e.proximos.find((x) => x.numero === exame && x.segundaFase === prova);
  const nome = exame ? `2ª fase do ${exame}º Exame` : "sua prova";
  return (
    <>
      <p className={styles.contagem}>
        {faltam > 1 ? (
          <>
            Faltam <b>{faltam} dias</b> para a {nome}
          </>
        ) : faltam === 1 ? (
          <>É amanhã: {nome}</>
        ) : faltam === 0 ? (
          <>É hoje. Boa prova!</>
        ) : (
          <>A prova já passou: escolha a próxima em Personalizar</>
        )}
      </p>
      <p className={styles.data}>
        {DIAS_LONGOS[diaDaSemana(prova)]}, {porExtenso(prova)}
        {info && (
          <>
            {", às 13h ("}
            {info.fonte ? (
              <a href={info.fonte} target="_blank" rel="noopener">
                {NOME_CERTEZA[info.certeza]}
              </a>
            ) : (
              NOME_CERTEZA[info.certeza]
            )}
            )
          </>
        )}
      </p>
    </>
  );
}

function VisaoGeral({ lista, d, atividades, filtro, onFiltro, comSemanas, onSemana }: { lista: Semana[]; d: DadosCronograma; atividades: Atividade[]; filtro: Filtro; onFiltro: (f: Filtro) => void; comSemanas: boolean; onSemana: (s: Semana) => void }) {
  const trocar = (campo: keyof Filtro, v: string) => onFiltro({ ...filtro, [campo]: filtro[campo] === v ? null : v });
  const comPeca = d.pecas.filter((p) => atividades.some((a) => a.peca === p.tipo));
  return (
    <section className={styles.geral} aria-labelledby="visao-geral">
      <h2 id="visao-geral">
        Até a prova: {plural(lista.length, "semana", "semanas")}, {duracao(atividades.reduce((s, a) => s + a.minutos, 0))} de estudo
      </h2>
      {comSemanas && (
        <ol className={styles.faixas}>
          {lista.map((s) => (
            <li key={s.n} data-estado={s.estado}>
              <button type="button" onClick={() => onSemana(s)} aria-label={`Semana ${s.n}: ${s.foco}. ${s.feitas} de ${s.atividades.length} feitas`}>
                <span className={styles.barra} aria-hidden>
                  <span style={{ width: `${s.atividades.length ? (s.feitas / s.atividades.length) * 100 : 0}%` }} />
                </span>
                <b>
                  <span>Semana </span>
                  {s.n}
                </b>
                <small>{s.n === lista.length ? "Prova" : { feita: "Feita", agora: "Agora", proxima: "A fazer", passada: "Incompleta" }[s.estado]}</small>
              </button>
            </li>
          ))}
        </ol>
      )}
      <div className={styles.filtros} role="group" aria-label="Mostrar só uma peça">
        {comPeca.map((p) => (
          <button key={p.tipo} type="button" className={styles.pilula} data-peca={p.tipo} aria-pressed={filtro.peca === p.tipo} onClick={() => trocar("peca", p.tipo)}>
            <i aria-hidden />
            {p.nome}
          </button>
        ))}
      </div>
      <div className={styles.filtros} role="group" aria-label="Mostrar só um material">
        {MATERIAIS.filter((m) => atividades.some((a) => a.tipo === m.id)).map((m) => (
          <button key={m.id} type="button" className={styles.pilula} aria-pressed={filtro.material === m.id} onClick={() => trocar("material", m.id)}>
            <Icone nome={m.id} tamanho={15} />
            {m.nome}
          </button>
        ))}
        {(filtro.peca || filtro.material) && (
          <button type="button" className={styles.linkBotao} onClick={() => onFiltro(SEM_FILTRO)}>
            Mostrar tudo
          </button>
        )}
      </div>
    </section>
  );
}

interface Filtro {
  peca: string | null;
  material: string | null;
}
const SEM_FILTRO: Filtro = { peca: null, material: null };

export function Cronograma({ dados }: { dados: DadosCronograma }) {
  const { estado, aviso, avisar, mudar, refazer, apagar, desfazer } = useCronograma(dados);
  const [vista, setVista] = useState<IdVista>("semana");
  const [filtro, setFiltro] = useState<Filtro>(SEM_FILTRO);
  const [painel, setPainel] = useState(false);
  const [aberta, setAberta] = useState<Aberta | null>(null);
  /** o dia que as vistas mostram; null = hoje */
  const [foco, setFoco] = useState<string | null>(null);
  const [baixando, setBaixando] = useState(false);
  const botoes = useRef<(HTMLButtonElement | null)[]>([]);
  const topoVista = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const lerHash = () => {
      const h = location.hash.slice(1);
      if (VISTAS.some((v) => v.id === h)) setVista(h as IdVista);
    };
    lerHash();
    window.addEventListener("hashchange", lerHash);
    return () => window.removeEventListener("hashchange", lerHash);
  }, []);

  const crono = estado?.crono;
  const hoje = estado?.hoje ?? "";
  const lista = useMemo(() => (crono ? semanas(crono, dados, hoje) : []), [crono, dados, hoje]);
  const avaliacao = useMemo(() => (crono ? avaliar(crono, hoje) : null), [crono, hoje]);
  const visiveis = useMemo(() => (crono?.atividades ?? []).filter((a) => (!filtro.peca || a.peca === filtro.peca) && (!filtro.material || a.tipo === filtro.material)), [crono, filtro]);

  const cabecalho = (
    <>
      <span className="eyebrow">Cronograma</span>
      <h1 className={styles.titulo}>Cronograma de Estudos</h1>
    </>
  );
  if (!estado || !crono || !avaliacao)
    return (
      <div className={styles.raiz}>
        {cabecalho}
        <p className="lead">Um plano até o dia da 2ª fase, montado para o tempo que você tem, com vídeos, Vade Mecum, peças, questões e simulados.</p>
        <div className={styles.espera} aria-hidden />
      </div>
    );

  const escolher = (v: IdVista) => {
    setVista(v);
    history.replaceState(null, "", `#${v}`);
  };
  const teclas = (e: KeyboardEvent) => {
    const passo = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!passo) return;
    e.preventDefault();
    const i = (VISTAS.findIndex((v) => v.id === vista) + passo + VISTAS.length) % VISTAS.length;
    escolher(VISTAS[i]!.id);
    botoes.current[i]?.focus();
  };
  const verSemana = (s: Semana) => {
    setFoco(s.estado === "agora" ? null : s.de < crono.config.inicio ? crono.config.inicio : s.de);
    escolher("semana");
    topoVista.current?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const baixar = async () => {
    setBaixando(true);
    try {
      const { baixarPlanilha } = await import("@/lib/cronograma/planilha/baixar");
      await baixarPlanilha({ dados, crono, hoje, tentativas: estado.tentativas });
      avisar({ texto: "Planilha baixada, com o cronograma como ele está agora." });
    } catch {
      avisar({ texto: "Não deu para montar a planilha. Tente de novo." });
    }
    setBaixando(false);
  };

  const pendentes = crono.atividades.filter((a) => !a.feito && a.dia >= hoje);
  const agora = pendentes[0];
  const deHoje = crono.atividades.filter((a) => a.dia === hoje);
  const primeiroMarco = estado.proximos.find((x) => x.numero === crono.config.exame && x.segundaFase === crono.config.prova)?.primeiraFase ?? null;
  const mudou = estado.salvo ? dataNova(estado.proximos, crono.config) : null;
  const { Vista } = VISTAS.find((v) => v.id === vista)!;
  const props: PropsVista = {
    d: dados,
    crono,
    hoje,
    semanas: lista,
    atividades: visiveis,
    filtrado: visiveis.length !== crono.atividades.length,
    primeiraFase: primeiroMarco,
    foco: foco ?? (hoje > crono.config.prova ? crono.config.prova : hoje < crono.config.inicio ? crono.config.inicio : hoje),
    onFoco: setFoco,
    onMarcar: (a) => mudar(alternar(crono, a.id, hoje)),
    onAbrir: setAberta,
    onMover: (id, dia) => {
      const a = crono.atividades.find((x) => x.id === id);
      if (a && a.dia !== dia) mudar(mudarDia(crono, id, dia), `“${a.titulo}” foi para ${DIAS_LONGOS[diaDaSemana(dia)]!.toLowerCase()}, ${porExtenso(dia, false)}.`);
    },
    onSemana: verSemana,
  };

  return (
    <div className={styles.raiz}>
      <header className={styles.alto}>
        <div className={styles.dito}>
          {cabecalho}
          <Contagem e={estado} />
          {mudou && mudou.segundaFase > hoje && (
            <p className={styles.mudou} role="status">
              <span>
                A data mudou: a 2ª fase do {mudou.numero}º Exame agora é em <b>{porExtenso(mudou.segundaFase)}</b> ({NOME_CERTEZA[mudou.certeza]}).
              </span>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => refazer({ ...crono.config, prova: mudou.segundaFase })}>
                Ajustar o cronograma
              </button>
            </p>
          )}
          <div className={styles.acoes}>
            {estado.salvo && agora?.links[0] && (
              <Link className="btn btn-primary" href={agora.links[0].href} {...(agora.links[0].href.startsWith("http") ? { target: "_blank", rel: "noopener" } : {})}>
                {agora.dia === hoje ? "Estudar agora" : "Adiantar o próximo"}
              </Link>
            )}
            {estado.salvo && (
              <button type="button" className="btn btn-ghost" aria-expanded={painel} onClick={() => setPainel((p) => !p)}>
                Personalizar
              </button>
            )}
            <button type="button" className="btn btn-ghost" onClick={baixar} disabled={baixando}>
              {baixando ? "Montando…" : "Baixar planilha"}
            </button>
          </div>
          {estado.salvo && agora && (
            <p className={styles.agora}>
              {agora.dia === hoje ? "Agora" : "Próximo"}: <b>{agora.titulo}</b> ({duracao(agora.minutos)})
              {deHoje.length > 0 && <>. Hoje, {deHoje.filter((a) => a.feito).length} de {deHoje.length} feitas</>}
            </p>
          )}
        </div>
        {estado.salvo ? (
          <Avaliar a={avaliacao} onRecalcular={() => refazer()} />
        ) : (
          <p className="lead">
            Diga quanto tempo você tem, e o plano sai pronto até o dia da prova: vídeos do canal, Vade Mecum, peças, questões e simulados, cada um com o link para começar. O que você
            errar no site volta antes, e o botão de recalcular encaixa o que atrasou.
          </p>
        )}
      </header>

      {(painel || !estado.salvo) && (
        <Personalizar
          key={estado.salvo ? "salvo" : "novo"}
          d={dados}
          estado={estado}
          onAplicar={(config) => {
            if (estado.salvo) refazer(config);
            else {
              refazer(config);
              avisar({ texto: "Cronograma criado. Ele fica guardado só neste navegador." });
            }
            setPainel(false);
            setFoco(null);
            // o painel some de cima do que a pessoa estava vendo: volta para o alto, onde estão a contagem e o que fazer agora
            requestAnimationFrame(() => window.scrollTo({ top: 0 }));
          }}
          onFechar={() => setPainel(false)}
          onApagar={() => {
            apagar();
            setPainel(false);
          }}
        />
      )}

      <div className={styles.vistas} ref={topoVista}>
        <div className={styles.segmentado} role="group" aria-label="Forma de ver o cronograma" onKeyDown={teclas}>
          {VISTAS.map((v, i) => (
            <button key={v.id} type="button" ref={(b) => void (botoes.current[i] = b)} aria-pressed={v.id === vista} onClick={() => escolher(v.id)}>
              {v.nome}
            </button>
          ))}
        </div>
      </div>
      {!estado.salvo && <p className={styles.nota}>Esta é uma sugestão com {duracao(crono.config.minutos.reduce((s, m) => s + m, 0))} por semana. Ajuste acima e comece.</p>}
      <Vista {...props} />

      <VisaoGeral lista={lista} d={dados} atividades={crono.atividades} filtro={filtro} onFiltro={setFiltro} comSemanas={vista !== "linha"} onSemana={verSemana} />
      <ProximosExames proximos={estado.proximos} escolhido={crono.config.exame} hoje={hoje} />

      <Janela aberta={aberta} onAbrir={setAberta} crono={crono} hoje={hoje} d={dados} mudar={mudar} refazer={refazer} onMarcar={props.onMarcar} primeiraFase={primeiroMarco} />
      <div className={styles.aviso} role="status" data-visivel={aviso ? "" : undefined}>
        {aviso && (
          <>
            <span>{aviso.texto}</span>
            {aviso.antes && (
              <button type="button" onClick={desfazer}>
                Desfazer
              </button>
            )}
            <button type="button" aria-label="Fechar o aviso" onClick={() => avisar(null)}>
              ×
            </button>
          </>
        )}
      </div>
    </div>
  );
}
