import { positionKey, topOf } from "./rules.ts";
import type { GameState, MoveRecord, Piece, Result, Seat } from "./types.ts";

/** Ce qu'un joueur a le droit de voir : jamais les pions recouverts. */
export interface GameView {
  /** Pion visible de chaque case. */
  readonly cells: readonly (Piece | null)[];
  readonly reserves: readonly [readonly Piece[], readonly Piece[]];
  readonly turn: Seat;
  readonly inHand: Piece | null;
  readonly lastMove: MoveRecord | null;
  readonly result: Result | null;
  /** Combien de fois la position actuelle est apparue. */
  readonly repetitions: number;
}

export function toView(state: GameState): GameView {
  return {
    cells: state.board.map(topOf),
    reserves: state.reserves,
    turn: state.turn,
    inHand: state.inHand,
    lastMove: state.lastMove,
    result: state.result,
    repetitions: state.positions[positionKey(state.board, state.turn)] ?? 1,
  };
}
