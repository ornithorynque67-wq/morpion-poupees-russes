import { describe, expect, it } from "vitest";
import { LESSONS } from "../src/client/lessons.ts";
import { CHALLENGES, countGame, EMPTY_STATS, isDone } from "../src/client/stats.ts";
import { applyMove, createGame } from "../src/engine/rules.ts";
import type { Result } from "../src/engine/types.ts";
import { toView } from "../src/engine/view.ts";
import type { RoomView } from "../src/shared/protocol.ts";

const room = (result: Result | null, reserve = 6): RoomView => {
  const game = createGame(0);
  return {
    code: "", you: 0, revision: 1, rematch: [false, false], score: [0, 0],
    players: [{ name: "A", connected: true }, null],
    game: { ...toView(game), result, reserves: [game.reserves[0].slice(0, reserve), game.reserves[1]] },
  };
};
const win = (winner: 0 | 1, reason: "alignment" | "reveal" = "alignment"): Result => ({ kind: "win", winner, reason, lines: [] });
const done = (title: string, stats = EMPTY_STATS) => isDone(CHALLENGES.find((c) => c.title === title)!, stats);

describe("statistiques et défis", () => {
  it("compte chaque partie terminée une seule fois", () => {
    let stats = countGame(EMPTY_STATS, "hard", "a", room(null));
    expect(stats).toBe(EMPTY_STATS);
    stats = countGame(stats, "hard", "a", room(win(0)));
    expect(countGame(stats, "hard", "a", room(win(0)))).toBe(stats);
    expect(stats.tallies.hard).toEqual({ wins: 1, losses: 0, draws: 0 });
    expect(done("Maître des poupées", stats)).toBe(true);
    expect(done("Bien vu", stats)).toBe(false);
  });

  it("suit les séries, interrompues par une défaite ou un nul", () => {
    let stats = EMPTY_STATS;
    ["a", "b", "c"].forEach((key) => { stats = countGame(stats, "online", key, room(win(0))); });
    expect(done("En feu", stats)).toBe(true);
    stats = countGame(stats, "easy", "d", room({ kind: "draw", reason: "repetition" }));
    expect(stats).toMatchObject({ streak: 0, bestStreak: 3 });
    expect(stats.tallies.easy.draws).toBe(1);
    expect(countGame(stats, "easy", "e", room(win(1))).tallies.easy.losses).toBe(1);
  });

  it("reconnaît les victoires particulières, jamais les défaites", () => {
    expect(done("Merci du cadeau", countGame(EMPTY_STATS, "easy", "a", room(win(0, "reveal"))))).toBe(true);
    expect(done("Merci du cadeau", countGame(EMPTY_STATS, "easy", "a", room(win(1, "reveal"))))).toBe(false);
    expect(done("Économe", countGame(EMPTY_STATS, "easy", "a", room(win(0), 3)))).toBe(true);
    expect(done("Économe", countGame(EMPTY_STATS, "easy", "a", room(win(0), 2)))).toBe(false);
  });
});

describe("tutoriel", () => {
  it.each(LESSONS.map((l) => [l.title, l] as const))("leçon « %s » : réalisable", (_, lesson) => {
    expect(lesson.start.result).toBeNull();
    const solutions = lesson.start.reserves[0].concat(lesson.start.board.flat()).flatMap((p) =>
      (["place", "move"] as const).flatMap((kind) => Array.from({ length: 9 }, (_, to) => ({ kind, pieceId: p.id, to }))))
      .filter((move) => {
        const outcome = applyMove(lesson.start, 0, move);
        return outcome.ok && lesson.accepts(lesson.start, move, outcome.state);
      });
    expect(solutions.length).toBeGreaterThan(0);
  });
});
