import { DurableObject } from "cloudflare:workers";
import { RANKING_SIZE, type JoinResult, type RankedMember, type RankingView } from "../shared/protocol.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Parties comptées par jour entre deux mêmes joueurs, pour freiner les victoires arrangées. */
const DAILY_LIMIT = 5;
/** Un joueur absent depuis un an disparaît du classement. */
const PLAYER_LIFETIME_MS = 365 * DAY_MS;

type Row = { name: string; wins: number; draws: number; losses: number; you: number; rank: number };

/** `better` : lignes strictement mieux classées que `p`. */
const SELECT_RANKED = `
  SELECT name, wins, draws, losses, profile = ? AS you,
    1 + (SELECT COUNT(*) FROM players AS better
         WHERE (better.points, better.wins, -better.losses) > (p.points, p.wins, -p.losses)) AS rank
  FROM players AS p`;

/** Classement de tous les joueurs volontaires. Une seule instance pour toute l'application. */
export class GlobalRanking extends DurableObject<Env> {
  private readonly sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS players (
        profile TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        wins INTEGER NOT NULL DEFAULT 0,
        draws INTEGER NOT NULL DEFAULT 0,
        losses INTEGER NOT NULL DEFAULT 0,
        points INTEGER GENERATED ALWAYS AS (wins * 3 + draws) STORED,
        seen_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS players_by_rank ON players (points DESC, wins DESC, losses);
      CREATE TABLE IF NOT EXISTS games (
        game_key TEXT PRIMARY KEY,
        pair TEXT NOT NULL,
        played_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS games_by_pair ON games (pair, played_at);
    `);
  }

  lookup(profile: string): RankingView {
    const toMember = (row: Row): RankedMember => ({ ...row, you: row.you === 1 });
    const top = this.sql.exec<Row>(
      `${SELECT_RANKED} ORDER BY points DESC, wins DESC, losses, name LIMIT ?`, profile, RANKING_SIZE).toArray();
    const [you] = this.sql.exec<Row>(`${SELECT_RANKED} WHERE profile = ?`, profile, profile).toArray();
    const { total } = this.sql.exec<{ total: number }>("SELECT COUNT(*) AS total FROM players").one();
    return { top: top.map(toMember), you: you ? toMember(you) : null, total };
  }

  /** S'inscrire de nouveau ne fait que changer le pseudo. */
  join(profile: string, name: string): JoinResult {
    const now = Date.now();
    this.sql.exec("DELETE FROM players WHERE seen_at < ?", now - PLAYER_LIFETIME_MS);
    this.sql.exec(
      `INSERT INTO players (profile, name, seen_at) VALUES (?, ?, ?)
       ON CONFLICT (profile) DO UPDATE SET name = excluded.name, seen_at = excluded.seen_at`, profile, name, now);
    return "joined";
  }

  leave(profile: string): void {
    this.sql.exec("DELETE FROM players WHERE profile = ?", profile);
  }

  /** Compte la partie pour ceux des deux joueurs qui sont inscrits. */
  record(gameKey: string, profiles: readonly [string, string], winner: 0 | 1 | null): void {
    if (profiles[0] === profiles[1]) return;
    const now = Date.now();
    this.sql.exec("DELETE FROM games WHERE played_at < ?", now - DAY_MS);

    const pair = [...profiles].sort().join("+");
    const { played, known } = this.sql.exec<{ played: number; known: number }>(
      "SELECT COUNT(*) AS played, COALESCE(SUM(game_key = ?), 0) AS known FROM games WHERE pair = ?", gameKey, pair).one();
    if (known > 0 || played >= DAILY_LIMIT) return;

    this.sql.exec("INSERT INTO games (game_key, pair, played_at) VALUES (?, ?, ?)", gameKey, pair, now);
    profiles.forEach((profile, seat) => {
      const column = winner === null ? "draws" : winner === seat ? "wins" : "losses";
      this.sql.exec(`UPDATE players SET ${column} = ${column} + 1, seen_at = ? WHERE profile = ?`, now, profile);
    });
  }
}
