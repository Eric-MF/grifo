// Os três degraus do Fácil no navegador: em "Por dentro da peça" e nas "Questões discursivas", as alternativas vão de
// códigos diferentes (1) ao mesmo código (2) e ao mesmo artigo (3); sobe com 4 acertos nas últimas 5 e desce com 3 erros,
// tudo sem aviso: a tela só diz "Fácil".
// node tests/e2e/treino-facil.mjs [BASE]   (com CAPTURAS=<pasta>, guarda as telas)
import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://localhost:3000";
const falhas = [];
const checar = (ok, msg) => {
  if (!ok) falhas.push(msg);
};
const b = await chromium.launch();

/** A questão da tela, pelas props do React: o id, o degrau, as alternativas e a certa. */
const questao = (p) =>
  p.evaluate(() => {
    const el = document.querySelector("[data-alt]");
    let facil = null;
    for (let x = el[Object.keys(el).find((k) => k.startsWith("__reactFiber"))]; x; x = x.return) {
      const props = x.memoizedProps;
      if (props?.facil?.opcoes && !facil) facil = props.facil;
      if (props?.pergunta) return { id: props.pergunta.id, tipo: props.pergunta.categorias[0], degrau: props.pergunta.noFacil, opcoes: facil?.opcoes ?? null };
    }
  });
async function responder(p, certa) {
  await p.locator("[data-alt]").first().waitFor();
  const q = await questao(p);
  const alvo = q.opcoes.findIndex((o) => !!o.correta === certa);
  await p.locator("[data-alt]").nth(alvo).click();
  return q;
}
/** Depois do acerto, a próxima vem sozinha; depois do erro, pelo botão. */
async function proxima(p, q, certa) {
  if (!certa) await p.getByRole("button", { name: "Próxima pergunta" }).click();
  await p.waitForFunction(
    (id) => {
      const el = document.querySelector("[data-alt]");
      if (!el || el.disabled) return false;
      for (let x = el[Object.keys(el).find((k) => k.startsWith("__reactFiber"))]; x; x = x.return) if (x.memoizedProps?.pergunta) return x.memoizedProps.pergunta.id !== id;
      return false;
    },
    q.id,
    { timeout: 20000 },
  );
}
/** "Art. 14, inciso II — Código Penal" → { codigo: "Código Penal", artigo: "Art. 14" }; a súmula é o código e o artigo dela mesma. */
const partes = (t) => {
  const s = /súmula/i.exec(t);
  if (s) return { codigo: `súmula ${/STF|STJ|TSE/.exec(t)?.[0] ?? ""}`, artigo: t };
  return { codigo: t.split(" — ").at(-1), artigo: /^Art\. [^,—]+/.exec(t)?.[0].trim() ?? t };
};
const distintos = (xs) => new Set(xs).size;

for (const [tipo, nome, largura, tema] of [
  ["peca-detalhe", "Por dentro da peça", 1280, "light"],
  ["discursiva", "Questões discursivas", 390, "dark"],
]) {
  const ctx = await b.newContext({ viewport: { width: largura, height: 900 }, colorScheme: tema });
  const p = await ctx.newPage();
  const erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  await p.addInitScript(() => localStorage.setItem("grifo:cookies", JSON.stringify("nao")));
  await p.goto(`${BASE}/treino/`, { waitUntil: "networkidle" });
  await p.getByRole("button", { name: "Eu escolho" }).click();
  // só o tipo da vez: marca o dele antes, porque o último marcado não se desmarca
  const tipos = ["Peça e fundamento", "Por dentro da peça", "Questões discursivas", "Objetivas da 1ª fase"];
  const caixaDe = (n) => p.locator("fieldset label", { has: p.locator("span", { hasText: new RegExp(`^${n}$`) }) }).getByRole("checkbox");
  await caixaDe(nome).check();
  for (const n of tipos) if (n !== nome && (await caixaDe(n).count())) await caixaDe(n).uncheck();
  await p.getByRole("button", { name: /^Começar/ }).click();
  const degrau = async () => (await questao(p)).degrau;
  const semAviso = async (quando) => {
    const texto = await p.locator("main").innerText();
    checar(/nível fácil/i.test(texto) && !/fácil [123]|subiu para|desceu para|voltou para/i.test(texto), `${nome}: ${quando}, a tela denuncia o degrau do Fácil`);
  };
  const vistos = { 1: [], 2: [], 3: [] };
  for (const sub of [1, 2, 3]) {
    for (let i = 0; i < 4; i++) {
      await p.locator("[data-alt]").first().waitFor();
      checar((await degrau()) === sub, `${nome}: devia estar no Fácil ${sub}, está no ${await degrau()}`);
      if (i === 0 && process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/facil-${tipo}-${sub}.png`, fullPage: true });
      const q = await responder(p, true);
      checar(q.tipo === tipo, `${nome}: saiu uma questão de ${q.tipo}`);
      checar(q.opcoes?.length >= 3, `${nome}: ${q.id} com ${q.opcoes?.length} alternativas`);
      vistos[sub].push(q.opcoes.map((o) => o.texto));
      if (i === 3 && sub < 3) {
        await p.waitForTimeout(200);
        await semAviso(`ao subir para o Fácil ${sub + 1}`);
        if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/facil-${tipo}-sobe-${sub + 1}.png`, fullPage: true });
      }
      await proxima(p, q, true);
    }
  }
  // 1: cada alternativa de um código; 2: um código só, artigos diferentes; 3: um código só, com artigos repetidos quando há divisão
  for (const ops of vistos[1]) checar(distintos(ops.map((t) => partes(t).codigo)) === ops.length, `${nome}, Fácil 1 com código repetido: ${ops.join(" | ")}`);
  for (const ops of vistos[2]) checar(distintos(ops.map((t) => partes(t).codigo)) === 1 && distintos(ops.map((t) => partes(t).artigo)) === ops.length, `${nome}, Fácil 2: ${ops.join(" | ")}`);
  for (const ops of vistos[3]) checar(distintos(ops.map((t) => partes(t).codigo)) === 1, `${nome}, Fácil 3: ${ops.join(" | ")}`);
  if (process.env.CAPTURAS) console.log(nome, JSON.stringify(vistos, null, 1));
  // 3 erros nas últimas 5 descem um degrau, sem sair do Fácil
  for (let i = 0; i < 3; i++) await proxima(p, await responder(p, false), false);
  checar((await degrau()) === 2, `${nome}: com 3 erros, devia voltar ao Fácil 2, está no ${await degrau()}`);
  await semAviso("depois de descer");
  // ao recarregar, o degrau continua
  const guardado = await p.evaluate((t) => JSON.parse(localStorage.getItem("grifo:quiz:facil"))[t].sub, tipo);
  checar(guardado === 2, `${nome}: o degrau guardado é ${guardado}`);
  checar((await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) === 0, `${nome}: a página rola para o lado em ${largura} px`);
  checar(!erros.length, `${nome}: erros na página: ${erros.join(" | ")}`);
  await ctx.close();
}
await b.close();
if (falhas.length) {
  console.error(falhas.map((f) => `✗ ${f}`).join("\n"));
  process.exit(1);
}
console.log("treino-facil: ok (os três degraus, a subida e a descida sem aviso e o que fica guardado, nos dois tipos)");
