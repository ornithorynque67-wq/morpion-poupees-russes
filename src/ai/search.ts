import { applyMove, canLandOn, CELL_COUNT, LINES, topOf } from "../engine/rules.ts";
import type { GameState, Move, Seat } from "../engine/types.ts";

export type Level = "easy" | "medium" | "hard";

export interface SearchOptions {
  /** Temps de réflexion maximal du niveau difficile. */
  readonly budgetMs?: number;
  readonly random?: () => number;
}

const WIN = 100_000;
const MAX_DEPTH = 12;
class OutOfTime extends Error {}

/** Coups légaux du joueur au trait, sans les doublons dus aux pions identiques. */
export function legalMoves(state: GameState): Move[] {
  if (state.result) return [];
  const tops = state.board.map(topOf);
  const reserve = state.reserves[state.turn];
  const moves: Move[] = [];
  for (const piece of reserve.filter((p, i) => reserve.findIndex((q) => q.size === p.size) === i)) {
    for (let to = 0; to < CELL_COUNT; to++) {
      if (canLandOn(piece, tops[to])) moves.push({ kind: "place", pieceId: piece.id, to });
    }
  }
  tops.forEach((piece, from) => {
    if (piece?.owner !== state.turn) return;
    for (let to = 0; to < CELL_COUNT; to++) {
      if (to !== from && canLandOn(piece, tops[to])) moves.push({ kind: "move", pieceId: piece.id, to });
    }
  });
  return moves;
}

/** Estimation d'une position en cours, du point de vue de `seat`. */
function evaluate(state: GameState, seat: Seat): number {
  let score = 0;
  for (const line of LINES) {
    let mine = 0;
    let theirs = 0;
    for (const cell of line) {
      const piece = topOf(state.board[cell]);
      if (!piece) continue;
      if (piece.owner === seat) mine += 2 + piece.size;
      else theirs += 2 + piece.size;
    }
    score += mine * mine - theirs * theirs;
  }
  return score;
}

/** Valeur d'une position pour `seat` ; une victoire rapide vaut mieux qu'une lente. */
function scoreEnding(state: GameState, seat: Seat, ply: number): number | null {
  if (!state.result) return null;
  if (state.result.kind === "draw") return 0;
  return state.result.winner === seat ? WIN - ply : ply - WIN;
}

interface Option {
  readonly move: Move;
  readonly state: GameState;
  score: number;
}

/** Coups possibles et leurs suites, les plus prometteurs d'abord. */
function options(state: GameState, ply: number): Option[] {
  const seat = state.turn;
  return legalMoves(state)
    .map((move) => {
      const outcome = applyMove(state, seat, move);
      if (!outcome.ok) throw new Error(`coup illégal généré : ${outcome.error}`);
      const next = outcome.state;
      return { move, state: next, score: scoreEnding(next, seat, ply + 1) ?? evaluate(next, seat) };
    })
    .sort((a, b) => b.score - a.score);
}

function search(state: GameState, depth: number, ply: number, alpha: number, beta: number, deadline: number): number {
  const ending = scoreEnding(state, state.turn, ply);
  if (ending !== null) return ending;
  if (depth === 0) return evaluate(state, state.turn);
  if (performance.now() > deadline) throw new OutOfTime();

  const ranked = options(state, ply);
  // Au dernier niveau, ou si un coup gagne tout de suite, la réponse est déjà connue.
  if (depth === 1 || ranked[0].score > WIN / 2) return ranked[0].score;

  let best = -Infinity;
  for (const option of ranked) {
    const value = option.state.result
      ? option.score
      : -search(option.state, depth - 1, ply + 1, -beta, -alpha, deadline);
    if (value > best) best = value;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

/** Note exactement chaque coup à la profondeur demandée. */
function rate(all: Option[], depth: number, deadline: number, exact: boolean): Option[] {
  let alpha = -Infinity;
  return all
    .map((option) => {
      const score = option.state.result
        ? option.score
        : -search(option.state, depth - 1, 1, -Infinity, exact ? Infinity : -alpha, deadline);
      alpha = Math.max(alpha, score);
      return { ...option, score };
    })
    .sort((a, b) => b.score - a.score);
}

/**
 * Choisit un coup pour le joueur au trait. L'ordinateur se souvient des pions
 * recouverts, comme un joueur attentif qui a vu tous les coups.
 *
 * - easy : gagne s'il le peut et ne se piège pas lui-même, sinon joue au hasard ;
 * - medium : pare aussi les menaces immédiates ;
 * - hard : calcule le plus loin possible dans le temps imparti.
 */
export function chooseMove(
  state: GameState, level: Level, { budgetMs = 2500, random = Math.random }: SearchOptions = {},
): Move {
  let ranked = options(state, 0);
  if (ranked.length === 0) throw new Error("aucun coup possible");
  const pick = (from: Option[]) => from[Math.floor(random() * from.length)].move;

  if (level === "easy") {
    if (ranked[0].score > WIN / 2) return ranked[0].move;
    const safe = ranked.filter((o) => o.score > -WIN / 2);
    return pick(safe.length > 0 ? safe : ranked);
  }

  if (level === "medium") {
    ranked = rate(ranked, 2, Infinity, true);
    const best = ranked[0].score;
    return pick(ranked.filter((o) => o.score >= best - (Math.abs(best) > WIN / 2 ? 0 : 25)));
  }

  // Ouverture variée mais solide : un grand pion au centre ou dans un coin.
  if (state.board.every((stack) => stack.length === 0)) {
    return pick(ranked.filter((o) => o.move.to % 2 === 0 && o.move.pieceId.includes("-3")));
  }

  const deadline = performance.now() + budgetMs;
  try {
    for (let depth = 2; depth <= MAX_DEPTH; depth++) {
      ranked = rate(ranked, depth, deadline, false);
      if (Math.abs(ranked[0].score) > WIN / 2) break;
    }
  } catch (error) {
    if (!(error instanceof OutOfTime)) throw error;
  }
  return ranked[0].move;
}
