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
import { applyMove } from "../src/engine/rules.ts";
import { dayNumber, judge, loadPosition, puzzleOfDay, solutions } from "../src/puzzle/puzzle.ts";
import { createRequire } from "node:module";

// Installé à part (npx playwright install chromium) : voir le README.
const { chromium } = createRequire(import.meta.url)("playwright");

const SHOTS = process.env.SHOTS;
const PORT = 8799;
const base = process.env.URL ?? `http://localhost:${PORT}`;
const data = await mkdtemp(join(tmpdir(), "morpion-"));
let server;

async function startServer() {
  server = spawn("node_modules/.bin/wrangler", ["dev", "--port", PORT, "--inspector-port", "0", "--var", "ADMIN_PASSWORD:secret-de-test", "--persist-to", data],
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
/** Identités des joueurs de test, à effacer du classement à la fin. */
const profiles = [];
const step = (text) => console.log("✓", text);

const browser = await chromium.launch();
try {
  if (!process.env.URL) await startServer();
  const problems = [];
  const device = async (options, tracked = false) => {
    const context = await browser.newContext({ locale: "fr-FR", ...options });
    context.setDefaultTimeout(15_000);
    // Les joueurs de test ne doivent pas fausser le suivi du site public.
    if (!tracked) await context.addInitScript(() => localStorage.setItem("morpion:sans-suivi", "oui"));
    const page = await context.newPage();
    page.on("pageerror", (e) => problems.push(String(e)));
    return page;
  };
  const shot = (page, name) => SHOTS && page.screenshot({ path: join(SHOTS, `${name}.png`) });
  const cell = (page, n) => page.locator(`[data-cell="${n}"]`);
  const settle = (page) => page.waitForTimeout(900);

  const anna = await device({ viewport: { width: 1280, height: 800 } });
  const boris = await device({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  await anna.goto(`${base}/amis`);
  await anna.getByLabel("Nom du groupe").fill("La famille");
  await anna.getByLabel("Votre pseudo").fill("Anna");
  await anna.getByRole("button", { name: "Créer le groupe" }).click();
  const group = await anna.locator(".big-code").innerText();
  await boris.goto(`${base}/amis/${group}`);
  await boris.getByLabel("Votre pseudo").fill("Boris");
  await boris.getByRole("button", { name: "Rejoindre le groupe" }).click();
  await boris.locator(".is-you", { hasText: "Boris" }).waitFor();
  step("création d'un groupe d'amis, rejoint avec son lien");

  for (const page of [anna, boris]) profiles.push(await page.evaluate(() => localStorage.getItem("morpion:profil")));
  await anna.goto(base);
  await anna.getByRole("button", { name: "Classements" }).click();
  await anna.getByText("Terminez une partie à distance").waitFor();
  step("le classement général est visible avant même de jouer");

  await anna.goto(base);
  await shot(anna, "1-accueil");
  await anna.getByRole("button", { name: "Créer une partie" }).click();
  await anna.getByLabel("Votre pseudo").fill("Anna");
  await anna.getByRole("button", { name: "Créer la partie" }).click();
  const code = await anna.locator(".big-code").innerText();
  await shot(anna, "2-invitation");

  await boris.goto(base);
  await boris.getByRole("button", { name: "Rejoindre une partie" }).click();
  await boris.getByLabel("Code d'invitation").fill(code.toLowerCase());
  await boris.getByRole("button", { name: "Continuer" }).click();
  await boris.getByRole("heading", { name: "Anna vous attend" }).waitFor();
  await boris.getByLabel("Votre pseudo").fill("Boris");
  await boris.getByRole("button", { name: "Rejoindre la partie" }).click();
  await Promise.all([anna, boris].map((p) => p.locator(".board").waitFor()));
  step(`création et arrivée du deuxième joueur avec le code ${code}`);

  const solo = await device({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await solo.addInitScript(() => {
    window.notes = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) { window.notes++; return start.apply(this, args); };
  });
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
  const notes = () => solo.evaluate(() => window.notes);
  const playAnywhere = async () => {
    await solo.getByText("À vous de jouer").waitFor();
    await solo.locator(".panel-you .slot[data-piece]").last().click();
    await solo.locator(".cell.is-target").first().click();
    await solo.getByText("Il réfléchit").waitFor();
  };
  assert.equal(await notes(), 0);
  await playAnywhere();
  assert.ok((await notes()) > 0);
  await solo.getByRole("button", { name: "Sons et vibrations" }).click();
  await solo.goto(base);
  await solo.getByRole("button", { name: "Jouer contre l'ordinateur" }).click();
  await solo.getByRole("button", { name: /^Facile/ }).click();
  await playAnywhere();
  assert.equal(await notes(), 0);
  step("les coups font du son, sauf en mode muet, qui reste mémorisé");
  await solo.goto(base);
  await solo.getByRole("button", { name: "Jouer contre l'ordinateur" }).click();
  await solo.getByText("4×4", { exact: true }).click();
  await shot(solo, "8b-niveaux");
  await solo.getByRole("button", { name: /^Difficile/ }).click();
  await playAnywhere();
  await solo.getByText("À vous de jouer").waitFor();
  step("4×4 contre l'ordinateur : il répond");
  await solo.context().close();
  step("contre l'ordinateur : il répond, et la partie survit au rechargement");

  const lone = await device({});
  await lone.route("**/assets/**", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html>" }));
  await lone.goto(`${base}/p/${code}`);
  await lone.getByRole("heading", { name: "Partie complète" }).waitFor();
  await lone.context().close();
  step("la page fonctionne même si tous les autres fichiers manquent");

  const pupil = await device({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });
  await pupil.goto(base);
  await pupil.getByRole("button", { name: "Tutoriel" }).click();
  const put = async (id, to) => {
    await pupil.locator(`[data-piece="${id}"]`).click();
    await cell(pupil, to).click();
  };
  const goOn = () => pupil.getByRole("button", { name: "Continuer" }).click();
  await put("0-2a", 4); await goOn();
  await put("0-3a", 1); await pupil.locator(".toast", { hasText: "case du centre" }).waitFor();
  await cell(pupil, 4).click(); await goOn();
  await put("0-2a", 1); await goOn();
  await put("0-3b", 8); await goOn();
  await put("0-3a", 8); await pupil.getByText("Perdu !").waitFor();
  await settle(pupil); await shot(pupil, "13-tutoriel"); await goOn();
  await put("0-3a", 8); await pupil.locator(".toast", { hasText: "réserve" }).waitFor();
  await cell(pupil, 1).click();
  await put("0-3b", 8);
  await pupil.getByText("Défi réussi : Bon élève").waitFor();
  await pupil.getByRole("button", { name: "Terminer" }).click();
  await shot(pupil, "14-accueil");
  await pupil.getByRole("button", { name: "Statistiques et défis" }).click();
  await pupil.getByText("1 sur 10").waitFor();
  assert.ok((await pupil.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
  if (SHOTS) await pupil.screenshot({ path: join(SHOTS, "15-stats.png"), fullPage: true });
  await pupil.context().close();
  step("tutoriel complet, défi enregistré dans les statistiques");

  const cleo = await device({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const dan = await device({ viewport: { width: 1280, height: 800 } });
  await cleo.goto(base);
  await cleo.getByRole("button", { name: "Créer une partie" }).click();
  await cleo.getByLabel("Votre pseudo").fill("Cléo");
  await cleo.getByText("4×4", { exact: true }).click();
  await shot(cleo, "19-choix-plateau");
  await cleo.getByRole("button", { name: "Créer la partie" }).click();
  await dan.goto(`${base}/p/${await cleo.locator(".big-code").innerText()}`);
  await dan.getByText("Plateau 4×4").waitFor();
  await dan.getByLabel("Votre pseudo").fill("Dan");
  await dan.getByRole("button", { name: "Rejoindre la partie" }).click();
  for (const page of [cleo, dan]) {
    await page.locator('[data-cell="15"]').waitFor();
    profiles.push(await page.evaluate(() => localStorage.getItem("morpion:profil")));
  }
  await Promise.race([cleo, dan].map((p) => p.getByText("À vous de jouer").waitFor()));
  const [lead, reply] = (await cleo.getByText("À vous de jouer").count()) ? [cleo, dan] : [dan, cleo];
  const putLarge = async (page, size, to) => {
    await page.getByText("À vous de jouer").waitFor();
    await page.locator(`.panel-you .slot-${size}`).click();
    await cell(page, to).click();
  };
  for (const [size, to, answerSize, answer] of [[4, 0, 1, 12], [4, 5, 2, 13], [3, 10, 3, 11]]) {
    await putLarge(lead, size, to);
    await putLarge(reply, answerSize, answer);
  }
  await lead.getByText("À vous de jouer").waitFor();
  for (const [page, sizes] of [[cleo, [[320, 568], [375, 667], [844, 390], [390, 844]]], [dan, [[768, 1024], [1280, 800]]]]) {
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await settle(page);
      await shot(page, `20-grand-${width}x${height}`);
      const excess = await page.evaluate(() => [
        document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]);
      assert.ok(Math.max(...excess) <= 0, `4×4 hors écran en ${width}x${height} : ${excess}`);
    }
  }
  await putLarge(lead, 4, 15);
  await lead.getByText("Quatre pions alignés.").waitFor();
  await reply.getByText("a gagné").waitFor();
  await cleo.context().close();
  await dan.context().close();
  step("partie en 4×4 : quatre tailles, quatre pions à aligner, tient sur tous les écrans");

  if (!process.env.URL) {
    const curious = await device({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, true);
    await curious.goto(`${base}/solo`);
    await curious.locator(".board").waitFor();
    await curious.goto(`${base}/avis`);
    await curious.getByLabel("4 sur 5, Très bien").check({ force: true });
    await curious.getByLabel(/Une idée/).fill("J'adore le 4×4 !");
    await shot(curious, "21-avis");
    await curious.getByRole("button", { name: "Envoyer mon avis" }).click();
    await curious.getByText("Votre avis a bien été envoyé").waitFor();
    const figures = async () => {
      await curious.goto(`${base}/createur`);
      await curious.getByLabel("Mot de passe").fill("secret-de-test");
      await curious.getByRole("button", { name: "Ouvrir" }).click();
      await curious.getByText("Joueurs aujourd'hui").waitFor();
      return curious.locator(".figures dd").first().innerText();
    };
    assert.equal(await figures(), "1");
    await curious.getByText("J'adore le 4×4 !").waitFor();
    if (SHOTS) await curious.screenshot({ path: join(SHOTS, "22-createur.png"), fullPage: true });
    await curious.goto(`${base}/confidentialite`);
    await curious.getByRole("button", { name: "Refuser la mesure" }).click();
    await curious.getByText("Elle est refusée").waitFor();
    await shot(curious, "23-confidentialite");
    assert.equal(await figures(), "0");
    await curious.context().close();
    step("suivi du créateur : compte les joueurs, reçoit les avis, respecte le refus");
  }
  const outsider = await device({ viewport: { width: 390, height: 844 } });
  await outsider.goto(`${base}/createur`);
  await outsider.getByLabel("Mot de passe").fill("au hasard");
  await outsider.getByRole("button", { name: "Ouvrir" }).click();
  await outsider.locator(".notice").waitFor();
  assert.equal(await outsider.getByText("Joueurs aujourd'hui").count(), 0);
  await outsider.context().close();
  step("le suivi reste fermé sans le mot de passe");

  const thinker = await device({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await thinker.goto(base);
  await thinker.getByRole("button", { name: /Énigme du jour/ }).click();
  await thinker.locator(".board").waitFor();
  await shot(thinker, "16-enigme");
  const puzzle = puzzleOfDay(dayNumber(new Date()));
  let puzzleGame = loadPosition(puzzle.position);
  for (let left = puzzle.moves; left > 0 && !puzzleGame.result; left--) {
    const move = solutions(puzzleGame, left)[0];
    await thinker.locator(`.game [data-piece="${move.pieceId}"]`).click();
    await cell(thinker, move.to).click();
    const verdict = judge(puzzleGame, move, left);
    puzzleGame = verdict.state;
    if (verdict.kind === "solved") break;
    puzzleGame = applyMove(puzzleGame, 1, verdict.reply).state;
    if (!puzzleGame.result) await thinker.getByText(left === 2 ? "Gagnez maintenant" : `Gagnez en ${left - 1} coups`).waitFor();
  }
  await thinker.getByText("Résolue !").waitFor();
  await thinker.getByRole("button", { name: "Accueil" }).click();
  await thinker.getByText("Résolue, à demain !").waitFor();
  await thinker.context().close();
  step("énigme du jour résolue et enregistrée");

  const late = await device({});
  await late.goto(`${base}/p/${code}`);
  await late.getByRole("heading", { name: "Partie complète" }).waitFor();
  step("un troisième joueur est refusé");

  const title = (page) => page.locator(".status-title");
  const annaStarts = (await title(anna).innerText()) === "À vous de jouer";
  const [first, second] = annaStarts ? [anna, boris] : [boris, anna];
  const [f, s] = annaStarts ? [0, 1] : [1, 0];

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

  await boris.getByRole("button", { name: "Envoyer une réaction" }).click();
  await shot(boris, "10-reactions");
  await boris.getByRole("button", { name: "👏" }).click();
  await Promise.all([anna.locator(".panel-them .bubble").waitFor(), boris.locator(".panel-you .bubble").waitFor()]);
  await shot(anna, "11-reaction-recue");
  step("une réaction s'affiche chez les deux joueurs");

  await place(first, `${f}-2a`, 7);
  await place(second, `${s}-1b`, 2);
  await settle(anna);
  await cell(first, 1).click();
  await shot(anna, "3-partie-ordinateur");
  await shot(boris, "4-partie-telephone");
  await cell(first, 6).click();
  await title(second).filter({ hasText: "Vous avez gagné !" }).waitFor();
  await title(first).filter({ hasText: "a gagné" }).waitFor();
  await second.locator(".confetti").waitFor();
  await second.waitForTimeout(1300);
  await shot(second, "12-confettis");
  assert.equal(await first.locator(".confetti").count(), 0);
  const names = second === anna ? ["Anna", "Boris"] : ["Boris", "Anna"];
  await second.getByText(`${names[0]} 1 – 0 ${names[1]}`).waitFor();
  await first.getByText(`${names[1]} 0 – 1 ${names[0]}`).waitFor();
  step("confettis pour le gagnant seulement, et score des deux côtés");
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

  const board = await anna.context().newPage();
  await board.setViewportSize({ width: 390, height: 844 });
  await board.goto(`${base}/amis/${group}`);
  const table = board.locator(".ranking tbody tr");
  await table.first().waitFor();
  assert.match((await table.first().innerText()).replace(/\s+/g, " "), new RegExp(`🥇 ?${names[0]}.* 6 2 0 0`));
  assert.match((await table.last().innerText()).replace(/\s+/g, " "), new RegExp(`${names[1]}.* 0 0 0 2`));
  await shot(board, "17-classement");
  await board.goto(`${base}/classement`);
  const mine = (await board.locator(".is-you").innerText()).replace(/\s+/g, " ");
  assert.match(mine, /Anna/);
  assert.match(mine, names[0] === "Anna" ? / 6 2 0 0/ : / 0 0 0 2/);
  await shot(board, "18-general");
  await board.goto(`${base}/amis/${group}`);
  await board.getByRole("button", { name: "Quitter le groupe" }).click();
  await board.getByRole("button", { name: "Quitter et effacer" }).click();
  await board.getByRole("heading", { name: "Classement entre amis" }).waitFor();
  step("le classement général classe d'office les joueurs");
  await board.close();
  step("les deux victoires comptent dans le classement du groupe");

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
  // Sur le site public, les joueurs de test ne doivent pas rester au classement.
  const cleaner = await browser.newPage();
  await cleaner.goto(base);
  for (const profile of profiles) {
    const status = await cleaner.evaluate(async (token) => (await fetch("/api/ranking/leave", {
      method: "POST", headers: { Authorization: `Bearer ${token}` },
    })).status, profile);
    assert.equal(status, 200);
  }
  await browser.close();
  await stopServer();
  await rm(data, { recursive: true, force: true });
}
