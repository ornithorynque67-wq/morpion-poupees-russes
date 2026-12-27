import { expect, it } from "vitest";
import { chooseMove } from "../src/ai/search.ts";
import { applyMove, createGame } from "../src/engine/rules.ts";
import type { Seat } from "../src/engine/types.ts";

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Avec bien moins de temps que dans l'application, qui lui laisse 2,5 s par coup. */
it("4×4 : le niveau difficile domine le niveau moyen, qu'il commence ou non", () => {
  let points = 0;
  for (let g = 0; g < 6; g++) {
    const random = seeded(g + 1);
    let game = createGame((g % 2) as Seat, "large");
    for (let ply = 0; ply < 80 && !game.result; ply++) {
      const move = chooseMove(game, game.turn === 0 ? "hard" : "medium", { budgetMs: 400, random });
      const outcome = applyMove(game, game.turn, move);
      if (!outcome.ok) throw new Error(outcome.error);
      game = outcome.state;
    }
    points += game.result?.kind === "win" ? Number(game.result.winner === 0) : 0.5;
  }
  console.log(`difficile contre moyen en 4×4 : ${points}/6`);
  expect(points).toBeGreaterThanOrEqual(4);
}, 90_000);
