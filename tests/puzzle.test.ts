import { describe, expect, it } from "vitest";
import { applyMove, positionKey } from "../src/engine/rules.ts";
import { BANK } from "../src/puzzle/bank.ts";
import { dayNumber, judge, loadPosition, puzzleOfDay, solutions } from "../src/puzzle/puzzle.ts";
import { rankMembers, type GroupMember } from "../src/shared/protocol.ts";

describe("énigme du jour", () => {
  it("est la même toute la journée, plus longue le week-end", () => {
    const friday = dayNumber(new Date(2027, 0, 1, 0, 5));
    expect(dayNumber(new Date(2027, 0, 1, 23, 55))).toBe(friday);
    expect(dayNumber(new Date(2027, 0, 2, 0, 5))).toBe(friday + 1);
    expect([0, 1, 2, 3].map((d) => puzzleOfDay(friday + d).moves)).toEqual([2, 3, 3, 2]);
  });

  it("ne se répète pas pendant au moins six mois", () => {
    const start = dayNumber(new Date(2027, 0, 1));
    const seen = Array.from({ length: 180 }, (_, d) => puzzleOfDay(start + d).position);
    // Les jours de semaine et de week-end parcourent deux listes distinctes.
    expect(new Set(seen).size).toBeGreaterThan(170);
  });

  it.each([2, 3] as const)("en %i coups : une seule clé, gagnante contre la meilleure défense", (moves) => {
    for (const position of BANK[moves]) {
      let game = loadPosition(position);
      expect(positionKey(game.board, 0)).toBe(position);
      expect(game.reserves.flat().length + game.board.flat().length).toBe(12);
      const keys = solutions(game, moves);
      expect(keys).toHaveLength(1);
      for (let left = moves as number; left > 0; left--) {
        const verdict = judge(game, solutions(game, left)[0], left);
        if (verdict.kind === "solved") { game = verdict.state; break; }
        if (verdict.kind !== "good") throw new Error("solution refusée");
        const reply = applyMove(verdict.state, 1, verdict.reply);
        if (!reply.ok) throw new Error(reply.error);
        game = reply.state;
        if (game.result) break;
      }
      expect(game.result).toMatchObject({ kind: "win", winner: 0 });
    }
  }, 60_000);
});

describe("classement", () => {
  const member = (name: string, wins: number, draws: number, losses: number): GroupMember => ({ name, wins, draws, losses, you: false });
  it("trie aux points, puis aux victoires, avec des ex æquo", () => {
    const ranked = rankMembers([member("D", 0, 0, 0), member("C", 0, 3, 0), member("A", 1, 0, 0), member("B", 1, 0, 0)]);
    expect(ranked.map((m) => [m.name, m.rank])).toEqual([["A", 1], ["B", 1], ["C", 3], ["D", 4]]);
  });
});
