// Percorre os fluxos principais com dois usuários novos, num servidor já no ar.
// Uso: BASE_URL=… DATABASE_URL=… BETTER_AUTH_SECRET=… npm run test:e2e   (SHOTS=pasta salva capturas)
// Os dois últimos são os do servidor testado. Cria contas nesse banco: use um de teste.
import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import path from "node:path";
import pg from "pg";
import { chromium } from "playwright";

const base = process.env.BASE_URL ?? "http://localhost:3000";
const shots = process.env.SHOTS;
const run = Date.now().toString(36).slice(-6);
const { DATABASE_URL, BETTER_AUTH_SECRET } = process.env;
if (!DATABASE_URL || !BETTER_AUTH_SECRET) throw new Error("Informe DATABASE_URL e BETTER_AUTH_SECRET do servidor testado.");
const db = new pg.Client(DATABASE_URL);
await db.connect();
const browser = await chromium.launch();
const problems = [];

async function person(name) {
  const context = await browser.newContext({ baseURL: base, viewport: { width: 1280, height: 900 }, locale: "pt-BR" });
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  page.on("pageerror", (e) => problems.push(`${name}: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource/.test(m.text())) problems.push(`${name}: ${m.text()}`);
  });
  page.on("response", (r) => {
    if (r.url().startsWith(base) && r.status() >= 500) problems.push(`${name}: HTTP ${r.status()} ${r.url()}`);
  });
  return page;
}
const shot = (page, name) => shots && page.screenshot({ path: path.join(shots, `${name}.png`) });
const toast = (page, text) => page.getByText(text).first().waitFor();
async function step(name, fn) {
  const t = Date.now();
  try {
    await fn();
    console.log(`ok   ${name} (${Date.now() - t}ms)`);
  } catch (e) {
    console.log(`ERRO ${name}\n${e.message}`);
    await Promise.all([shot(ana, "falha-ana"), shot(bia, "falha-bia")]);
    process.exitCode = 1;
    await browser.close();
    process.exit();
  }
}
/** O Google é a única entrada e não aceita robôs: a conta e a sessão são criadas direto no banco. */
async function signUp(page, username) {
  const [id, token] = [randomUUID(), randomBytes(24).toString("base64url")];
  await db.query('insert into "user" (id, name, email, email_verified, username, display_username) values ($1, $2, $3, true, $2, $2)', [id, username, `${username}@example.com`]);
  await db.query("insert into account (id, account_id, provider_id, user_id) values ($1, $1, 'google', $2)", [randomUUID(), id]);
  await db.query("insert into session (id, token, user_id, expires_at) values ($1, $2, $3, now() + interval '1 day')", [randomUUID(), token, id]);
  const signature = createHmac("sha256", BETTER_AUTH_SECRET).update(token).digest("base64");
  const secure = base.startsWith("https:");
  await page.context().addCookies([
    { name: `${secure ? "__Secure-" : ""}better-auth.session_token`, value: encodeURIComponent(`${token}.${signature}`), url: base, httpOnly: true, secure, sameSite: "Lax" },
  ]);
  await page.goto("/");
  await page.getByRole("heading", { name: `Olá, ${username}` }).waitFor();
}

/** Escolhe em uma lista do site, que não é um <select> comum. */
async function choose(page, label, option) {
  await page.getByLabel(label, { exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

const [ana, bia] = [await person("ana"), await person("bia")];
const [anaName, biaName] = [`ana_${run}`, `bia_${run}`];
let game, reviewUrl, listUrl;

await step("visitante vê a página inicial e páginas privadas pedem login", async () => {
  await ana.goto("/");
  await ana.getByRole("heading", { name: /Registre os jogos/ }).waitFor();
  await shot(ana, "01-visitante");
  await ana.goto("/configuracoes");
  await ana.waitForURL("**/entrar");
  const api = await ana.request.get("/api/me");
  assert.equal(api.status(), 401);
});

await step("cadastro de duas contas", async () => {
  await Promise.all([signUp(ana, anaName), signUp(bia, biaName)]);
});

await step("busca e página do jogo", async () => {
  await ana.keyboard.press("/");
  await ana.getByRole("combobox").fill("hollow knight");
  await ana.getByRole("option").first().waitFor();
  await ana.keyboard.press("ArrowDown");
  await ana.keyboard.press("Enter");
  await ana.waitForURL("**/jogo/**");
  game = new URL(ana.url()).pathname;
  await ana.getByRole("button", { name: "Jogando", exact: true }).click();
  await ana.locator('button[aria-pressed="true"]', { hasText: "Jogando" }).waitFor();
});

await step("Ctrl K: páginas, pessoas e fechar", async () => {
  await ana.goto("/");
  await ana.waitForLoadState("networkidle");
  await ana.keyboard.press("Control+k");
  const search = ana.getByRole("combobox");
  await search.fill("diario");
  await ana.getByRole("option", { name: "Meu diário" }).click();
  await ana.waitForURL("**/diario");
  await ana.keyboard.press("Control+k");
  await search.fill(biaName);
  await ana.getByRole("option", { name: `@${biaName}` }).click();
  await ana.waitForURL(`**/u/${biaName}`);
  await ana.keyboard.press("Control+k");
  await search.waitFor();
  await ana.keyboard.press("Control+k");
  await search.waitFor({ state: "detached" });
});

await step("banner do perfil com a arte de um jogo", async () => {
  await ana.goto(`/u/${anaName}`);
  await ana.getByRole("button", { name: "Escolher banner" }).click();
  const dialog = ana.getByRole("dialog");
  await dialog.locator("li button").first().click();
  await dialog.getByRole("button", { name: "Usar como banner" }).click();
  await toast(ana, "Banner atualizado.");
  await ana.getByRole("button", { name: "Trocar banner" }).waitFor();
});

await step("menu de contexto: status, nota, curtir e favorito", async () => {
  await ana.goto("/jogos");
  // Pula "Em alta", que pode trazer o jogo já marcado no passo anterior.
  const poster = ana.locator("main section").last().locator('a[href^="/jogo/"]').first();
  await poster.waitFor();
  await ana.waitForLoadState("networkidle");
  await shot(ana, "02-jogos");
  await poster.click({ button: "right" });
  await ana.getByRole("menuitem", { name: "Definir status" }).hover();
  await ana.getByRole("menuitemcheckbox", { name: "Finalizado" }).waitFor();
  await ana.waitForTimeout(200);
  await shot(ana, "03-menu-contexto");
  await ana.getByRole("menuitemcheckbox", { name: "Finalizado" }).click();
  await toast(ana, /: finalizado\./);
  await poster.click({ button: "right" });
  await ana.getByRole("menuitem", { name: "Nota", exact: true }).hover();
  await ana.getByRole("menuitemcheckbox", { name: "★★★★½" }).click();
  await toast(ana, "Nota salva.");
  await poster.click({ button: "right" });
  await ana.getByRole("menuitemcheckbox", { name: "Curtir" }).click();
  await poster.click({ button: "right" });
  await ana.getByRole("menuitemcheckbox", { name: "Favorito no perfil" }).click();
  await toast(ana, /entrou nos favoritos/);
});

await step("review pelo diálogo de registro", async () => {
  await ana.goto(game);
  await ana.getByRole("button", { name: "Registrar ou avaliar" }).click();
  const dialog = ana.getByRole("dialog");
  await dialog.getByLabel("Review (opcional)").fill("Metroidvania impecável.\n\nO final me pegou de surpresa. <b>10/10</b>");
  const stars = dialog.getByRole("slider");
  const box = await stars.boundingBox();
  await stars.click({ position: { x: box.width * 0.85, y: box.height / 2 } });
  assert.equal(await stars.getAttribute("aria-valuenow"), "9");
  await shot(ana, "04-registro");
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await toast(ana, /registrado\./);
  const mine = ana.locator("article", { hasText: anaName });
  await mine.getByText("<b>10/10</b>").waitFor();
  await mine.locator('a[href^="/review/"]').first().click();
  await ana.waitForURL("**/review/**");
  reviewUrl = new URL(ana.url()).pathname;
});

await step("jogo só com nota entra em Todos, sem status", async () => {
  await ana.goto("/jogos?ordem=melhores");
  const link = ana.locator("main section").last().locator('a[href^="/jogo/"]').first();
  const url = await link.getAttribute("href");
  await ana.waitForLoadState("networkidle");
  await link.click({ button: "right" });
  await ana.getByRole("menuitem", { name: "Nota", exact: true }).hover();
  await ana.getByRole("menuitemcheckbox", { name: "★★★", exact: true }).click();
  await toast(ana, "Nota salva.");
  await ana.goto(`/u/${anaName}/jogos`);
  await ana.locator(`main a[href="${url}"]`).waitFor();
  await ana.getByRole("link", { name: "Todos 3" }).waitFor();
  await ana.goto(`/u/${anaName}/jogos?status=finalizado`);
  await ana.getByRole("link", { name: "Finalizado 1" }).waitFor();
  assert.equal(await ana.locator(`main a[href="${url}"]`).count(), 0);
});

await step("adicionar pela busca, com plataforma", async () => {
  await ana.goto("/");
  await ana.waitForLoadState("networkidle");
  await ana.keyboard.press("/");
  await ana.getByRole("combobox").fill("celeste");
  const row = ana.getByRole("listbox").locator("li", { hasText: "Celeste" }).first();
  await row.getByRole("button", { name: /^Adicionar/ }).click();
  await ana.getByRole("menuitemcheckbox", { name: "Finalizado" }).click();
  await toast(ana, /: finalizado\./);
  await row.click({ button: "right" });
  await ana.getByRole("menuitem", { name: "Plataforma em que joguei" }).hover();
  await ana.getByRole("menuitemcheckbox").filter({ hasNotText: "Curtir" }).filter({ hasNotText: "Favorito" }).first().click();
  await toast(ana, "Plataforma salva.");
});

await step("busca da página de jogos e da coleção enquanto digita", async () => {
  await ana.goto("/jogos");
  await ana.waitForLoadState("networkidle");
  await ana.getByRole("combobox", { name: "Buscar jogos" }).fill("celeste");
  await ana.getByRole("listbox").getByRole("option", { name: /Celeste/ }).first().click();
  await ana.waitForURL("**/jogo/celeste**");
  await ana.goto(`/u/${anaName}/jogos`);
  await ana.waitForLoadState("networkidle");
  await ana.getByRole("searchbox", { name: "Buscar nesta coleção" }).fill("celest");
  await ana.waitForURL("**/jogos?q=celest");
  await ana.locator(".poster-grid > li").nth(1).waitFor({ state: "detached" });
  assert.equal(await ana.locator(".poster-grid > li").count(), 1);
});

await step("console antigo, empresa e cor do jogo", async () => {
  await ana.goto("/jogos");
  await ana.waitForLoadState("networkidle");
  const plain = await ana.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await choose(ana, "Plataforma", "PlayStation 2");
  await ana.getByRole("heading", { name: "Jogos de PlayStation 2" }).waitFor();
  await ana.locator('main a[href^="/jogo/"]').first().click();
  await ana.waitForURL("**/jogo/**");
  await ana.waitForFunction((color) => getComputedStyle(document.body).backgroundColor !== color, plain);
  await ana.locator('main a[href^="/empresa/"]:visible').first().click();
  await ana.waitForURL("**/empresa/**");
  await ana.locator('main a[href^="/jogo/"]:visible').first().waitFor();
  assert.equal(await ana.evaluate(() => getComputedStyle(document.body).backgroundColor), plain);
});

await step("horas e notas pessoais", async () => {
  await ana.goto(game);
  await ana.getByRole("button", { name: "Horas, datas e notas" }).click();
  await ana.getByLabel("Horas jogadas").fill("42.5");
  await ana.getByLabel("Notas pessoais (só você vê)").fill("segredo-da-ana");
  await ana.getByRole("dialog").getByRole("button", { name: "Salvar" }).click();
  await toast(ana, "Alterações salvas.");
});

await step("criar lista privada, que outra pessoa não vê", async () => {
  await ana.goto("/listas/nova");
  await ana.getByLabel("Nome", { exact: true }).fill(`Jogos de chuva ${run}`);
  await choose(ana, "Quem pode ver", "Só eu");
  await ana.getByLabel("Lista numerada (ranking)").check();
  for (const name of ["hades", "celeste"]) {
    await ana.getByRole("combobox", { name: "Buscar jogo" }).fill(name);
    await ana.getByRole("listbox", { name: "Resultados" }).getByRole("option").first().click();
  }
  await ana.locator("main ol > li").nth(1).waitFor();
  await ana.locator("main ol > li").nth(1).getByRole("button", { name: /^Subir/ }).click();
  await ana.getByRole("button", { name: "Salvar lista" }).click();
  await ana.waitForURL(/\/lista\/\d+$/);
  listUrl = new URL(ana.url()).pathname;
  await bia.goto(listUrl);
  await bia.getByRole("heading", { name: "Página não encontrada" }).waitFor();
  await bia.goto(`/u/${anaName}/listas`);
  await bia.getByText("Nenhuma lista ainda.").waitFor();
});

await step("tornar a lista pública", async () => {
  await ana.goto(`${listUrl}/editar`);
  await choose(ana, "Quem pode ver", "Todo mundo");
  await ana.getByRole("button", { name: "Salvar lista" }).click();
  await ana.waitForURL(/\/lista\/\d+$/);
  await bia.goto(listUrl);
  await bia.getByRole("heading", { name: `Jogos de chuva ${run}` }).waitFor();
  await bia.getByRole("button", { name: /^Curtir/ }).click();
  await bia.getByRole("button", { name: "Descurtir (1)" }).waitFor();
  await bia.waitForLoadState("networkidle");
  await shot(bia, "05-lista");
  await bia.goto(`${listUrl}/editar`);
  await bia.getByRole("heading", { name: "Página não encontrada" }).waitFor();
});

await step("convite de amizade, notificação e aceite", async () => {
  await bia.goto(`/membros?q=${anaName}`);
  await bia.getByRole("button", { name: "Adicionar" }).click();
  await bia.getByRole("button", { name: "Cancelar convite" }).waitFor();
  await ana.goto("/notificacoes");
  // Durante o streaming o React guarda uma cópia oculta; no fim só pode restar uma.
  const invite = ana.getByText("quer ser seu amigo.");
  await invite.filter({ visible: true }).waitFor();
  await ana.waitForLoadState("networkidle");
  assert.equal(await invite.count(), 1);
  await ana.getByRole("button", { name: "Aceitar" }).click();
  await toast(ana, /agora são amigos/);
});

await step("feed do amigo, curtida e comentário", async () => {
  await bia.goto("/");
  await bia.getByRole("listitem").filter({ hasText: `${anaName} escreveu uma review de` }).waitFor();
  await bia.waitForLoadState("networkidle");
  await shot(bia, "06-inicio");
  await bia.goto(reviewUrl);
  await bia.getByRole("button", { name: /^Curtir/ }).click();
  await bia.getByRole("button", { name: "Descurtir (1)" }).waitFor();
  await bia.getByLabel("Seu comentário").fill("Concordo demais!");
  await bia.getByRole("button", { name: "Comentar" }).click();
  await bia.getByRole("listitem").getByText("Concordo demais!").waitFor();
  assert.equal((await bia.content()).includes("segredo-da-ana"), false);
  await ana.goto("/notificacoes");
  await ana.getByText("comentou em").filter({ visible: true }).waitFor();
  await ana.getByText("curtiu").first().waitFor();
  await shot(ana, "07-notificacoes");
});

await step("configurações: perfil e foto", async () => {
  await ana.goto("/configuracoes");
  await ana.getByLabel("Bio").fill("Jogo devagar e reclamo rápido.");
  await ana.getByLabel("Site").fill("https://example.com");
  await ana.getByRole("button", { name: "Salvar perfil" }).click();
  await toast(ana, "Perfil salvo.");
  await ana.locator('input[type="file"]').setInputFiles({
    name: "foto.png",
    mimeType: "image/png",
    buffer: await ana.screenshot(),
  });
  await toast(ana, "Foto atualizada.");
  const photo = await ana.locator('main img[src^="/api/avatar/"]').first().getAttribute("src");
  assert.equal((await ana.request.get(photo)).headers()["content-type"], "image/webp");
});

await step("perfil: ordem das seções, cor e nível", async () => {
  const profile = `/u/${anaName}`;
  const sections = (page) => page.locator("[data-section]").evaluateAll((all) => all.map((s) => s.dataset.section));
  const background = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await ana.goto(profile);
  await ana.waitForLoadState("networkidle");
  const [first, second, ...rest] = await sections(ana);
  const handle = ana.locator(`[data-section="${second}"] [data-grip]`);
  await handle.scrollIntoViewIfNeeded();
  const from = await handle.boundingBox();
  await ana.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await ana.mouse.down();
  const to = await ana.locator(`[data-section="${first}"]`).boundingBox();
  await ana.mouse.move(from.x + 40, to.y + 5, { steps: 6 });
  await ana.waitForTimeout(100);
  const saved = ana.waitForResponse((r) => r.request().method() === "POST");
  await ana.mouse.up();
  await saved;
  await ana.reload();
  await ana.waitForLoadState("networkidle");
  assert.deepEqual(await sections(ana), [second, first, ...rest]);
  const plain = await background(ana);
  await ana.getByRole("button", { name: "Cor do perfil" }).click();
  await ana.getByRole("button", { name: "Roxo" }).click();
  await ana.getByRole("button", { name: "Usar esta cor" }).click();
  await toast(ana, "Cor do perfil atualizada.");
  await bia.goto(profile);
  await bia.waitForFunction((color) => getComputedStyle(document.body).backgroundColor !== color, plain);
  await bia.waitForLoadState("networkidle");
  assert.deepEqual((await sections(bia))[0], second);
  assert.equal(await bia.locator("[data-grip]").count(), 0);
  await bia.getByRole("button", { name: /^Nível/ }).click();
  await bia.getByText(/^Faltam? .+ para/).waitFor();
});

await step("todas as abas do perfil, no computador e no celular", async () => {
  const profile = `/u/${anaName}`;
  const visits = [
    ...["", "/jogos", "/diario", "/reviews", "/listas", "/curtidas", "/amigos", "/conquistas", "/estatisticas"].map((tab) => [1280, profile + tab]),
    ...["/", "/jogos", game, `${game}/conquistas`, `${game}/ranking`, profile, `${profile}/diario`, `${profile}/estatisticas`, reviewUrl, listUrl, "/membros"].map((url) => [390, url]),
  ];
  // Quatro abas por vez, na mesma sessão.
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      const page = await bia.context().newPage();
      page.on("pageerror", (e) => problems.push(`${page.url()}: ${e.message}`));
      for (let visit = visits.shift(); visit; visit = visits.shift()) {
        const [width, url] = visit;
        await page.setViewportSize({ width, height: 860 });
        await page.goto(url);
        await page.getByRole("heading", { level: 1 }).first().waitFor();
        await page.waitForLoadState("networkidle");
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(overflow <= 0, `${url} passa ${overflow}px da largura em ${width}px`);
        await shot(page, `pagina-${width}${url.replaceAll("/", "-")}`);
      }
      await page.close();
    }),
  );
});

await step("tema claro continua após recarregar", async () => {
  await bia.goto(game);
  await bia.waitForLoadState("networkidle");
  await shot(bia, "10-jogo-escuro");
  await bia.getByRole("button", { name: "Usar tema claro" }).click();
  await bia.reload();
  await bia.getByRole("button", { name: "Usar tema escuro" }).waitFor();
  assert.equal(await bia.evaluate(() => document.documentElement.dataset.theme), "light");
  await bia.waitForLoadState("networkidle");
  await shot(bia, "11-jogo-claro");
});

await step("excluir review e sair da conta", async () => {
  await ana.goto(reviewUrl);
  await ana.getByRole("button", { name: "Opções da review" }).click();
  await ana.getByRole("menuitem", { name: "Excluir" }).click();
  await ana.getByRole("alertdialog").getByRole("button", { name: "Excluir" }).click();
  await ana.waitForURL("**/diario");
  await ana.getByRole("button", { name: "Menu da conta" }).click();
  await ana.getByRole("menuitem", { name: "Sair" }).click();
  await ana.getByRole("heading", { name: /Registre os jogos/ }).waitFor();
  await ana.goto("/configuracoes");
  await ana.waitForURL("**/entrar");
  await ana.getByRole("heading", { name: "Entrar" }).waitFor();
  assert.equal(await ana.locator('input[type="password"]').count(), 0);
  for (const path of ["sign-in/email", "sign-up/email", "sign-in/username"]) {
    const answer = await ana.request.post(`/api/auth/${path}`, { headers: { origin: base }, data: { email: `${anaName}@example.com`, username: anaName, name: anaName, password: "senha-de-teste-1" } });
    assert.equal(answer.status(), 404, path);
  }
});

await Promise.all([browser.close(), db.end()]);
if (problems.length) {
  console.log(`\nErros no navegador ou no servidor:\n${[...new Set(problems)].join("\n")}`);
  process.exitCode = 1;
} else console.log("\nTudo certo, sem erros no console.");
