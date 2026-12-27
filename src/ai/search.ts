import { applyMove, canLandOn, topOf } from "../engine/rules.ts";
import { rulesOf, variantOf } from "../engine/variants.ts";
import type { GameState, Move, Seat } from "../engine/types.ts";
import { deepSearch, WIN } from "./deep.ts";

export type Level = "easy" | "medium" | "hard";

export interface SearchOptions {
  /** Temps de réflexion maximal du niveau difficile. */
  readonly budgetMs?: number;
  /** Nombre maximal de coups d'avance du niveau difficile. */
  readonly maxDepth?: number;
  readonly random?: () => number;
}

/** Coups légaux du joueur au trait, sans les doublons dus aux pions identiques. */
export function legalMoves(state: GameState): Move[] {
  if (state.result) return [];
  const tops = state.board.map(topOf);
  const reserve = state.reserves[state.turn];
  const moves: Move[] = [];
  for (const piece of reserve.filter((p, i) => reserve.findIndex((q) => q.size === p.size) === i)) {
    for (let to = 0; to < tops.length; to++) {
      if (canLandOn(piece, tops[to])) moves.push({ kind: "place", pieceId: piece.id, to });
    }
  }
  tops.forEach((piece, from) => {
    if (piece?.owner !== state.turn) return;
    for (let to = 0; to < tops.length; to++) {
      if (to !== from && canLandOn(piece, tops[to])) moves.push({ kind: "move", pieceId: piece.id, to });
    }
  });
  return moves;
}

/** Estimation d'une position en cours, du point de vue de `seat`. */
function evaluate(state: GameState, seat: Seat): number {
  let score = 0;
  for (const line of rulesOf(state.board).lines) {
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

/** Note chaque coup d'après la meilleure réponse de l'adversaire. */
function rateReplies(all: Option[]): Option[] {
  return all
    .map((option) => ({ ...option, score: option.state.result ? option.score : -options(option.state, 1)[0].score }))
    .sort((a, b) => b.score - a.score);
}

/**
 * Choisit un coup pour le joueur au trait. L'ordinateur se souvient des pions
 * recouverts, comme un joueur attentif qui a vu tous les coups.
 *
 * - easy : gagne s'il le peut et ne se piège pas lui-même, sinon joue au hasard ;
 * - medium : pare aussi les menaces immédiates ;
 * - hard : calcule jusqu'à démontrer l'issue, ou jusqu'au temps imparti.
 */
export function chooseMove(
  state: GameState, level: Level, { budgetMs = 2500, maxDepth, random = Math.random }: SearchOptions = {},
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
    ranked = rateReplies(ranked);
    const best = ranked[0].score;
    return pick(ranked.filter((o) => o.score >= best - (Math.abs(best) > WIN / 2 ? 0 : 25)));
  }

  // Ouverture variée mais solide : un des plus grands pions, au centre ou dans un coin (au centre en 4×4).
  if (state.board.every((stack) => stack.length === 0)) {
    const biggest = `-${rulesOf(state.board).sizes.length}`;
    const good = variantOf(state.board) === "small" ? [0, 2, 4, 6, 8] : [5, 6, 9, 10];
    return pick(ranked.filter((o) => good.includes(o.move.to) && o.move.pieceId.includes(biggest)));
  }

  return deepSearch(state, budgetMs, maxDepth).move;
}
