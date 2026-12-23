// Monta o plano de estudos até o dia da prova. Tudo puro: as mesmas entradas dão o mesmo plano.
//
// A ideia: uma fila de blocos (uma peça com a leitura, as questões, a escrita e as quatro discursivas do mesmo exame),
// posta nos dias conforme o tempo de cada um.
//   1ª passada: cada peça uma vez, na ordem do processo; sem tempo para todas, só as mais prováveis;
//   2ª passada: um tema (o que mais cai e a pessoa menos acerta) com mais uma peça, sorteada pela chance e pela fraqueza;
//   simulados com relógio: um por semana, no dia mais livre, depois do primeiro terço do plano;
//   reta final: os últimos seis dias só de revisão, e a véspera leve.
import { infoTema, type TemaPeca } from "@/lib/estatisticas/temas";
import { diaDaSemana, difDias, maisTarde, segundaDe, somarDias } from "./datas";
import type { Atividade, Config, Cronograma, DadosCronograma, ExameCrono, Link, Material, PecaCrono, Perfil } from "./tipos";

/** minutos de cada atividade */
export const TEMPO = { video: 15, lei: 25, questoes: 20, peca: 90, discursivas: 60, simulado: 300, revisao: 20, vespera: 40 } as const;
export const META_QUESTOES = 15;
/** Os dias antes da prova que são só de revisão (com o plano de pelo menos duas semanas). */
export const RETA_FINAL = 6;
/** O dia com este tempo recebe um simulado inteiro. */
export const DIA_DE_SIMULADO = 240;
/** A fração do plano antes do primeiro simulado com relógio. */
const ANTES_DO_SIMULADO = 1 / 3;
/** Até quantos itens adiante a fila é olhada para encher o resto de um dia. */
const JANELA = 14;
/** Quantas vezes o mesmo exame pode voltar, e quantos blocos a fila tem no máximo (o plano mais longo não chega lá). */
const CICLOS = 8;
const BLOCOS = 400;

export const CONFIG_PADRAO: Pick<Config, "minutos" | "materiais" | "folgas"> = {
  minutos: [120, 120, 120, 120, 120, 300, 0],
  materiais: { video: true, lei: true, peca: true, questoes: true, simulado: true, revisao: true },
  folgas: [],
};
const PARTES_PADRAO: TemaPeca[] = ["cabimento", "principal", "subsidiarias", "preliminares", "pedidos", "enderecamento", "prazo", "fechamento"];
export const PERFIL_VAZIO: Perfil = { fraqueza: {}, temas: {}, partes: PARTES_PADRAO, feitos: [], foco: [] };

