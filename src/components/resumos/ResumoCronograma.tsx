"use client";

// O resumo do "Cronograma" no cabeçalho: quantos dias faltam para a prova, o que estudar hoje (cada atividade abre o
// seu material) e quanto do plano já foi feito. Sem cronograma ainda, a data do próximo exame e o convite para montar um.
import Link from "next/link";
import { useMemo } from "react";
import conteudo from "@/content/generated/cronograma.json";
import { diaMes, difDias, duracao, porExtenso } from "@/lib/cronograma/datas";
import { hojeISO, lerCronograma } from "@/lib/cronograma/estado";
import { avaliar } from "@/lib/cronograma/resumo";
import type { PropsResumo } from "../LinkComResumo";
import styles from "../ResumoDesempenho.module.css";
import { plural } from "./comum";

function ler() {
  const hoje = hojeISO();
  const crono = lerCronograma();
  return { hoje, crono, a: crono && avaliar(crono, hoje), exame: conteudo.exames.find((e) => e.segunda_fase >= hoje) };
}

export default function ResumoCronograma({ onSair }: PropsResumo) {
  const { hoje, crono, a, exame } = useMemo(() => ler(), []);
  if (!crono || !a)
    return (
      <div className={styles.corpo}>
        <p className={styles.titulo}>
          Cronograma <span>até o dia da prova</span>
        </p>
        {exame && (
          <Link className={styles.destaque} href="/cronograma/" onClick={onSair}>
            <b>{difDias(hoje, exame.segunda_fase) === 0 ? "A prova é hoje" : `Faltam ${plural(difDias(hoje, exame.segunda_fase), "dia", "dias")}`}</b>
            <span>
              2ª fase do {exame.numero}º Exame: {porExtenso(exame.segunda_fase)}
            </span>
            <small>Montar o meu cronograma →</small>
          </Link>
        )}
        <p className={styles.texto}>Diga quanto tempo você tem em cada dia, e o plano sai pronto: vídeos, Vade Mecum, peças, questões e simulados.</p>
      </div>
    );
  const { prova, exame: numero } = crono.config;
  const faltam = difDias(hoje, prova);
  const abertas = crono.atividades.filter((x) => !x.feito && x.dia >= hoje);
  const dia = abertas[0]?.dia;
  const lista = abertas.filter((x) => x.dia === dia);
  return (
    <div className={styles.corpo}>
      <p className={styles.titulo}>
        Cronograma <span>{numero ? `${numero}º Exame, ${diaMes(prova)}` : `prova em ${diaMes(prova)}`}</span>
      </p>
      <div className={styles.numeros}>
        <div>
          <b>{Math.max(0, faltam)}</b>
          <small>{faltam === 1 ? "dia" : "dias"} até a prova</small>
        </div>
        <div>
          <b>{Math.round(a.fracao * 100)}%</b>
          <small>do plano feito</small>
        </div>
        <div>
          <b>{a.atrasadas}</b>
          <small>{a.atrasadas === 1 ? "atividade atrasada" : "atividades atrasadas"}</small>
        </div>
      </div>
      {dia && (
        <div className={styles.bloco}>
          <span className={styles.rotulo}>{dia === hoje ? "Para hoje" : `Próximo dia de estudo, ${diaMes(dia)}`}</span>
          <ul className={styles.lista}>
            {lista.slice(0, 4).map((x) => (
              <li key={x.id}>
                <Link href={x.links[0]?.href ?? "/cronograma/"} onClick={onSair} {...(x.links[0]?.href.startsWith("http") ? { target: "_blank", rel: "noopener" } : {})}>
                  <span>{x.titulo}</span>
                  <small>{duracao(x.minutos)}</small>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className={styles.acoes}>
        <Link href="/cronograma/" onClick={onSair}>
          Abrir o cronograma →
        </Link>
      </p>
    </div>
  );
}
