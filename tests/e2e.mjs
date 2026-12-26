/**
 * Deux vrais navigateurs isolés jouent l'un contre l'autre sur un vrai serveur.
 * Usage : npm run e2e            (serveur local)
 *         URL=https://… npm run e2e   (application en ligne)
 */
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

// Installé à part (npx playwright install chromium) : voir le README.
const { chromium } = createRequire(import.meta.url)("playwright");

const SHOTS = process.env.SHOTS;
const PORT = 8799;
const base = process.env.URL ?? `http://localhost:${PORT}`;
const data = await mkdtemp(join(tmpdir(), "morpion-"));
let server;

async function startServer() {
  server = spawn("node_modules/.bin/wrangler", ["dev", "--port", PORT, "--inspector-port", "0", "--persist-to", data],
    { stdio: "ignore", detached: true });
  for (let i = 0; i < 150; i++) {
    if (await fetch(base).then((r) => r.ok, () => false)) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("le serveur local n'a pas démarré");
}
async function stopServer() {
  if (!server) return;
  const done = new Promise((r) => server.once("exit", r));
  process.kill(-server.pid, "SIGTERM");
  await done;
  server = null;
}
const step = (text) => console.log("✓", text);

const browser = await chromium.launch();
try {
  if (!process.env.URL) await startServer();
  const problems = [];
  const device = async (options) => {
    const context = await browser.newContext({ locale: "fr-FR", ...options });
    context.setDefaultTimeout(15_000);
    const page = await context.newPage();
    page.on("pageerror", (e) => problems.push(String(e)));
    return page;
  };
  const shot = (page, name) => SHOTS && page.screenshot({ path: join(SHOTS, `${name}.png`) });
  const settle = (page) => page.waitForTimeout(900);

  const anna = await device({ viewport: { width: 1280, height: 800 } });
  const boris = await device({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  await anna.goto(base);
  await shot(anna, "1-accueil");
  await anna.getByRole("button", { name: "Créer une partie" }).click();
  await anna.getByLabel("Votre prénom ou pseudo").fill("Anna");
  await anna.getByRole("button", { name: "Créer la partie" }).click();
  const code = await anna.locator(".big-code").innerText();
  await shot(anna, "2-invitation");

  await boris.goto(base);
  await boris.getByRole("button", { name: "Rejoindre une partie" }).click();
  await boris.getByLabel("Code d'invitation").fill(code.toLowerCase());
  await boris.getByRole("button", { name: "Continuer" }).click();
  await boris.getByRole("heading", { name: "Anna vous attend" }).waitFor();
  await boris.getByLabel("Votre prénom ou pseudo").fill("Boris");
  await boris.getByRole("button", { name: "Rejoindre la partie" }).click();
  await Promise.all([anna, boris].map((p) => p.locator(".board").waitFor()));
  step(`création et arrivée du deuxième joueur avec le code ${code}`);

  const solo = await device({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await solo.goto(base);
  await solo.getByRole("button", { name: "Jouer contre l'ordinateur" }).click();
  await shot(solo, "8-niveaux");
  await solo.getByRole("button", { name: /^Difficile/ }).click();
  const placed = (page, seat) => page.locator(`.board .standing[data-piece^="${seat}-"]`);
  await solo.getByText("À vous de jouer").waitFor();
  const before = await placed(solo, 1).count();
  await solo.locator('.reserve [data-piece="0-3a"]').click();
  await solo.locator(".cell.is-target").last().click();
  await solo.getByText("Il réfléchit").waitFor();
  await solo.getByText("À vous de jouer").waitFor();
  assert.ok((await solo.locator(".panel-them .slot[data-piece]").count()) < 6 - before);
  await solo.reload();
  await placed(solo, 0).first().waitFor();
  await shot(solo, "9-solo");
  await solo.context().close();
  step("contre l'ordinateur : il répond, et la partie survit au rechargement");

  const unlucky = await device({});
  let misses = 0;
  await unlucky.route("**/assets/index*.js", (route) =>
    misses++ < 2 ? route.fulfill({ contentType: "text/html", body: "<!doctype html>" }) : route.continue());
  await unlucky.goto(`${base}/p/${code}`);
  await unlucky.getByRole("heading", { name: "Partie complète" }).waitFor();
  assert.equal(misses, 3);
  await unlucky.waitForFunction(() => location.hash === "");
  await unlucky.context().close();
  step("un fichier manquant pendant une mise en ligne : la page se recharge seule");

  const late = await device({});
  await late.goto(`${base}/p/${code}`);
  await late.getByRole("heading", { name: "Partie complète" }).waitFor();
  step("un troisième joueur est refusé");

  const title = (page) => page.locator(".status-title");
  const annaStarts = (await title(anna).innerText()) === "À vous de jouer";
  const [first, second] = annaStarts ? [anna, boris] : [boris, anna];
  const [f, s] = annaStarts ? [0, 1] : [1, 0];

  const cell = (page, n) => page.locator(`[data-cell="${n}"]`);
  const sees = (page, n, id) => page.locator(`[data-cell="${n}"] [data-piece="${id}"]`).waitFor();
  const other = (page) => (page === anna ? boris : anna);
  async function place(page, id, to) {
    await page.locator(`.reserve [data-piece="${id}"]`).click();
    await cell(page, to).click();
    await Promise.all([sees(page, to, id), sees(other(page), to, id)]);
  }

  assert.equal(await second.locator(".panel-you .slot:enabled").count(), 0);
  await cell(second, 4).click();
  await second.getByText("Ce n'est pas votre tour.").waitFor();
  step("impossible de jouer pendant le tour adverse");

  await place(first, `${f}-1a`, 8);
  await place(second, `${s}-2a`, 1);
  await first.locator(`.reserve [data-piece="${f}-1b"]`).click();
  await cell(first, 1).click();
  await first.locator(".toast", { hasText: "strictement plus grand" }).waitFor();
  await first.locator(`.reserve [data-piece="${f}-1b"]`).click();
  step("un petit pion ne recouvre pas un moyen");

  await place(first, `${f}-3a`, 1);
  assert.equal(await second.locator(`.board .standing[data-piece="${s}-2a"]`).count(), 0);
  await place(second, `${s}-1a`, 0);
  step("un grand pion recouvre un moyen, visible des deux côtés");

  await boris.reload();
  await sees(boris, 1, `${f}-3a`);
  step("rechargement de la page : la partie est retrouvée");

  if (!process.env.URL) {
    await stopServer();
    await Promise.all([anna, boris].map((p) => p.getByText("Connexion perdue").waitFor()));
    await startServer();
    await Promise.all([anna, boris].map((p) => p.getByText("Connexion perdue").waitFor({ state: "detached", timeout: 20_000 })));
    await sees(anna, 1, `${f}-3a`);
    step("arrêt puis redémarrage du serveur : reconnexion automatique, partie conservée");
  }

  await place(first, `${f}-2a`, 7);
  await place(second, `${s}-1b`, 2);
  await settle(anna);
  await cell(first, 1).click();
  await shot(anna, "3-partie-ordinateur");
  await shot(boris, "4-partie-telephone");
  await cell(first, 6).click();
  await title(second).filter({ hasText: "Vous avez gagné !" }).waitFor();
  await title(first).filter({ hasText: "a gagné" }).waitFor();
  assert.match(await first.locator(".status-detail").innerText(), /dévoilé la ligne/);
  assert.deepEqual(await first.locator(".is-winning").evaluateAll((all) => all.map((e) => e.dataset.cell)), ["0", "1", "2"]);
  await settle(anna);
  await shot(anna, "5-devoilement-ordinateur");
  await shot(boris, "6-devoilement-telephone");
  step("dévoilement : l'adversaire gagne alors que le coup visait la ligne 6-7-8");

  await first.getByRole("button", { name: "Revanche" }).click();
  await second.getByRole("button", { name: "Accepter la revanche" }).click();
  await title(second).filter({ hasText: "À vous de jouer" }).waitFor();
  step("revanche : l'autre joueur commence");

  await place(second, `${s}-3a`, 0);
  await place(first, `${f}-3a`, 3);
  await place(second, `${s}-3b`, 4);
  await place(first, `${f}-3b`, 5);
  await place(second, `${s}-1a`, 8);
  await title(second).filter({ hasText: "Vous avez gagné !" }).waitFor();
  await first.getByText("Trois pions alignés.").waitFor();
  step("victoire classique en diagonale");

  await second.context().close();
  await first.getByText("déconnecté").waitFor();
  step("la déconnexion de l'adversaire est signalée");

  for (const [width, height] of [[320, 568], [375, 667], [844, 390], [768, 1024]]) {
    await first.setViewportSize({ width, height });
    await settle(first);
    await shot(first, `7-${width}x${height}`);
    const overflow = await first.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const hidden = await first.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    assert.ok(hidden <= 0, `contenu hors écran en ${width}x${height} : ${hidden}px`);
    assert.ok(overflow <= 0, `débordement horizontal à ${width}px`);
  }
  assert.deepEqual(problems, []);
  step("aucun débordement sur petit écran, aucune erreur JavaScript");
} finally {
  await browser.close();
  await stopServer();
  await rm(data, { recursive: true, force: true });
}
