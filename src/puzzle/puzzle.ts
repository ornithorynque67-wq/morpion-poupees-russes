import { deepSearch, WIN } from "../ai/deep.ts";
import { legalMoves } from "../ai/search.ts";
import { applyMove, createGame } from "../engine/rules.ts";
import type { GameState, Move, Piece } from "../engine/types.ts";
import { BANK } from "./bank.ts";

export interface Puzzle {
  /** Position au format de `positionKey`, toujours au rouge (joueur 0) de jouer. */
  readonly position: string;
  /** Nombre de coups du joueur pour gagner, quoi que fasse l'adversaire. */
  readonly moves: 2 | 3;
}

/** Numéro du jour dans le fuseau du joueur : même date, même énigme. */
export function dayNumber(date: Date): number {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
}

/** Deux coups en semaine, trois le week-end. */
export function puzzleOfDay(day: number): Puzzle {
  const weekday = (day + 4) % 7; // Le jour 0 était un jeudi.
  const moves = weekday === 0 || weekday === 6 ? 3 : 2;
  const list = BANK[moves];
  return { position: list[day % list.length], moves };
}

export function loadPosition(position: string): GameState {
  const start = createGame(0);
  const left: Piece[][] = start.reserves.map((reserve) => [...reserve]);
  const board = position.split("|")[1].split("/").map((stack) =>
    stack.split(".").filter(Boolean).map((code) => {
      const reserve = left[Number(code[0])];
      return reserve.splice(reserve.findIndex((p) => p.size === Number(code[1])), 1)[0];
    }));
  return { ...start, board, reserves: [left[0], left[1]], positions: {} };
}

export type Verdict =
  | { readonly kind: "solved"; readonly state: GameState }
  /** La victoire reste forcée ; `reply` est la meilleure défense adverse. */
  | { readonly kind: "good"; readonly state: GameState; readonly reply: Move }
  | { readonly kind: "wrong" };

/** Le coup garde-t-il une victoire forcée en `movesLeft` coups, celui-ci compris ? */
export function judge(state: GameState, move: Move, movesLeft: number): Verdict {
  const outcome = applyMove(state, 0, move);
  if (!outcome.ok) return { kind: "wrong" };
  const { result } = outcome.state;
  if (result) return result.kind === "win" && result.winner === 0 ? { kind: "solved", state: outcome.state } : { kind: "wrong" };

  const pliesLeft = 2 * movesLeft - 2;
  if (pliesLeft === 0) return { kind: "wrong" };
  const { score, move: reply } = deepSearch(outcome.state, Infinity, pliesLeft);
  return score <= pliesLeft - WIN ? { kind: "good", state: outcome.state, reply } : { kind: "wrong" };
}

/** Premiers coups qui résolvent l'énigme. */
export const solutions = (state: GameState, moves: number): Move[] =>
  legalMoves(state).filter((move) => judge(state, move, moves).kind !== "wrong");
