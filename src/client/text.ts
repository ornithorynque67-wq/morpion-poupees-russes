import type { Level } from "../ai/search.ts";
import type { Size } from "../engine/types.ts";
import type { Variant } from "../engine/variants.ts";
import type { RoomView, ServerErrorCode } from "../shared/protocol.ts";

export const SIZE_NAMES: Record<Size, string> = { 1: "petit", 2: "moyen", 3: "grand", 4: "géant" };
export const VARIANT_NAMES: Record<Variant, string> = { small: "3×3", large: "4×4" };
export const COLOR_NAMES = ["rouge", "or"] as const;
export const LEVEL_NAMES: Record<Level, string> = { easy: "Facile", medium: "Moyen", hard: "Difficile" };
export const COMPUTER_NAME = "L'ordinateur";

/** « de Boris », « d'Anna », « de l'ordinateur ». */
export function ofPlayer(name: string): string {
  if (name === COMPUTER_NAME) return "de l'ordinateur";
  return /^[aeiouyàâäéèêëîïôöùûü]/i.test(name) ? `d'${name}` : `de ${name}`;
}

/** « Anna 2 – 1 Boris », ou null tant qu'aucune manche n'est gagnée. */
export function scoreText({ you, players, score }: RoomView): string | null {
  const them = you === 0 ? 1 : 0;
  if (score[0] + score[1] === 0) return null;
  return `${players[you]?.name} ${score[you]} – ${score[them]} ${players[them]?.name}`;
}

export const ERROR_TEXT: Record<ServerErrorCode, string> = {
  GAME_OVER: "La partie est terminée.",
  NOT_YOUR_TURN: "Ce n'est pas votre tour.",
  UNKNOWN_PIECE: "Ce pion n'existe pas.",
  NOT_YOUR_PIECE: "Ce pion appartient à votre adversaire.",
  ALREADY_PLACED: "Ce pion est déjà sur le plateau.",
  NOT_ON_BOARD: "Ce pion est encore dans la réserve.",
  PIECE_COVERED: "Ce pion est recouvert, il ne peut pas bouger.",
  INVALID_CELL: "Cette case n'existe pas.",
  SAME_CELL: "Choisissez une autre case.",
  TOO_SMALL: "Il faut un pion strictement plus grand pour recouvrir celui-ci.",
  STALE: "Le plateau a changé entre-temps. Rejouez votre coup.",
  NO_GAME: "La partie n'a pas encore commencé.",
  BAD_MESSAGE: "Le serveur n'a pas compris ce coup. Réessayez.",
};
