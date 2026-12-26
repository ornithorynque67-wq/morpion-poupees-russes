import { DurableObject } from "cloudflare:workers";
import { RANKING_SIZE, type RankedMember, type RankingView } from "../shared/protocol.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Un joueur absent depuis un an disparaît du classement. */
const PLAYER_LIFETIME_MS = 365 * DAY_MS;

type Row = { name: string; wins: number; draws: number; losses: number; you: number; rank: number };

/** `better` : lignes strictement mieux classées que `p`. */
const SELECT_RANKED = `
  SELECT name, wins, draws, losses, profile = ? AS you,
    1 + (SELECT COUNT(*) FROM players AS better
         WHERE (better.points, better.wins, -better.losses) > (p.points, p.wins, -p.losses)) AS rank
  FROM players AS p`;

/** Classement de tous ceux qui ont terminé une partie à distance. Une seule instance pour toute l'application. */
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
      DROP TABLE IF EXISTS games; -- ancien format, qui ne servait qu'à limiter les parties
      CREATE TABLE IF NOT EXISTS counted (game_key TEXT PRIMARY KEY, played_at INTEGER NOT NULL);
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

  /** Efface un joueur. Sans bouton dans l'application : sert aux demandes de retrait et aux tests. */
  leave(profile: string): void {
    this.sql.exec("DELETE FROM players WHERE profile = ?", profile);
  }

  /** Classe d'office les deux joueurs, sous le pseudo de cette partie. */
  record(gameKey: string, profiles: readonly [string, string], winner: 0 | 1 | null, names: readonly [string, string]): void {
    if (profiles[0] === profiles[1]) return;
    const now = Date.now();
    this.sql.exec("DELETE FROM counted WHERE played_at < ?", now - DAY_MS);
    this.sql.exec("DELETE FROM players WHERE seen_at < ?", now - PLAYER_LIFETIME_MS);
    const { rowsWritten } = this.sql.exec("INSERT OR IGNORE INTO counted (game_key, played_at) VALUES (?, ?)", gameKey, now);
    if (rowsWritten === 0) return;

    profiles.forEach((profile, seat) => {
      const column = winner === null ? "draws" : winner === seat ? "wins" : "losses";
      this.sql.exec(
        `INSERT INTO players (profile, name, seen_at, ${column}) VALUES (?, ?, ?, 1)
         ON CONFLICT (profile) DO UPDATE SET name = excluded.name, seen_at = excluded.seen_at, ${column} = ${column} + 1`,
        profile, names[seat], now);
    });
  }
}
