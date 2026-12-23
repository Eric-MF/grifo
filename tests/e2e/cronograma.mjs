// Confere a página do Cronograma em um site já servido: node tests/e2e/cronograma.mjs [BASE] [pasta para guardar a planilha]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, devices } from "playwright";

const BASE = process.argv[2] ?? "http://localhost:3000";
const PASTA = process.argv[3];
const falhas = [];
const erros = [];
const checar = (ok, msg) => {
  if (!ok) falhas.push(msg);
};
// o dia é fixo, para o teste valer também depois do 48º Exame
const HOJE = new Date("2026-12-22T10:00:00-03:00");

const b = await chromium.launch();
const abrir = async (opcoes) => {
  const ctx = await b.newContext({ timezoneId: "America/Sao_Paulo", locale: "pt-BR", acceptDownloads: true, ...opcoes });
  await ctx.clock.setFixedTime(HOJE);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => erros.push(e.message));
  return { ctx, p };
};
const guardado = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("grifo:cronograma")));

// ---------- 1. No computador: montar, marcar, mover, desfazer, folga, recalcular e baixar ----------
{
  const { ctx, p } = await abrir({ viewport: { width: 1280, height: 900 } });
  await p.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await p.getByRole("navigation").getByRole("link", { name: "Cronograma" }).first().click();
  await p.waitForURL(/\/cronograma\/$/);
  await p.getByRole("button", { name: "Começar este cronograma" }).waitFor();
  checar(/Faltam 68 dias para a 2ª fase do 48º Exame/.test(await p.locator("main").innerText()), "a contagem até o 48º Exame não está certa");
  checar((await guardado(p)) === null, "a sugestão foi gravada antes de a pessoa começar");

  // personalizar: um ritmo pronto muda a conta; sem tempo nenhum, não aplica
  const conta = p.locator("form p[role=status]");
  const antes = await conta.innerText();
  await p.getByRole("button", { name: /^Leve/ }).click();
  checar((await conta.innerText()) !== antes && /^6h/.test(await conta.innerText()), `o ritmo leve não mudou a conta: "${await conta.innerText()}"`);
  await p.getByRole("button", { name: /^Médio/ }).click();
  await p.getByRole("button", { name: "Começar este cronograma" }).click();
  const criado = await guardado(p);
  checar(criado?.atividades?.length > 100, "o cronograma criado não foi guardado");
  checar(criado.config.exame === 48 && criado.config.prova === "2027-02-28", "o cronograma não é o do 48º Exame");
  checar(!criado.atividades.some((a) => ["2026-12-25", "2027-01-01"].includes(a.dia)), "há estudo no Natal ou no Ano-Novo, que são folga por padrão");

  // cada vista mostra o seu, com o endereço próprio
  for (const [nome, hash] of [["Mês", "mes"], ["Colunas", "colunas"], ["Linha", "linha"], ["Lista", "lista"], ["Semana", "semana"]]) {
    await p.getByRole("group", { name: "Forma de ver o cronograma" }).getByRole("button", { name: nome, exact: true }).click();
    checar(new URL(p.url()).hash === `#${hash}`, `a vista ${nome} não foi para o endereço`);
    checar((await p.locator("section[aria-labelledby=vista-titulo], main").first().innerText()).length > 200, `a vista ${nome} está vazia`);
  }

  // todo link do cronograma é do site ou https
  const hrefs = criado.atividades.flatMap((a) => a.links.map((l) => l.href));
  checar(hrefs.every((h) => h.startsWith("/") || h.startsWith("https://")), "há link quebrado no cronograma");
  for (const alvo of [...new Set(hrefs.filter((h) => h.startsWith("/")).map((h) => h.split(/[?#]/)[0]))]) {
    const r = await p.request.get(`${BASE}${alvo}`);
    checar(r.ok(), `o link ${alvo} responde ${r.status()}`);
  }

  // marcar e desmarcar
  const primeira = criado.atividades.find((a) => a.dia === "2026-12-22");
  await p.getByRole("button", { name: `Marcar como feito: ${primeira.titulo}`, exact: true }).first().click();
  checar(!!(await guardado(p)).atividades.find((a) => a.id === primeira.id).feito, "marcar não guardou");

  // mudar de dia pelo "…" e desfazer
  const segunda = criado.atividades.filter((a) => a.dia === "2026-12-22")[1];
  await p.getByRole("button", { name: `Opções: ${segunda.titulo}`, exact: true }).first().click();
  await p.getByRole("button", { name: "Um dia depois" }).click();
  checar((await guardado(p)).atividades.find((a) => a.id === segunda.id).dia === "2026-12-23", "a atividade não foi para o dia seguinte");
  await p.getByRole("button", { name: "Desfazer" }).click();
  checar((await guardado(p)).atividades.find((a) => a.id === segunda.id).dia === "2026-12-22", "desfazer não trouxe a atividade de volta");

  // uma atividade da pessoa, e a folga que leva o dia para os outros
  await p.getByRole("button", { name: "Acrescentar ou mudar 23 de dezembro" }).click();
  await p.getByLabel("O quê").fill("Grupo de estudo");
  await p.getByLabel("Link (se houver)").fill("exemplo.com/sala");
  await p.getByRole("button", { name: "Acrescentar", exact: true }).click();
  const minha = (await guardado(p)).atividades.find((a) => a.titulo === "Grupo de estudo");
  checar(minha?.dia === "2026-12-23" && minha.links[0]?.href.startsWith("https://exemplo.com/sala"), "a atividade da pessoa não entrou no dia, com o link");
  await p.keyboard.press("Escape");
  await p.getByRole("button", { name: "Acrescentar ou mudar 24 de dezembro" }).click();
  await p.getByRole("button", { name: /^Folga neste dia/ }).click();
  const comFolga = await guardado(p);
  checar(comFolga.config.folgas.includes("2026-12-24") && !comFolga.atividades.some((a) => a.dia === "2026-12-24"), "a folga não esvaziou o dia");
  checar(!!comFolga.atividades.find((a) => a.id === primeira.id)?.feito, "o recálculo da folga perdeu o que já estava feito");

  // cinco dias depois, sem estudar: o atraso aparece e o recalcular o encaixa
  await ctx.clock.setFixedTime(new Date("2026-12-28T10:00:00-03:00"));
  await p.reload({ waitUntil: "networkidle" });
  await p.getByText(/para trás$/).waitFor();
  await p.getByRole("button", { name: "Recalcular o que estudar" }).click();
  await p.getByText(/voltaram para a fila/).waitFor();
  const refeito = await guardado(p);
  checar(!refeito.atividades.some((a) => !a.feito && a.dia < "2026-12-28"), "depois de recalcular, ainda há atividade para trás");
  checar(refeito.atividades.some((a) => a.titulo === "Grupo de estudo"), "o recálculo perdeu a atividade da pessoa");

  // o filtro por peça e por material
  await p.getByRole("group", { name: "Mostrar só um material" }).getByRole("button", { name: "Peça" }).click();
  await p.getByRole("button", { name: "Mostrar tudo" }).click();

  // a planilha
  const [baixado] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "Baixar planilha" }).click()]);
  checar(baixado.suggestedFilename() === "Grifo_Cronograma_OAB_2Fase_Penal_2026-12-28.xlsx", `nome da planilha: ${baixado.suggestedFilename()}`);
  const bytes = readFileSync(await baixado.path());
  checar(bytes.subarray(0, 2).toString() === "PK" && bytes.includes("xl/worksheets/sheet7.xml") && bytes.includes("xl/media/"), "a planilha baixada não está inteira");
  if (PASTA) await baixado.saveAs(join(PASTA, baixado.suggestedFilename()));
  await p.getByText("Planilha baixada").waitFor();

  // apagar pede confirmação
  await p.getByRole("button", { name: "Personalizar" }).click();
  await p.getByRole("button", { name: "Apagar o cronograma" }).click();
  checar((await guardado(p)) !== null, "apagou sem confirmar");
  await p.getByRole("button", { name: "Apagar mesmo?" }).click();
  checar((await guardado(p)) === null, "apagar não tirou o cronograma do navegador");
  await ctx.close();
}

// ---------- 2. No celular: monta com o toque, e nenhuma vista passa da largura ----------
{
  const { ctx, p } = await abrir({ ...devices["Pixel 7"], viewport: { width: 360, height: 780 } });
  await p.goto(`${BASE}/cronograma/`, { waitUntil: "networkidle" });
  await p.getByRole("button", { name: "Começar este cronograma" }).tap();
  for (const v of ["Semana", "Mês", "Colunas", "Linha", "Lista"]) {
    await p.getByRole("group", { name: "Forma de ver o cronograma" }).getByRole("button", { name: v, exact: true }).tap();
    const sobra = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    checar(sobra <= 0, `a vista ${v} passa ${sobra}px da largura do celular`);
  }
  // a data do exame mudou no site depois de o plano ser montado
  await p.evaluate(() => {
    const c = JSON.parse(localStorage.getItem("grifo:cronograma"));
    c.config.prova = "2027-02-21";
    localStorage.setItem("grifo:cronograma", JSON.stringify(c));
  });
  await p.reload({ waitUntil: "networkidle" });
  await p.getByText(/A data mudou: a 2ª fase do 48º Exame agora é em 28 de fevereiro de 2027/).waitFor();
  if (PASTA) await p.screenshot({ path: join(PASTA, "data-nova.png") });
  await p.getByRole("button", { name: "Ajustar o cronograma" }).tap();
  checar((await guardado(p)).config.prova === "2027-02-28", "ajustar não levou o plano para a data nova");
  checar((await p.getByText(/A data mudou/).count()) === 0, "o aviso da data nova não sumiu depois do ajuste");
  await ctx.close();
}

await b.close();
checar(erros.length === 0, `erros na página: ${erros.join(" | ")}`);
if (falhas.length) {
  console.error(`cronograma: ${falhas.length} falha(s)\n- ${falhas.join("\n- ")}`);
  process.exit(1);
}
console.log("cronograma: ok");