type Item = Omit<Atividade, "dia">;
/** "Regime inicial" → "regime inicial"; "Tribunal do Júri" e "Lei de Drogas" são nomes e ficam como estão. */
const minusculo = (s: string) => (/ [A-ZÀ-Ý]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

export const nomeDoExame = (e: Pick<ExameCrono, "numeral">) => `${e.numeral} Exame`;
const pesoDaPeca = (p: PecaCrono, perfil: Perfil) => (p.chance + 0.01) * (0.5 + (perfil.fraqueza[p.tipo] ?? 0.5));

/** Quantos minutos a pessoa tem num dia. */
export const minutosDoDia = (c: Config, dia: string) => (c.folgas.includes(dia) ? 0 : (c.minutos[diaDaSemana(dia)] ?? 0));

/** Os exames na ordem de uso: primeiro os que a pessoa não fez, do mais recente ao mais antigo. */
function emOrdem(exames: ExameCrono[], perfil: Perfil): ExameCrono[] {
  const novos = exames.filter((e) => !perfil.feitos.includes(e.id));
  return [...novos, ...exames.filter((e) => perfil.feitos.includes(e.id))];
}

/** A fila de estudo, bloco a bloco. `usados`: os ids já feitos, fixos ou tirados pela pessoa. */
function* fila(d: DadosCronograma, c: Config, perfil: Perfil, usados: Set<string>, reservados: Set<string>, tempo: number, dividir: boolean): Generator<Item> {
  const pecas = d.pecas.filter((p) => c.pecas.includes(p.tipo));
  const porTipo = (tipo: string) => pecas.find((p) => p.tipo === tipo)!;
  const vezes = new Map<string, number>();
  const contador = new Map<string, number>();
  const novo = function* (it: Item) {
    if (usados.has(it.id)) return;
    usados.add(it.id);
    yield it;
  };
  const videos = [...d.videos.filter((v) => !v.peca), ...d.videos.filter((v) => v.peca)];
  const video = function* (peca?: string) {
    // o vídeo da própria peça; sem ele, o próximo geral
    const v = videos.find((x) => !usados.has(`video:${x.id}`) && x.peca && x.peca === peca) ?? videos.find((x) => !usados.has(`video:${x.id}`) && !x.peca);
    if (v) yield* novo({ id: `video:${v.id}`, tipo: "video", titulo: v.titulo, links: [{ texto: v.titulo, href: v.href }], minutos: v.minutos ?? TEMPO.video });
  };
  const questoes = function* (alvo: "parte" | "assunto", id: string, nome: string, peca?: string) {
    const chave = `q:${alvo}:${id}`;
    let n = (contador.get(chave) ?? 0) + 1;
    while (usados.has(`${chave}:${n}`)) n++;
    contador.set(chave, n);
    const titulo = `${META_QUESTOES} questões: ${minusculo(nome)}`;
    yield* novo({ id: `${chave}:${n}`, tipo: "questoes", titulo, links: [{ texto: titulo, href: `/treino/?${alvo}=${id}` }], minutos: TEMPO.questoes, meta: META_QUESTOES, ...(peca ? { peca } : {}) });
  };
  let iParte = 0;
  const proximaParte = () => perfil.partes[iParte++ % perfil.partes.length]!;

  // os exames de cada peça, sem os guardados para os simulados
  const doTipo = (tipo: string, ciclo: number) =>
    emOrdem(d.exames, perfil).filter((e) => e.peca === tipo && e.simulado && !(ciclo === 1 && reservados.has(e.id)) && !usados.has(idExame("peca", e.id, ciclo)) && !usados.has(idExame("sim", e.id, ciclo)));
  const escrever = function* (p: PecaCrono, ciclo: number) {
    const e = doTipo(p.tipo, ciclo)[0];
    if (!e) return;
    vezes.set(p.tipo, (vezes.get(p.tipo) ?? 0) + 1);
    const base = { tipo: "peca" as const, peca: p.tipo, exame: e.id, ...(ciclo > 1 ? { ciclo } : {}), links: [{ texto: `${p.nome} (${nomeDoExame(e)})`, href: e.simulado! }] };
    const detalhe = p.teses.length ? `Teses que mais aparecem nela: ${p.teses.slice(0, 3).map(minusculo).join(", ")}.` : undefined;
    const id = idExame("peca", e.id, ciclo);
    const titulo = `${p.nome} (${nomeDoExame(e)})`;
    if (dividir) {
      // dias curtos: a mesma peça em duas partes (o simulador guarda o rascunho)
      if (!usados.has(id)) {
        usados.add(id);
        yield* novo({ ...base, id: `${id}:a`, titulo: `${titulo}: esqueleto e teses`, detalhe, minutos: TEMPO.peca / 2 });
        yield* novo({ ...base, id: `${id}:b`, titulo: `${titulo}: escrever`, minutos: TEMPO.peca / 2 });
      }
    } else yield* novo({ ...base, id, titulo, detalhe, minutos: TEMPO.peca });
    const discursivas = (sufixo: string, nome: string, minutos: number, detalhe?: string): Item => ({
      ...base,
      id: idExame("disc", e.id, ciclo) + sufixo,
      tipo: "questoes",
      titulo: `${nome} do ${nomeDoExame(e)}`,
      links: [{ texto: `${nome} do ${nomeDoExame(e)}`, href: e.simulado! }],
      detalhe,
      minutos,
    });
    const fim = "No mesmo simulado da peça: ao terminar, peça a correção.";
    if (dividir) {
      yield* novo(discursivas(":a", "Discursivas 1 e 2", TEMPO.discursivas / 2));
      yield* novo(discursivas(":b", "Discursivas 3 e 4", TEMPO.discursivas / 2, fim));
    } else yield* novo(discursivas("", "As quatro discursivas", TEMPO.discursivas, fim));
  };
  const lei = function* (id: string, titulo: string, links: Link[], peca?: string) {
    yield* novo({ id, tipo: "lei", titulo, links, minutos: TEMPO.lei, ...(peca ? { peca } : {}) });
  };

  // 1ª passada: as peças que a pessoa ainda não estudou no plano, ou leu e não escreveu
  const custo = TEMPO.lei + TEMPO.questoes + TEMPO.peca + TEMPO.discursivas;
  const escrita = (tipo: string) => d.exames.some((e) => e.peca === tipo && (usados.has(idExame("peca", e.id)) || usados.has(idExame("sim", e.id))));
  let primeiras = pecas.filter((p) => !usados.has(`lei:peca:${p.tipo}`) || !escrita(p.tipo));
  const cabem = Math.max(1, Math.floor(tempo / custo));
  if (cabem < primeiras.length) {
    const melhores = [...primeiras].sort((a, b) => pesoDaPeca(b, perfil) - pesoDaPeca(a, perfil)).slice(0, cabem);
    primeiras = primeiras.filter((p) => melhores.includes(p));
  }
  for (const p of primeiras) {
    if (!usados.has(`lei:peca:${p.tipo}`)) {
      yield* video(p.tipo);
      yield* lei(`lei:peca:${p.tipo}`, p.nome, p.leituras, p.tipo);
      const parte = proximaParte();
      yield* questoes("parte", parte, infoTema(parte).nome, p.tipo);
    }
    if (!escrita(p.tipo)) yield* escrever(p, 1);
  }

  // 2ª passada em diante: um tema e mais uma peça
  const temas = [...d.temas].sort((a, b) => (perfil.temas[b.id] ?? 0) - (perfil.temas[a.id] ?? 0));
  let anterior = primeiras.at(-1)?.tipo ?? "";
  let ciclo = 1;
  // os temas dão a volta quando acabam (com o assunto seguinte de cada um); as peças, quando não há mais exame inédito
  for (let n = 0; n < BLOCOS; n++) {
    let com = pecas.filter((p) => doTipo(p.tipo, ciclo).length);
    if (!com.length && ciclo < CICLOS) {
      ciclo++;
      com = pecas.filter((p) => doTipo(p.tipo, ciclo).length);
    }
    yield* video();
    if (temas.length) {
      const t = temas[n % temas.length]!;
      const volta = Math.floor(n / temas.length);
      yield* lei(`lei:tema:${t.id}${volta ? `:${volta + 1}` : ""}`, volta ? `${t.nome} (releitura)` : t.nome, t.leituras);
      const a = t.assuntos[volta % t.assuntos.length]!;
      yield* questoes("assunto", a.id, a.nome);
    }
    if (n === 1) yield* lei("lei:raras", d.raras.titulo, d.raras.leituras);
    // a peça da vez: a de maior peso ainda pouco repetida, sem repetir a anterior
    const nota = (p: PecaCrono) => pesoDaPeca(p, perfil) / ((vezes.get(p.tipo) ?? 0) + 1);
    const vez = [...com].sort((a, b) => Number(a.tipo === anterior) - Number(b.tipo === anterior) || nota(b) - nota(a))[0];
    if (vez) {
      anterior = vez.tipo;
      yield* escrever(porTipo(vez.tipo), ciclo);
    }
    const parte = proximaParte();
    yield* questoes("parte", parte, infoTema(parte).nome);
  }
}

const idExame = (que: "peca" | "disc" | "sim", exame: string, ciclo = 1) => `${que}:${exame}${ciclo > 1 ? `:${ciclo}` : ""}`;

/** A fila da reta final: rever, e não aprender coisa nova. */
function* filaFinal(d: DadosCronograma, c: Config, perfil: Perfil): Generator<Item> {
  const pecas = d.pecas.filter((p) => c.pecas.includes(p.tipo)).sort((a, b) => pesoDaPeca(b, perfil) - pesoDaPeca(a, perfil));
  const parte = (id: TemaPeca): Item => {
    const titulo = `${META_QUESTOES} questões: ${minusculo(infoTema(id).nome)}`;
    return { id: `fim:q:${id}`, tipo: "questoes", titulo, links: [{ texto: titulo, href: `/treino/?parte=${id}` }], minutos: TEMPO.questoes, meta: META_QUESTOES };
  };
  const gabarito = (p: PecaCrono | undefined): Item[] => {
    const e = p && d.exames.find((x) => x.peca === p.tipo && x.prova);
    if (!p || !e) return [];
    return [{ id: `fim:peca:${p.tipo}`, tipo: "revisao", titulo: `Releia o gabarito: ${p.nome}`, links: [{ texto: `${p.nome} (${nomeDoExame(e)})`, href: e.prova! }, ...p.leituras], minutos: 30, peca: p.tipo }];
  };
  const v = d.videos.find((x) => !x.peca);
  if (v) yield { id: `fim:video:${v.id}`, tipo: "video", titulo: `Reveja: ${v.titulo}`, links: [{ texto: v.titulo, href: v.href }], minutos: v.minutos ?? TEMPO.video };
  yield { id: "fim:erros", tipo: "revisao", titulo: "Os artigos que você mais errou", links: [{ texto: "Os artigos que você mais errou", href: "/leis/minha-leitura/" }], minutos: 25 };
  const partes: TemaPeca[] = ["cabimento", "pedidos", "prazo", "subsidiarias", "fechamento", "preliminares"];
  for (let i = 0; i < Math.max(pecas.length, partes.length); i++) {
    yield* gabarito(pecas[i]);
    if (partes[i]) yield parte(partes[i]!);
    if (i === 1) yield { id: "fim:sumulas", tipo: "lei", titulo: "Súmulas do STF e do STJ", links: [{ texto: "Súmulas do STF", href: "/leis/sumulas/stf/" }, { texto: "Súmulas do STJ", href: "/leis/sumulas/stj/" }], minutos: 30 };
  }
}

export interface Contexto {
  hoje: string;
  perfil: Perfil;
  /** o que fica como está: o feito e o que a pessoa pôs num dia */
  ficam?: Atividade[];
  removidas?: string[];
}

/** As atividades de `hoje` (ou do início) até a véspera, sem mexer no que fica. */
export function gerar(d: DadosCronograma, c: Config, ctx: Contexto): Atividade[] {
  const ficam = ctx.ficam ?? [];
  const usados = new Set([...ficam.map((a) => a.id), ...(ctx.removidas ?? [])]);
  // a peça dividida em duas partes: com uma delas feita, a peça inteira conta como usada
  for (const id of [...usados]) if (/^(peca|disc):.*:[ab]$/.test(id)) usados.add(id.slice(0, -2));
  const de = maisTarde(ctx.hoje, c.inicio);
  const nDias = difDias(de, c.prova);
  if (nDias <= 0) return [];
  const total = difDias(c.inicio, c.prova);
  const quer = (m: Material) => c.materiais[m];

  const dias = Array.from({ length: nDias }, (_, i) => somarDias(de, i)).map((dia) => {
    const cheio = minutosDoDia(c, dia);
    const ocupado = ficam.filter((a) => a.dia === dia).reduce((s, a) => s + a.minutos, 0);
    return { dia, cheio, livre: Math.max(0, cheio - ocupado) };
  });
  const comFinal = total >= 14 ? RETA_FINAL : 1;
  const ehFinal = (dia: string) => difDias(dia, c.prova) <= comFinal;
  const estudo = dias.filter((x) => !ehFinal(x.dia) && x.livre >= 10);
  const semanas = new Map<string, typeof estudo>();
  for (const x of estudo) semanas.set(segundaDe(x.dia), [...(semanas.get(segundaDe(x.dia)) ?? []), x]);

  // os simulados: um por semana, no dia mais livre, do exame mais antigo ao mais recente
  const diasDeSimulado: string[] = [];
  if (quer("simulado"))
    for (const [seg, xs] of semanas) {
      if (ficam.some((a) => a.tipo === "simulado" && segundaDe(a.dia) === seg)) continue;
      const maior = xs.filter((x) => x.livre >= DIA_DE_SIMULADO && difDias(c.inicio, x.dia) >= total * ANTES_DO_SIMULADO).sort((a, b) => b.livre - a.livre)[0];
      if (maior) diasDeSimulado.push(maior.dia);
    }
  const paraSimulado = emOrdem(d.exames, ctx.perfil)
    .filter((e) => e.simulado && !["sim", "peca", "disc"].some((q) => usados.has(`${q}:${e.id}`)))
    .slice(0, diasDeSimulado.length)
    .sort((a, b) => a.numero - b.numero);
  const reservados = new Set(paraSimulado.map((e) => e.id));

  const livres = estudo.map((x) => x.cheio).sort((a, b) => a - b);
  const mediana = livres[Math.floor(livres.length / 2)] ?? 0;
  const tempo = estudo.reduce((s, x) => s + x.livre, 0) - diasDeSimulado.length * TEMPO.simulado;
  const gerador = fila(d, c, ctx.perfil, usados, reservados, tempo, mediana < TEMPO.peca);
  const espera: Item[] = [];
  const encher = () => {
    while (espera.length < JANELA) {
      const x = gerador.next();
      if (x.done) return;
      if (quer(x.value.tipo as Material)) espera.push(x.value);
    }
  };

  const saida: Atividade[] = [];
  for (const x of estudo) {
    const doDia: Item[] = [];
    let resto = x.livre;
    const iSim = diasDeSimulado.indexOf(x.dia);
    const sim = iSim >= 0 ? paraSimulado[iSim] : undefined;
    if (sim) {
      const p = d.pecas.find((q) => q.tipo === sim.peca);
      const titulo = `Simulado completo: ${nomeDoExame(sim)}`;
      doDia.push({ id: idExame("sim", sim.id), tipo: "simulado", titulo, links: [{ texto: titulo, href: sim.simulado! }], detalhe: "A peça e as quatro questões, com o relógio de 5 horas.", minutos: TEMPO.simulado, exame: sim.id, ...(p ? { peca: p.tipo } : {}) });
      resto -= TEMPO.simulado;
    }
    // no último dia de estudo da semana, a revisão tem o seu lugar garantido
    const seg = segundaDe(x.dia);
    const idRev = `rev:${seg}`;
    const rever = quer("revisao") && semanas.get(seg)!.filter((y) => !diasDeSimulado.includes(y.dia)).at(-1) === x && x.livre >= 50 && !usados.has(idRev);
    if (rever) resto -= TEMPO.revisao;
    const longo = x.cheio >= DIA_DE_SIMULADO;
    const limite = (it: Item) => {
      const n = (t: Item["tipo"], meta = false) => doDia.filter((y) => y.tipo === t && (!meta || y.meta)).length;
      if (it.tipo === "peca") return n("peca") < (longo ? 2 : 1);
      if (it.tipo === "lei") return n("lei") < (longo ? 3 : 2);
      if (it.meta) return n("questoes", true) < (longo ? 3 : 2);
      return true;
    };
    while (!sim && resto >= 5) {
      encher();
      if (!espera.length) break;
      // as discursivas esperam a peça do mesmo exame
      const pronta = (it: Item) =>
        !(it.id.startsWith("disc:") && espera.some((y) => y.tipo === "peca" && y.exame === it.exame && y.ciclo === it.ciclo)) && !(it.id.endsWith(":b") && espera.some((y) => y.id === `${it.id.slice(0, -1)}a`));
      // a atividade pode passar uns minutos do dia
      let i = espera.findIndex((it) => it.minutos <= resto + 10 && limite(it) && pronta(it));
      // nada cabe num dia ainda vazio: vai a primeira, que passa um pouco do tempo
      if (i < 0) {
        if (doDia.length) break;
        i = 0;
      }
      const [it] = espera.splice(i, 1);
      doDia.push(it!);
      resto -= it!.minutos;
    }
    if (rever) doDia.push({ id: idRev, tipo: "revisao", titulo: "Revisão da semana: o que você errou", links: [{ texto: "Os artigos que você errou", href: "/leis/minha-leitura/" }, { texto: "Os itens que faltaram", href: "/estatisticas/#desempenho" }], minutos: TEMPO.revisao });
    saida.push(...doDia.map((it) => ({ ...it, dia: x.dia })));
  }

  // a reta final: no máximo duas horas por dia
  const final = filaFinal(d, c, ctx.perfil);
  const esperaFinal = [...final].filter((it) => !usados.has(it.id) && quer(it.tipo as Material));
  const vespera = somarDias(c.prova, -1);
  for (const x of dias.filter((y) => ehFinal(y.dia))) {
    if (x.dia === vespera) {
      if (!usados.has("fim:vespera")) saida.push({ ...VESPERA(d, c), dia: x.dia });
      continue;
    }
    let resto = Math.min(x.livre, 120);
    while (resto >= 15) {
      const i = esperaFinal.findIndex((it) => it.minutos <= resto + 5);
      if (i < 0) break;
      const [it] = esperaFinal.splice(i, 1);
      saida.push({ ...it!, dia: x.dia });
      resto -= it!.minutos;
    }
  }
  return saida;
}

const VESPERA = (d: DadosCronograma, c: Config): Item => {
  const edital = d.calendario.find((e) => e.numero === c.exame && e.situacao === "edital")?.fonte;
  return {
    id: "fim:vespera",
    tipo: "revisao",
    titulo: "Véspera: documento, caneta e Vade Mecum separados",
    links: [...(edital ? [{ texto: "O que o edital deixa consultar", href: edital }] : []), { texto: "O local da prova, no site da FGV", href: "https://oab.fgv.br/" }],
    detalhe: "Só uma leitura leve. A prova é de caneta preta ou azul, de material transparente.",
    minutos: TEMPO.vespera,
  };
};

/** Natal e Ano-Novo entram como folga no plano novo (a pessoa tira se quiser). */
export function folgasDoPeriodo(inicio: string, prova: string): string[] {
  const anos = Array.from({ length: Number(prova.slice(0, 4)) - Number(inicio.slice(0, 4)) + 1 }, (_, i) => Number(inicio.slice(0, 4)) + i);
  return anos.flatMap((a) => [`${a}-01-01`, `${a}-12-25`]).filter((x) => x >= inicio && x < prova).sort();
}

/** O plano novo de quem ainda não tem um. */
export function montar(d: DadosCronograma, config: Config, perfil: Perfil, hoje: string): Cronograma {
  return { v: 1, config, atividades: gerar(d, config, { hoje, perfil }), removidas: [], calculadoEm: hoje };
}

export interface Relato {
  /** as atividades de dias passados que não tinham sido feitas */
  atrasadas: number;
  /** quantas atividades o plano tem daqui para a frente */
  daqui: number;
}

/**
 * Refaz o plano de hoje em diante: o feito e o que a pessoa fixou ficam; o atrasado volta para a fila, e a ordem segue o
 * diagnóstico de agora.
 */
export function recalcular(d: DadosCronograma, crono: Cronograma, perfil: Perfil, hoje: string, config: Config = crono.config): { crono: Cronograma; relato: Relato } {
  const atrasadas = crono.atividades.filter((a) => !a.feito && a.dia < hoje).length;
  const ficam = crono.atividades.flatMap((a): Atividade[] => {
    if (a.feito) return [a.feito < a.dia ? { ...a, dia: a.feito } : a];
    // a atividade escrita pela pessoa não se perde: a atrasada vem para hoje
    if (a.tipo === "livre") return [a.dia < hoje ? { ...a, dia: maisTarde(hoje, config.inicio) } : a];
    return a.fixa && a.dia >= hoje && a.dia < config.prova ? [a] : [];
  });
  const novas = gerar(d, config, { hoje, perfil, ficam, removidas: crono.removidas });
  return {
    crono: { ...crono, config, atividades: ordenar([...ficam, ...novas]), calculadoEm: hoje },
    relato: { atrasadas, daqui: novas.length },
  };
}

/** Por dia; no mesmo dia, a ordem em que entraram. */
export const ordenar = (as: Atividade[]) => as.map((a, i) => ({ a, i })).sort((x, y) => x.a.dia.localeCompare(y.a.dia) || x.i - y.i).map((x) => x.a);
