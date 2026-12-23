"use client";

// A janela do cronograma: o dia inteiro (com o que acrescentar e a folga) ou uma atividade (mudar de dia, tirar).
import { useEffect, useRef, useState, type FormEvent } from "react";
import { DIAS_LONGOS, diaDaSemana, duracao, maisTarde, porExtenso, somarDias } from "@/lib/cronograma/datas";
import { acrescentar, endereco, mudarDia, tirar } from "@/lib/cronograma/estado";
import type { Relato } from "@/lib/cronograma/plano";
import { nomeMaterial, type Atividade, type Config, type Cronograma, type DadosCronograma } from "@/lib/cronograma/tipos";
import styles from "./cronograma.module.css";
import { Linha } from "./Vistas";

export type Aberta = { tipo: "dia"; dia: string } | { tipo: "atividade"; id: string; voltar?: string };

interface Props {
  aberta: Aberta | null;
  onAbrir: (a: Aberta | null) => void;
  crono: Cronograma;
  hoje: string;
  d: DadosCronograma;
  mudar: (c: Cronograma, texto?: string) => void;
  refazer: (config?: Config) => Relato | null;
  onMarcar: (a: Atividade) => void;
  primeiraFase: string | null;
}

const nomeDoDia = (dia: string) => `${DIAS_LONGOS[diaDaSemana(dia)]}, ${porExtenso(dia, false)}`;

export function Janela(p: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const { aberta } = p;
  const atividade = aberta?.tipo === "atividade" ? p.crono.atividades.find((a) => a.id === aberta.id) : undefined;
  const mostrar = aberta?.tipo === "dia" || !!atividade;
  useEffect(() => {
    const j = ref.current;
    if (!j) return;
    if (mostrar && !j.open) j.showModal();
    if (!mostrar && j.open) j.close();
  }, [mostrar]);
  const fechar = () => p.onAbrir(null);
  return (
    <dialog ref={ref} className={styles.janela} onClose={fechar} onClick={(e) => e.target === e.currentTarget && fechar()} aria-labelledby="janela-titulo">
      {mostrar && (
        <div>
          <button type="button" className={styles.fechar} aria-label="Fechar" onClick={fechar}>
            ×
          </button>
          {aberta?.tipo === "dia" ? <Dia key={aberta.dia} {...p} dia={aberta.dia} /> : atividade && <Uma key={atividade.id} {...p} a={atividade} voltar={aberta?.tipo === "atividade" ? aberta.voltar : undefined} />}
        </div>
      )}
    </dialog>
  );
}

function Dia({ dia, crono, hoje, mudar, refazer, onMarcar, onAbrir, primeiraFase }: Props & { dia: string }) {
  const as = crono.atividades.filter((a) => a.dia === dia);
  const { config } = crono;
  const dentro = dia >= config.inicio && dia < config.prova;
  const folga = config.folgas.includes(dia);
  const [titulo, setTitulo] = useState("");
  const [href, setHref] = useState("");
  const [min, setMin] = useState(30);
  const linkRuim = !!href.trim() && !endereco(href);
  const guardar = (e: FormEvent) => {
    e.preventDefault();
    if (!titulo.trim() || linkRuim) return;
    mudar(acrescentar(crono, { dia, titulo, href, minutos: min }, Date.now()));
    setTitulo("");
    setHref("");
  };
  return (
    <>
      <h2 id="janela-titulo">{nomeDoDia(dia)}</h2>
      <p className={styles.nota}>
        {dia === config.prova ? "É o dia da 2ª fase, das 13h às 18h (horário de Brasília)." : dia === primeiraFase ? "É o dia da 1ª fase deste exame. Se você vai fazê-la, marque folga." : as.length ? `${as.length} ${as.length === 1 ? "atividade" : "atividades"}, ${duracao(as.reduce((s, a) => s + a.minutos, 0))}` : folga ? "Folga marcada por você." : "Nada marcado."}
      </p>
      {as.length > 0 && (
        <ul className={styles.janelaLista}>
          {as.map((a) => (
            <Linha key={a.id} a={a} onMarcar={onMarcar} onAbrir={() => onAbrir({ tipo: "atividade", id: a.id, voltar: dia })} />
          ))}
        </ul>
      )}
      {dentro && (
        <>
          <form className={styles.nova} onSubmit={guardar}>
            <h3>Acrescentar uma atividade sua</h3>
            <label>
              O quê
              <input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={140} placeholder="Aula, resumo, grupo de estudo…" />
            </label>
            <label>
              Link (se houver)
              <input value={href} onChange={(e) => setHref(e.target.value)} inputMode="url" placeholder="https://" aria-invalid={linkRuim || undefined} aria-describedby={linkRuim ? "link-ruim" : undefined} />
              {linkRuim && <small id="link-ruim">Cole o endereço inteiro, como https://exemplo.com</small>}
            </label>
            <label>
              Minutos
              <input type="number" value={min} onChange={(e) => setMin(Number(e.target.value))} min={5} max={600} step={5} />
            </label>
            <button type="submit" className="btn btn-primary btn-sm" disabled={!titulo.trim() || linkRuim}>
              Acrescentar
            </button>
          </form>
          {dia >= hoje && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                refazer({ ...config, folgas: folga ? config.folgas.filter((x) => x !== dia) : [...config.folgas, dia].sort() });
                onAbrir(null);
              }}
            >
              {folga ? "Voltar a estudar neste dia" : "Folga neste dia: levar tudo para os outros"}
            </button>
          )}
        </>
      )}
    </>
  );
}

