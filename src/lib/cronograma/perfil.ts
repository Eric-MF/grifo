// O que o site já sabe da pessoa, resumido para o plano: as peças em que ela vai pior, os temas que mais valem estudar e
// as partes da peça que mais tiram pontos. As contas são as do diagnóstico de "Meu desempenho".
import type { Atividade as AtividadeDoTreino } from "@/lib/atividade";
import type { Evento } from "@/lib/erros";
import { diagnosticar } from "@/lib/estatisticas/diagnostico";
import { infoTema } from "@/lib/estatisticas/temas";
import type { Tentativa } from "@/lib/tentativas";
import { PERFIL_VAZIO } from "./plano";
import type { DadosCronograma, Perfil } from "./tipos";

export function perfilDe(d: DadosCronograma, tentativas: Tentativa[], eventos: Evento[], treino: AtividadeDoTreino): Perfil {
  const diag = diagnosticar(tentativas, eventos, d.diagnostico, d.totalExames);
  const porAssunto = new Map(diag.assuntos.map((a) => [a.id, a]));
  // o tema vale pelo assunto dele que mais precisa de estudo, com um pouco dos outros
  const temas = Object.fromEntries(
    d.temas.map((t) => {
      const ps = t.assuntos.map((a) => porAssunto.get(a.id)?.prioridade ?? 0).sort((a, b) => b - a);
      return [t.id, (ps[0] ?? 0) + 0.3 * ps.slice(1).reduce((s, x) => s + x, 0)];
    }),
  );

  // a fraqueza na peça: a nota da peça nos simulados dela e as respostas de "Peça e fundamento", puxadas para o meio
  const fraqueza: Record<string, number> = {};
  for (const p of d.pecas) {
    const notas = tentativas.filter((t) => d.exames.find((e) => e.id === t.exameId)?.peca === p.tipo).flatMap((t) => t.resultado.partes.filter((x) => x.parte === "peca").map((x) => (x.valor ? x.obtido / x.valor : 0)));
    let certo = 0;
    let n = 0;
    for (const dia of Object.values(treino.dias)) {
      const [a, e] = dia.p[p.tipo] ?? [0, 0];
      certo += a;
      n += a + e;
    }
    // cada simulado pesa por dez perguntas
    const pontos = certo + notas.reduce((s, x) => s + x * 10, 0);
    const peso = n + notas.length * 10;
    if (peso) fraqueza[p.tipo] = 1 - (pontos + 2.5) / (peso + 5);
  }

  const comPerda = diag.temas.filter((t) => t.perdido > 0.005 || t.treino[0] + t.treino[1] >= 3);
  const taxa = (t: (typeof comPerda)[number]) => t.perdido + (t.treino[0] + t.treino[1] ? t.treino[1] / (t.treino[0] + t.treino[1]) : 0) * 0.5;
  const piores = [...comPerda].sort((a, b) => taxa(b) - taxa(a)).map((t) => t.id);
  const partes = [...piores, ...PERFIL_VAZIO.partes.filter((p) => !piores.includes(p))];

  // o foco dito à pessoa: só o que o diagnóstico tem base para afirmar
  const fracos = diag.assuntos.filter((a) => a.n >= 3 && (a.taxa ?? 1) < 0.6).sort((a, b) => b.prioridade - a.prioridade);
  const foco = [...diag.temas.filter((t) => t.n >= 2 && t.pontos < 0.6).sort((a, b) => b.perdido - a.perdido).slice(0, 1).map((t) => infoTema(t.id).nome), ...fracos.slice(0, 2).map((a) => a.nome)];
  return { fraqueza, temas, partes, feitos: [...new Set(tentativas.map((t) => t.exameId))], foco };
}
