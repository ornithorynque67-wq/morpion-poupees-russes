import type { GameView } from "../engine/view.ts";
import type { Move, MoveError, Seat } from "../engine/types.ts";

export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 6;
export const NAME_MAX_LENGTH = 16;

/** Réactions que les joueurs peuvent s'envoyer. */
export const REACTIONS = ["😂", "😱", "👏", "🤔", "😭", "👋"] as const;
export type Reaction = (typeof REACTIONS)[number];

/** Sous-protocole WebSocket ; le jeton du joueur est transmis juste après. */
export const WS_PROTOCOL = "morpion";
export const PING = "ping";
export const PONG = "pong";

/** Codes de fermeture au-delà desquels il est inutile de se reconnecter. */
export const CLOSE_UNAUTHORIZED = 4001;
export const CLOSE_EXPIRED = 4004;

export interface PlayerView {
  readonly name: string;
  readonly connected: boolean;
}

export interface RoomView {
  readonly code: string;
  readonly you: Seat;
  readonly players: readonly [PlayerView, PlayerView | null];
  /** Null tant que le deuxième joueur n'est pas arrivé. */
  readonly game: GameView | null;
  /** Augmente à chaque coup et à chaque nouvelle manche. */
  readonly revision: number;
  readonly rematch: readonly [boolean, boolean];
  /** Manches gagnées par chacun depuis le début de la partie. */
  readonly score: readonly [number, number];
}

export type ClientMessage =
  | { readonly type: "move"; readonly revision: number; readonly move: Move }
  | { readonly type: "rematch" }
  | { readonly type: "reaction"; readonly reaction: Reaction };

export type ServerErrorCode = MoveError | "STALE" | "NO_GAME" | "BAD_MESSAGE";

export type ServerMessage =
  | { readonly type: "state"; readonly room: RoomView }
  | { readonly type: "reaction"; readonly seat: Seat; readonly reaction: Reaction }
  | { readonly type: "error"; readonly code: ServerErrorCode };

/** Réponse à « que puis-je faire de ce code ? ». */
export type RoomLookup =
  | { readonly status: "seated" }
  | { readonly status: "open"; readonly hostName: string }
  | { readonly status: "full" }
  | { readonly status: "missing" };

export type JoinResult = "joined" | "full" | "missing";

export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, CODE_LENGTH);
}

export function isValidCode(code: string): boolean {
  return code.length === CODE_LENGTH && [...code].every((c) => CODE_ALPHABET.includes(c));
}

export function cleanName(input: unknown): string {
  return typeof input === "string"
    ? [...input.replace(/\s+/g, " ").trim()].slice(0, NAME_MAX_LENGTH).join("")
    : "";
}
