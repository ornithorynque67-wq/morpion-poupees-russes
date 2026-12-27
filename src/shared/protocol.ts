import type { GameView } from "../engine/view.ts";
import { VARIANTS, type Variant } from "../engine/variants.ts";
import type { Move, MoveError, Seat } from "../engine/types.ts";

export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 6;
export const NAME_MAX_LENGTH = 16;
export const GROUP_NAME_MAX_LENGTH = 24;
export const GROUP_MAX_MEMBERS = 30;
/** Groupes pour lesquels une même partie peut compter. */
export const MAX_GROUPS = 8;
/** Jeton secret : place dans une partie, ou identité dans les classements. */
export const TOKEN_PATTERN = /^[0-9a-f]{32}$/;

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
  | { readonly type: "reaction"; readonly reaction: Reaction }
  /** Envoyé à chaque connexion : dit pour quels classements la partie peut compter. */
  | { readonly type: "identify"; readonly profile: string; readonly groups: readonly string[] };

export type ServerErrorCode = MoveError | "STALE" | "NO_GAME" | "BAD_MESSAGE";

export type ServerMessage =
  | { readonly type: "state"; readonly room: RoomView }
  | { readonly type: "reaction"; readonly seat: Seat; readonly reaction: Reaction }
  | { readonly type: "error"; readonly code: ServerErrorCode };

/** Réponse à « que puis-je faire de ce code ? ». */
export type RoomLookup =
  | { readonly status: "seated" }
  | { readonly status: "open"; readonly hostName: string; readonly variant: Variant }
  | { readonly status: "full" }
  | { readonly status: "missing" };

export type JoinResult = "joined" | "full" | "missing";

export interface GroupMember {
  readonly name: string;
  readonly wins: number;
  readonly losses: number;
  readonly draws: number;
  readonly you: boolean;
}
export type RankedMember = GroupMember & { readonly rank: number };

export type GroupLookup =
  | { readonly status: "member"; readonly name: string; readonly members: readonly RankedMember[] }
  | { readonly status: "open"; readonly name: string; readonly size: number }
  | { readonly status: "full" }
  | { readonly status: "missing" };

/** Nombre de joueurs affichés dans le classement général. */
export const RANKING_SIZE = 100;
export interface RankingView {
  readonly top: readonly RankedMember[];
  /** Ligne du joueur qui consulte, ou null s'il n'a encore terminé aucune partie à distance. */
  readonly you: RankedMember | null;
  readonly total: number;
}

export const points = (m: GroupMember) => m.wins * 3 + m.draws;

/** Classe aux points, puis aux victoires ; les ex æquo partagent leur rang. */
export function rankMembers(members: readonly GroupMember[]): RankedMember[] {
  const compare = (a: GroupMember, b: GroupMember) => points(b) - points(a) || b.wins - a.wins || a.losses - b.losses;
  return members.map((m) => ({ ...m, rank: 1 + members.filter((other) => compare(other, m) < 0).length }))
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, "fr"));
}

export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, CODE_LENGTH);
}

export function isValidCode(code: string): boolean {
  return code.length === CODE_LENGTH && [...code].every((c) => CODE_ALPHABET.includes(c));
}

function cleanText(input: unknown, maxLength: number): string {
  return typeof input === "string" ? [...input.replace(/\s+/g, " ").trim()].slice(0, maxLength).join("") : "";
}
/** Toute valeur inconnue donne le jeu d'origine. */
export const cleanVariant = (input: unknown): Variant => VARIANTS.find((v) => v === input) ?? "small";
export const cleanName = (input: unknown) => cleanText(input, NAME_MAX_LENGTH);
/** Garde les retours à la ligne. */
export const cleanMessage = (input: unknown, maxLength: number) =>
  typeof input === "string" ? [...input.trim()].slice(0, maxLength).join("") : "";
export const cleanGroupName = (input: unknown) => cleanText(input, GROUP_NAME_MAX_LENGTH);
