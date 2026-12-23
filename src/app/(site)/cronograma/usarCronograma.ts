"use client";

// O cronograma da pessoa: lê do navegador depois de montar, marca o que o site já registrou e grava cada mudança. Sem um
// cronograma salvo, mostra um pronto (com os horários padrão), que só passa a valer quando ela começa.
import { useCallback, useEffect, useRef, useState } from "react";
import { lerAtividade } from "@/lib/atividade";
import { diaISO } from "@/lib/conquistas";
import { apagarCronograma, gravarCronograma, hojeISO, lerCronograma, marcarSozinho, type Registros } from "@/lib/cronograma/estado";
import { proximosExames, type ProximoExame } from "@/lib/cronograma/exames";
import { perfilDe } from "@/lib/cronograma/perfil";
import { CONFIG_PADRAO, folgasDoPeriodo, montar, recalcular, type Relato } from "@/lib/cronograma/plano";
import type { Config, Cronograma, DadosCronograma, Perfil } from "@/lib/cronograma/tipos";
import { lerEventos } from "@/lib/erros";
import { lerJSON } from "@/lib/storage";
import { listarTentativas, type Tentativa } from "@/lib/tentativas";

export interface EstadoCronograma {
  crono: Cronograma;
  /** false enquanto é só a sugestão */
  salvo: boolean;
  hoje: string;
  perfil: Perfil;
  proximos: ProximoExame[];
  tentativas: Tentativa[];
}

export function configInicial(d: DadosCronograma, hoje: string, prox: ProximoExame | undefined): Config {
  const prova = prox?.segundaFase ?? hoje;
  return { ...CONFIG_PADRAO, prova, exame: prox?.numero ?? null, inicio: hoje, pecas: d.pecas.map((p) => p.tipo), folgas: folgasDoPeriodo(hoje, prova) };
}

function ler(d: DadosCronograma): EstadoCronograma {
  const hoje = hojeISO();
  const tentativas = listarTentativas().filter((t) => t?.resultado?.partes);
  const treino = lerAtividade();
  const perfil = perfilDe(d, tentativas, lerEventos(), treino);
  // no dia da prova, a próxima ainda é ela
  const proximos = proximosExames(d.calendario, d.passados, hoje, 4);
  const guardado = lerCronograma();
  if (!guardado) return { crono: montar(d, configInicial(d, hoje, proximos.find((e) => e.segundaFase > hoje)), perfil, hoje), salvo: false, hoje, perfil, proximos, tentativas };
  const registros: Registros = {
    simulados: tentativas.map((t) => ({ exame: t.exameId, dia: diaISO(new Date(t.criadaEm)) })),
    treino,
    videos: lerJSON<Registros["videos"]>("grifo:videos:pagos", {}),
  };
  const crono = marcarSozinho(guardado, registros, hoje);
  if (crono !== guardado) gravarCronograma(crono);
  return { crono, salvo: true, hoje, perfil, proximos, tentativas };
}

export interface Aviso {
  texto: string;
  /** o cronograma de antes, para o "Desfazer" */
  antes?: Cronograma;
}

export function useCronograma(d: DadosCronograma) {
  const [estado, setEstado] = useState<EstadoCronograma | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const some = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const atualizar = () => setEstado(ler(d));
    atualizar();
    // ao voltar de um simulado ou do treino, o que foi feito já aparece marcado
    const aoVoltar = () => document.visibilityState === "visible" && atualizar();
    window.addEventListener("storage", atualizar);
    window.addEventListener("pageshow", atualizar);
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      window.removeEventListener("storage", atualizar);
      window.removeEventListener("pageshow", atualizar);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [d]);

  const avisar = useCallback((a: Aviso | null) => {
    if (some.current) clearTimeout(some.current);
    setAviso(a);
    if (a) some.current = setTimeout(() => setAviso(null), 12_000);
  }, []);

  /** Troca o cronograma, grava e, com `texto`, avisa com a opção de desfazer. */
  const mudar = useCallback(
    (novo: Cronograma, texto?: string) => {
      const antes = estado?.crono;
      const coube = gravarCronograma(novo);
      setEstado((e) => (e ? { ...e, crono: novo, salvo: true } : e));
      if (!coube) avisar({ texto: "O navegador está sem espaço, e a mudança não foi guardada." });
      else if (texto) avisar({ texto, antes });
    },
    [estado, avisar],
  );

  const refazer = useCallback(
    (config?: Config): Relato | null => {
      if (!estado) return null;
      const r = recalcular(d, estado.crono, estado.perfil, estado.hoje, config);
      const foco = estado.perfil.foco.length ? ` Primeiro, o que mais tira pontos seus: ${estado.perfil.foco.join(", ")}.` : "";
      const atrasadas = r.relato.atrasadas === 1 ? "1 atividade atrasada voltou para a fila." : `${r.relato.atrasadas} atividades atrasadas voltaram para a fila.`;
      mudar(r.crono, `Recalculado de hoje até a prova.${r.relato.atrasadas ? ` ${atrasadas}` : ""}${foco}`);
      return r.relato;
    },
    [d, estado, mudar],
  );

  const apagar = useCallback(() => {
    const antes = estado?.crono;
    apagarCronograma();
    setEstado(ler(d));
    avisar({ texto: "Cronograma apagado.", antes });
  }, [d, estado, avisar]);

  const desfazer = useCallback(() => {
    if (aviso?.antes) mudar(aviso.antes);
    avisar(null);
  }, [aviso, mudar, avisar]);

  return { estado, aviso, avisar, mudar, refazer, apagar, desfazer };
}
