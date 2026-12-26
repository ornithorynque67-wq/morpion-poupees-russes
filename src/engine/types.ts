/** Place d'un joueur dans la partie : 0 (rouge) ou 1 (or). */
export type Seat = 0 | 1;

/** 1 = petit, 2 = moyen, 3 = grand. */
export type Size = 1 | 2 | 3;

export interface Piece {
  readonly id: string;
  readonly owner: Seat;
  readonly size: Size;
}

/** Pile d'une case, du pion le plus enfoui au pion visible (dernier élément). */
export type Stack = readonly Piece[];

export type Move =
  | { readonly kind: "place"; readonly pieceId: string; readonly to: number }
  | { readonly kind: "move"; readonly pieceId: string; readonly to: number };

export interface MoveRecord {
  readonly seat: Seat;
  readonly kind: Move["kind"];
  readonly pieceId: string;
  /** Case de départ, ou null si le pion vient de la réserve. */
  readonly from: number | null;
  readonly to: number;
}

export type Line = readonly [number, number, number];

export type Result =
  | {
      readonly kind: "win";
      readonly winner: Seat;
      /** "reveal" : la ligne a été dévoilée par l'adversaire du gagnant. */
      readonly reason: "alignment" | "reveal";
      readonly lines: readonly Line[];
    }
  | { readonly kind: "draw"; readonly reason: "repetition" };

export interface GameState {
  readonly board: readonly Stack[];
  readonly reserves: readonly [readonly Piece[], readonly Piece[]];
  readonly turn: Seat;
  /**
   * Pion soulevé qui n'a jamais été reposé, parce que son départ a donné
   * la victoire à l'adversaire. Conservé pour qu'aucun pion ne disparaisse.
   */
  readonly inHand: Piece | null;
  /** Nombre d'apparitions de chaque position depuis la dernière pose. */
  readonly positions: Readonly<Record<string, number>>;
  readonly lastMove: MoveRecord | null;
  readonly result: Result | null;
}

export type MoveError =
  | "GAME_OVER"
  | "NOT_YOUR_TURN"
  | "UNKNOWN_PIECE"
  | "NOT_YOUR_PIECE"
  | "ALREADY_PLACED"
  | "NOT_ON_BOARD"
  | "PIECE_COVERED"
  | "INVALID_CELL"
  | "SAME_CELL"
  | "TOO_SMALL";

export type MoveOutcome =
  | { readonly ok: true; readonly state: GameState }
  | { readonly ok: false; readonly error: MoveError };