function Uma({ a, voltar, crono, hoje, mudar, onAbrir, onMarcar }: Props & { a: Atividade; voltar?: string }) {
  const { prova, inicio } = crono.config;
  const [outro, setOutro] = useState(a.dia);
  const levar = (dia: string) => {
    mudar(mudarDia(crono, a.id, dia), `“${a.titulo}” foi para ${nomeDoDia(dia).toLowerCase()}.`);
    onAbrir(null);
  };
  const amanha = somarDias(maisTarde(hoje, a.dia), 1);
  return (
    <>
      <p className={styles.nota}>
        {nomeMaterial(a.tipo)}, {duracao(a.minutos)}
      </p>
      <h2 id="janela-titulo">{a.titulo}</h2>
      {a.detalhe && <p>{a.detalhe}</p>}
      {a.links.length > 0 && (
        <ul className={styles.janelaLinks}>
          {a.links.map((l) => (
            <li key={l.href}>
              <a href={l.href} {...(l.href.startsWith("http") ? { target: "_blank", rel: "noopener" } : {})}>
                {l.texto} →
              </a>
            </li>
          ))}
        </ul>
      )}
      <div className={styles.janelaAcoes}>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => onMarcar(a)}>
          {a.feito ? "Desmarcar" : "Marcar como feito"}
        </button>
        {a.dia !== hoje && hoje >= inicio && hoje < prova && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => levar(hoje)}>
            Trazer para hoje
          </button>
        )}
        {amanha < prova && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => levar(amanha)}>
            Um dia depois
          </button>
        )}
        <form
          className={styles.outroDia}
          onSubmit={(e) => {
            e.preventDefault();
            if (outro !== a.dia) levar(outro);
          }}
        >
          <label>
            Outro dia
            <input type="date" required value={outro} min={maisTarde(inicio, hoje)} max={somarDias(prova, -1)} onChange={(e) => setOutro(e.target.value)} />
          </label>
          <button type="submit" className="btn btn-ghost btn-sm" disabled={!outro || outro === a.dia}>
            Levar
          </button>
        </form>
        <button
          type="button"
          className={styles.tirar}
          onClick={() => {
            mudar(tirar(crono, a.id), `“${a.titulo}” saiu do cronograma.`);
            onAbrir(null);
          }}
        >
          Tirar do cronograma
        </button>
      </div>
      {voltar && (
        <button type="button" className={styles.linkBotao} onClick={() => onAbrir({ tipo: "dia", dia: voltar })}>
          ‹ Voltar ao dia
        </button>
      )}
    </>
  );
}
