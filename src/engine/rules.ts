import type {
  GameState, Line, Move, MoveError, MoveOutcome, Piece, Result, Seat, Size, Stack,
} from "./types.ts";

export const CELL_COUNT = 9;
export const REPETITIONS_FOR_DRAW = 3;

export const LINES: readonly Line[] = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export const opponentOf = (seat: Seat): Seat => (seat === 0 ? 1 : 0);

export const topOf = (stack: Stack): Piece | null => stack[stack.length - 1] ?? null;

/** Score mis à jour après une manche ; un nul ne rapporte rien. */
export const addWin = (score: readonly [number, number], result: Result | null): readonly [number, number] =>
  result?.kind === "win"
    ? [score[0] + Number(result.winner === 0), score[1] + Number(result.winner === 1)]
    : score;

/** Un pion va sur une case vide ou recouvre un pion strictement plus petit. */
export const canLandOn = (piece: Piece, visible: Piece | null): boolean =>
  visible === null || piece.size > visible.size;

/** Lignes de trois pions visibles appartenant à `seat`. */
export function completedLines(board: readonly Stack[], seat: Seat): Line[] {
  return LINES.filter((line) => line.every((cell) => topOf(board[cell])?.owner === seat));
}

/** Identifie une position complète : piles entières, pions cachés compris, et trait. */
export function positionKey(board: readonly Stack[], turn: Seat): string {
  const cells = board.map((stack) => stack.map((p) => `${p.owner}${p.size}`).join("."));
  return `${turn}|${cells.join("/")}`;
}

function createReserve(owner: Seat): Piece[] {
  const sizes: Size[] = [1, 2, 3];
  return sizes.flatMap((size) => ["a", "b"].map((copy) => ({ id: `${owner}-${size}${copy}`, owner, size })));
}

export function createGame(starter: Seat): GameState {
  const board: Stack[] = Array.from({ length: CELL_COUNT }, () => []);
  return {
    board,
    reserves: [createReserve(0), createReserve(1)],
    turn: starter,
    inHand: null,
    positions: { [positionKey(board, starter)]: 1 },
    lastMove: null,
    result: null,
  };
}

/** Localise le pion joué et vérifie que le coup est légal, sans rien modifier. */
function checkMove(
  state: GameState, seat: Seat, move: Move,
): { piece: Piece; from: number | null } | { error: MoveError } {
  if (state.result) return { error: "GAME_OVER" };
  if (state.turn !== seat) return { error: "NOT_YOUR_TURN" };
  if (!Number.isInteger(move.to) || move.to < 0 || move.to >= CELL_COUNT) return { error: "INVALID_CELL" };

  const inReserve = state.reserves.flat().find((p) => p.id === move.pieceId);
  const from = state.board.findIndex((stack) => stack.some((p) => p.id === move.pieceId));
  const piece = inReserve ?? state.board[from]?.find((p) => p.id === move.pieceId);

  if (!piece) return { error: "UNKNOWN_PIECE" };
  if (piece.owner !== seat) return { error: "NOT_YOUR_PIECE" };

  if (move.kind === "place") {
    if (!inReserve) return { error: "ALREADY_PLACED" };
  } else {
    if (inReserve) return { error: "NOT_ON_BOARD" };
    if (topOf(state.board[from])?.id !== piece.id) return { error: "PIECE_COVERED" };
    if (from === move.to) return { error: "SAME_CELL" };
  }
  if (!canLandOn(piece, topOf(state.board[move.to]))) return { error: "TOO_SMALL" };

  return { piece, from: inReserve ? null : from };
}

/**
 * Joue un coup et renvoie le nouvel état. L'état reçu n'est jamais modifié.
 *
 * Ordre de résolution d'un déplacement :
 *   1. le pion est soulevé, ce qui dévoile éventuellement un pion ;
 *   2. si une ligne adverse est alors visible, l'adversaire gagne
 *      immédiatement : le pion n'est pas reposé, donc ni un blocage ni une
 *      ligne du joueur ne peuvent changer l'issue ;
 *   3. sinon le pion est posé, et l'on cherche une ligne du joueur ;
 *   4. sinon l'on cherche une triple répétition.
 */
export function applyMove(state: GameState, seat: Seat, move: Move): MoveOutcome {
  const checked = checkMove(state, seat, move);
  if ("error" in checked) return { ok: false, error: checked.error };

  const { piece, from } = checked;
  const opponent = opponentOf(seat);
  const board: Stack[] = [...state.board];
  const lastMove = { seat, kind: move.kind, pieceId: piece.id, from, to: move.to };

  if (from !== null) {
    board[from] = board[from].slice(0, -1);
    const revealed = completedLines(board, opponent);
    if (revealed.length > 0) {
      return {
        ok: true,
        state: {
          ...state, board, lastMove, inHand: piece,
          result: { kind: "win", winner: opponent, reason: "reveal", lines: revealed },
        },
      };
    }
  }

  board[move.to] = [...board[move.to], piece];
  const withoutPiece = (reserve: readonly Piece[]) => reserve.filter((p) => p.id !== piece.id);
  const reserves = [withoutPiece(state.reserves[0]), withoutPiece(state.reserves[1])] as const;

  const lines = completedLines(board, seat);
  if (lines.length > 0) {
    return {
      ok: true,
      state: {
        ...state, board, reserves, lastMove,
        result: { kind: "win", winner: seat, reason: "alignment", lines },
      },
    };
  }

  // Une pose est irréversible : aucune position antérieure ne peut revenir.
  const history = from === null ? {} : state.positions;
  const key = positionKey(board, opponent);
  const count = (history[key] ?? 0) + 1;
  return {
    ok: true,
    state: {
      ...state, board, reserves, lastMove,
      turn: opponent,
      positions: { ...history, [key]: count },
      result: count >= REPETITIONS_FOR_DRAW ? { kind: "draw", reason: "repetition" } : null,
    },
  };
}
