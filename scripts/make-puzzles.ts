/**
 * Fabrique les énigmes de src/puzzle/bank.ts :
 *   node --experimental-strip-types scripts/make-puzzles.ts 2 260 1 > fichier
 * (nombre de coups, nombre d'énigmes, graine)
 */
import { deepSearch, WIN } from "../src/ai/deep.ts";
import { legalMoves } from "../src/ai/search.ts";
import { applyMove, createGame, positionKey } from "../src/engine/rules.ts";
import type { GameState } from "../src/engine/types.ts";
import { loadPosition, solutions } from "../src/puzzle/puzzle.ts";

const [moves, wanted, firstSeed] = process.argv.slice(2).map(Number);
let seed = firstSeed;
/** Générateur mulberry32 : reproductible, sans cycle court. */
const random = (n: number) => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
};
const after = (state: GameState) => legalMoves(state).flatMap((move) => {
  const outcome = applyMove(state, state.turn, move);
  return outcome.ok ? [outcome.state] : [];
});
const winsNow = (state: GameState) => after(state).some((s) => s.result?.kind === "win" && s.result.winner === state.turn);

const found = new Set<string>();
while (found.size < wanted) {
  let game = createGame(0);
  const length = 5 + random(8);
  for (let ply = 0; ply < length && !game.result; ply++) {
    const calm = after(game).filter((s) => !s.result);
    if (calm.length === 0) break;
    game = calm[random(calm.length)];
  }
  // Les couleurs sont échangées si besoin : c'est toujours au rouge de jouer.
  const key = positionKey(game.board, game.turn);
  const cells = key.slice(2);
  const position = "0|" + (game.turn === 0 ? cells : cells.replace(/([01])([123])/g, (_, o, s) => `${1 - o}${s}`));
  const state = loadPosition(position);
  if (deepSearch(state, Infinity, 2 * moves - 1).score !== WIN - (2 * moves - 1)) continue;
  if (solutions(state, moves).length !== 1) continue;
  // Il faut de fausses pistes : plusieurs coups qui menacent de gagner sans y parvenir.
  const tempting = after(state).filter((s) => !s.result && winsNow({ ...s, turn: 0 })).length;
  if (tempting < 4) continue;
  if (!state.board.some((stack) => stack.length > 1)) continue;
  found.add(position);
}
console.log([...found].join("\n"));
