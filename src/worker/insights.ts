import { DurableObject } from "cloudflare:workers";
import type { Activity, DayFigures, Feedback, InsightsView } from "../shared/insights.ts";

export type Counter = "created" | "started" | "finished";

const SHOWN_DAYS = 30;
/** Les passages individuels sont vite effacés ; seuls les totaux restent. */
const VISIT_DAYS = 60;
const VISITOR_DAYS = 395;
/** Garde-fous contre un envoi massif. */
const MAX_VISITS_PER_DAY = 20_000;
const MAX_FEEDBACK_PER_DAY = 200;
const MAX_FAILURES = 10;
const LOCK_MS = 15 * 60_000;

const parisFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
});
export function parisTime(date: Date): { day: string; hour: number } {
  const parts = Object.fromEntries(parisFormat.formatToParts(date).map((p) => [p.type, p.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

/** Suivi réservé au créateur : des totaux par jour, sans pseudo ni adresse. Une seule instance. */
export class Insights extends DurableObject<Env> {
  private readonly sql: SqlStorage;
  /** Mots de passe refusés, par adresse. Gardé en mémoire seulement, jamais enregistré. */
  private readonly failures = new Map<string, { count: number; until: number }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS counters (day TEXT, name TEXT, total INTEGER NOT NULL, PRIMARY KEY (day, name));
      CREATE TABLE IF NOT EXISTS hours (day TEXT, hour INTEGER, total INTEGER NOT NULL, PRIMARY KEY (day, hour));
      CREATE TABLE IF NOT EXISTS visits (day TEXT, visitor TEXT, activity TEXT, PRIMARY KEY (day, visitor, activity));
      CREATE TABLE IF NOT EXISTS visitors (visitor TEXT PRIMARY KEY, first_day TEXT NOT NULL, last_day TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS visitors_by_first_day ON visitors (first_day);
      CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY, day TEXT NOT NULL, rating INTEGER NOT NULL, text TEXT NOT NULL);
    `);
  }

  count(name: Counter, now = Date.now()): void {
    const { day, hour } = parisTime(new Date(now));
    this.sql.exec(
      "INSERT INTO counters VALUES (?, ?, 1) ON CONFLICT DO UPDATE SET total = total + 1", day, name);
    if (name === "started") this.countHour(day, hour);
  }

  /** Un usage compte une fois par appareil et par jour. */
  track(visitor: string, activity: Activity, now = Date.now()): void {
    const { day, hour } = parisTime(new Date(now));
    if (this.total("SELECT COUNT(*) AS total FROM visits WHERE day = ?", day) >= MAX_VISITS_PER_DAY) return;
    const { rowsWritten } = this.sql.exec("INSERT OR IGNORE INTO visits VALUES (?, ?, ?)", day, visitor, activity);
    if (rowsWritten === 0) return;
    this.sql.exec(
      "INSERT INTO visitors VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET last_day = excluded.last_day", visitor, day, day);
    if (activity !== "visit") this.countHour(day, hour);
    this.sql.exec("DELETE FROM visits WHERE day < date(?, ?)", day, `-${VISIT_DAYS} days`);
    this.sql.exec("DELETE FROM visitors WHERE last_day < date(?, ?)", day, `-${VISITOR_DAYS} days`);
  }

  /** L'appareil refuse le suivi : tout ce qui portait son identifiant disparaît. */
  forget(visitor: string): void {
    this.sql.exec("DELETE FROM visits WHERE visitor = ?", visitor);
    this.sql.exec("DELETE FROM visitors WHERE visitor = ?", visitor);
  }

  /** Renvoie false si trop d'avis ont déjà été reçus aujourd'hui. */
  addFeedback(rating: number, text: string): boolean {
    const { day } = parisTime(new Date());
    if (this.total("SELECT COUNT(*) AS total FROM feedback WHERE day = ?", day) >= MAX_FEEDBACK_PER_DAY) return false;
    this.sql.exec("INSERT INTO feedback (day, rating, text) VALUES (?, ?, ?)", day, rating, text);
    return true;
  }

  async open(password: string, address: string): Promise<InsightsView | "unset" | "refused" | "locked"> {
    const expected = this.env.ADMIN_PASSWORD;
    if (!expected) return "unset";
    const now = Date.now();
    for (const [key, { until }] of this.failures) if (until < now) this.failures.delete(key);
    const failed = this.failures.get(address)?.count ?? 0;
    if (failed >= MAX_FAILURES) return "locked";
    if (!(await sameText(password, expected))) {
      this.failures.set(address, { count: failed + 1, until: now + LOCK_MS });
      return "refused";
    }
    this.failures.delete(address);
    return this.view();
  }

  view(now = Date.now()): InsightsView {
    const { day: today } = parisTime(new Date(now));
    const since = (days: number) => this.sql.exec<{ d: string }>("SELECT date(?, ?) AS d", today, `-${days} days`).one().d;
    const first = since(SHOWN_DAYS - 1);

    const days = this.sql.exec<DayFigures & Record<string, SqlStorageValue>>(`
      WITH RECURSIVE calendar(day) AS (SELECT ? UNION ALL SELECT date(day, '+1 day') FROM calendar WHERE day < ?)
      SELECT day,
        (SELECT COUNT(DISTINCT visitor) FROM visits WHERE visits.day = calendar.day) AS players,
        (SELECT COUNT(*) FROM visitors WHERE first_day = calendar.day) AS newcomers,
        (SELECT COUNT(DISTINCT v.visitor) FROM visitors AS v JOIN visits ON visits.visitor = v.visitor
          AND visits.day = date(calendar.day, '+1 day') WHERE v.first_day = calendar.day) AS returned,
        COALESCE((SELECT total FROM counters AS c WHERE c.day = calendar.day AND name = 'created'), 0) AS created,
        COALESCE((SELECT total FROM counters AS c WHERE c.day = calendar.day AND name = 'started'), 0) AS started,
        COALESCE((SELECT total FROM counters AS c WHERE c.day = calendar.day AND name = 'finished'), 0) AS finished
      FROM calendar ORDER BY day`, first, today).toArray();

    const players = (from: string, to: string) =>
      this.total("SELECT COUNT(DISTINCT visitor) AS total FROM visits WHERE day BETWEEN ? AND ?", from, to);
    const activities = this.sql.exec<{ activity: Activity; total: number }>(
      "SELECT activity, COUNT(DISTINCT visitor) AS total FROM visits WHERE day >= ? GROUP BY activity", first).toArray();
    const hours = Array<number>(24).fill(0);
    for (const { hour, total } of this.sql.exec<{ hour: number; total: number }>(
      "SELECT hour, SUM(total) AS total FROM hours WHERE day >= ? GROUP BY hour", first)) hours[hour] = total;

    return {
      days,
      week: players(since(6), today),
      previousWeek: players(since(13), since(7)),
      activities: Object.fromEntries(activities.map((a) => [a.activity, a.total])),
      hours,
      feedback: this.sql.exec<Feedback & Record<string, SqlStorageValue>>(
        "SELECT day, rating, text FROM feedback ORDER BY id DESC LIMIT 100").toArray(),
    };
  }

  private countHour(day: string, hour: number): void {
    this.sql.exec("INSERT INTO hours VALUES (?, ?, 1) ON CONFLICT DO UPDATE SET total = total + 1", day, hour);
  }

  private total(query: string, ...values: string[]): number {
    return this.sql.exec<{ total: number }>(query, ...values).one().total;
  }
}

/** Compare des empreintes de même longueur, en temps constant. */
async function sameText(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([a, b].map((text) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));
  return crypto.subtle.timingSafeEqual(x, y);
}
