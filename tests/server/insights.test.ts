import { env, runInDurableObject, SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { InsightsView } from "../../src/shared/insights.ts";
import { parisTime, type Insights } from "../../src/worker/insights.ts";

const BASE = "https://morpion.test";
const PASSWORD = "mot-de-passe-été";
const newToken = () => crypto.randomUUID().replaceAll("-", "");
const post = (path: string, body: unknown, headers = {}) =>
  SELF.fetch(BASE + path, { method: "POST", headers, body: JSON.stringify(body) });
const open = async (password: string, address = "1.1.1.1") => (await SELF.fetch(`${BASE}/api/insights`, {
  headers: { Authorization: `Bearer ${encodeURIComponent(password)}`, "CF-Connecting-IP": address },
})).json<any>();
const day = (text: string) => Date.parse(`${text}T12:00:00Z`);

describe("suivi du créateur", () => {
  it("n'ouvre qu'avec le bon mot de passe, et bloque après dix essais", async () => {
    expect(await open("", "2.2.2.2")).toEqual({ problem: "refused" });
    for (let i = 0; i < 9; i++) expect(await open("faux", "2.2.2.2")).toEqual({ problem: "refused" });
    expect(await open(PASSWORD, "2.2.2.2")).toEqual({ problem: "locked" });
    expect((await open(PASSWORD)).days).toHaveLength(30);
  });

  it("reste fermé tant qu'aucun mot de passe n'est choisi", async () => {
    const stub = env.INSIGHTS.getByName("sans-mot-de-passe");
    const answer = await runInDurableObject<Insights, unknown>(stub, (instance) => {
      Object.assign(instance, { env: {} });
      return instance.open("", "");
    });
    expect(answer).toBe("unset");
  });

  it("suit l'heure de Paris, été comme hiver", () => {
    expect(parisTime(new Date("2026-12-31T23:30:00Z"))).toEqual({ day: "2027-01-01", hour: 0 });
    expect(parisTime(new Date("2026-07-14T21:59:00Z"))).toEqual({ day: "2026-07-14", hour: 23 });
  });

  it("compte les appareils une fois par jour, et ceux qui reviennent le lendemain", async () => {
    const stub = env.INSIGHTS.getByName("retour");
    const [a, b, c] = [newToken(), newToken(), newToken()];
    for (const visitor of [a, a, b]) await stub.track(visitor, "visit", day("2027-02-27"));
    await stub.track(a, "solo_large", day("2027-02-27"));
    await stub.track(a, "visit", day("2027-02-28"));
    await stub.track(b, "visit", day("2027-03-02"));
    await stub.track(c, "puzzle", day("2027-03-01"));
    await stub.count("started", day("2027-03-01"));
    const view: InsightsView = await stub.view(day("2027-03-06"));
    const of = (d: string) => view.days.find((x) => x.day === d);
    expect(view.days).toHaveLength(30);
    expect(view.days[29].day).toBe("2027-03-06");
    expect(of("2027-02-27")).toMatchObject({ players: 2, newcomers: 2, returned: 1 });
    expect(of("2027-03-01")).toMatchObject({ players: 1, newcomers: 1, returned: 0, started: 1 });
    expect(view.week).toBe(3);
    expect(view.previousWeek).toBe(2);
    expect(view.activities).toEqual({ visit: 2, solo_large: 1, puzzle: 1 });
    expect(view.hours[13]).toBe(3);
  });

  it("oublie un appareil qui refuse le suivi, et les vieux passages", async () => {
    const visitor = newToken();
    const kept = async () => runInDurableObject(env.INSIGHTS.getByName("global"), (_, { storage }) =>
      ["visits", "visitors"].map((t) => storage.sql.exec(`SELECT * FROM ${t} WHERE visitor = ?`, visitor).toArray().length));
    expect((await post("/api/activity", { visitor, activity: "visit" })).status).toBe(200);
    expect(await kept()).toEqual([1, 1]);
    await post("/api/activity", { visitor, forget: true });
    expect(await kept()).toEqual([0, 0]);

    const old = env.INSIGHTS.getByName("vieux");
    await old.track(visitor, "visit", day("2027-01-01"));
    await old.track(newToken(), "visit", day("2027-03-15"));
    expect(await runInDurableObject(old, (_, { storage }) => storage.sql.exec("SELECT day FROM visits").toArray())).toEqual([{ day: "2027-03-15" }]);
  });

  it("refuse les envois mal formés", async () => {
    for (const body of [null, {}, { visitor: "x", activity: "visit" }, { visitor: newToken(), activity: "autre" }]) {
      expect((await post("/api/activity", body)).status).toBe(400);
    }
    for (const body of [{}, { rating: 0 }, { rating: 6 }, { rating: 2.5 }, { rating: "5" }]) {
      expect((await post("/api/feedback", body)).status).toBe(400);
    }
  });

  it("transmet les avis, raccourcis à 500 caractères", async () => {
    expect((await post("/api/feedback", { rating: 4, text: `  Super\n${"a".repeat(900)}` })).status).toBe(201);
    const [latest] = (await open(PASSWORD)).feedback;
    expect(latest.rating).toBe(4);
    expect(latest.text).toHaveLength(500);
    expect(latest.text.startsWith("Super\na")).toBe(true);
  });

  it("compte les parties à distance, sauf si le créateur de la partie refuse le suivi", async () => {
    const today = async () => (await open(PASSWORD)).days[29];
    const before = await today();
    for (const tracked of [true, false]) {
      const created = await post("/api/games", { name: "Anna", tracked }, { Authorization: `Bearer ${newToken()}` });
      const { code } = await created.json<{ code: string }>();
      await post(`/api/games/${code}/join`, { name: "Boris" }, { Authorization: `Bearer ${newToken()}` });
    }
    await expect.poll(async () => (await today()).started).toBe(before.started + 1);
    expect((await today()).created).toBe(before.created + 1);
  });
});
