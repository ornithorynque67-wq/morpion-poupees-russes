import { createGame, topOf } from "../engine/rules.ts";
import type { GameState, Move, Piece } from "../engine/types.ts";

/** Position de départ d'une leçon : `stacks` donne, par case, les pions du dessous au dessus. */
function setup(stacks: Record<number, string[]>): GameState {
  const start = createGame(0);
  const find = (id: string): Piece => start.reserves.flat().find((p) => p.id === id)!;
  const used = Object.values(stacks).flat();
  const left = (seat: 0 | 1) => start.reserves[seat].filter((p) => !used.includes(p.id));
  return {
    ...start,
    board: start.board.map((_, cell) => (stacks[cell] ?? []).map(find)),
    reserves: [left(0), left(1)],
    positions: {},
  };
}

export interface Lesson {
  readonly title: string;
  readonly task: string;
  readonly start: GameState;
  /** Le coup joué est-il celui que la leçon attend ? */
  readonly accepts: (before: GameState, move: Move, after: GameState) => boolean;
  readonly hint: string;
  readonly success: string;
}

const winner = (state: GameState) => (state.result?.kind === "win" ? state.result.winner : null);
const TRAP = { 1: ["1-2a", "0-3a"], 0: ["1-1a"], 2: ["1-1b"], 6: ["0-1a"], 7: ["0-2a"] };

export const LESSONS: readonly Lesson[] = [
  {
    title: "Poser",
    task: "Touchez un pion de votre réserve, puis une case du plateau.",
    start: setup({}),
    accepts: () => true,
    hint: "",
    success: "Bien joué ! Vous avez 2 petits (bébés), 2 moyens et 2 grands (à couronne).",
  },
  {
    title: "Recouvrir",
    task: "Un pion avale tout pion plus petit. Recouvrez le pion moyen adverse.",
    start: setup({ 4: ["1-2a"], 0: ["0-1a"] }),
    accepts: (_, move) => move.to === 4,
    hint: "Choisissez un grand pion, puis la case du centre.",
    success: "Avalé ! Le pion adverse est toujours là, caché dessous.",
  },
  {
    title: "Déplacer",
    task: "Vous pouvez aussi bouger un pion déjà posé. Déplacez-en un.",
    start: setup({ 0: ["0-2a"], 8: ["0-3a"], 4: ["1-2a"] }),
    accepts: (_, move) => move.kind === "move",
    hint: "Touchez un de vos pions rouges sur le plateau, pas dans la réserve.",
    success: "Parfait. Seuls les pions visibles peuvent bouger.",
  },
  {
    title: "Aligner",
    task: "Trois pions visibles alignés, et c'est gagné. À vous !",
    start: setup({ 0: ["0-1a"], 4: ["0-3a"], 8: ["1-2a"], 2: ["1-1a"], 3: ["1-3a"] }),
    accepts: (_, __, after) => winner(after) === 0,
    hint: "Regardez la diagonale : il faut recouvrir le pion en bas à droite.",
    success: "Victoire ! Recouvrir permet aussi de prendre une case.",
  },
  {
    title: "Le piège",
    task: "Tentant : déplacez votre grand pion du haut en bas à droite.",
    start: setup(TRAP),
    accepts: (_, move, after) => move.to === 8 && winner(after) === 1,
    hint: "Pour cette leçon, déplacez le grand pion du haut vers la case en bas à droite.",
    success: "Perdu ! En partant, il a dévoilé un pion adverse, donc sa ligne. L'adversaire gagne aussitôt.",
  },
  {
    title: "Déjouer le piège",
    task: "Même position. Gagnez sans soulever le grand pion du haut.",
    start: setup(TRAP),
    accepts: (before, _, after) => winner(after) === 0 && topOf(before.board[1])?.id === "0-3a",
    hint: "Posez plutôt un pion de votre réserve en bas à droite.",
    success: "Vous savez tout ! Souvenez-vous toujours de ce qui se cache dessous.",
  },
];
