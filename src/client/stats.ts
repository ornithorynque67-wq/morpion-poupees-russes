import type { Level } from "../ai/search.ts";
import { variantOf } from "../engine/variants.ts";
import type { RoomView } from "../shared/protocol.ts";
import { session } from "./session.ts";

export type Mode = Level | "online";

export interface Tally { readonly wins: number; readonly losses: number; readonly draws: number }

export interface Stats {
  readonly tallies: Readonly<Record<Mode, Tally>>;
  readonly streak: number;
  readonly bestStreak: number;
  /** Victoires offertes par un dévoilement de l'adversaire. */
  readonly gifts: number;
  /** Victoires en n'ayant sorti que trois pions. */
  readonly thrifty: number;
  readonly tutorialDone: boolean;
  readonly puzzles: number;
  /** Jour de la dernière énigme résolue, voir `dayNumber`. */
  readonly lastPuzzle: number | null;
  /** Parties récentes déjà comptées : un rechargement ne les recompte pas. */
  readonly counted: readonly string[];
}

const EMPTY_TALLY: Tally = { wins: 0, losses: 0, draws: 0 };
export const EMPTY_STATS: Stats = {
  tallies: { easy: EMPTY_TALLY, medium: EMPTY_TALLY, hard: EMPTY_TALLY, online: EMPTY_TALLY },
  streak: 0, bestStreak: 0, gifts: 0, thrifty: 0, tutorialDone: false, puzzles: 0, lastPuzzle: null, counted: [],
};
const COUNTED_LIMIT = 50;

export const totalWins = (stats: Stats) => Object.values(stats.tallies).reduce((sum, t) => sum + t.wins, 0);

export interface Challenge {
  readonly title: string;
  readonly detail: string;
  readonly goal: number;
  readonly progress: (stats: Stats) => number;
}

export const CHALLENGES: readonly Challenge[] = [
  { title: "Bon élève", detail: "Terminer le tutoriel", goal: 1, progress: (s) => Number(s.tutorialDone) },
  { title: "Première poupée", detail: "Battre l'ordinateur au niveau facile", goal: 1, progress: (s) => s.tallies.easy.wins },
  { title: "Bien vu", detail: "Battre l'ordinateur au niveau moyen", goal: 1, progress: (s) => s.tallies.medium.wins },
  { title: "Maître des poupées", detail: "Battre l'ordinateur au niveau difficile", goal: 1, progress: (s) => s.tallies.hard.wins },
  { title: "Duel gagné", detail: "Gagner une partie à distance", goal: 1, progress: (s) => s.tallies.online.wins },
  { title: "Merci du cadeau", detail: "Gagner grâce à un dévoilement adverse", goal: 1, progress: (s) => s.gifts },
  { title: "Économe", detail: "Gagner en 3×3 en ne sortant que trois pions", goal: 1, progress: (s) => s.thrifty },
  { title: "Fin limier", detail: "Résoudre cinq énigmes du jour", goal: 5, progress: (s) => s.puzzles },
  { title: "En feu", detail: "Gagner trois parties d'affilée", goal: 3, progress: (s) => s.bestStreak },
  { title: "Collectionneur", detail: "Gagner vingt parties", goal: 20, progress: totalWins },
];

export const isDone = (challenge: Challenge, stats: Stats) => challenge.progress(stats) >= challenge.goal;

/** Ajoute une partie terminée. Renvoie les mêmes statistiques si elle est déjà comptée. */
export function countGame(stats: Stats, mode: Mode, gameKey: string, room: RoomView): Stats {
  const game = room.game;
  if (!game?.result || stats.counted.includes(gameKey)) return stats;
  const { result } = game;
  const won = result.kind === "win" && result.winner === room.you;
  const outcome: keyof Tally = result.kind === "draw" ? "draws" : won ? "wins" : "losses";
  const tally = stats.tallies[mode];
  const streak = won ? stats.streak + 1 : 0;
  return {
    ...stats,
    tallies: { ...stats.tallies, [mode]: { ...tally, [outcome]: tally[outcome] + 1 } },
    streak,
    bestStreak: Math.max(stats.bestStreak, streak),
    gifts: stats.gifts + Number(won && result.kind === "win" && result.reason === "reveal"),
    thrifty: stats.thrifty + Number(won && variantOf(game.cells) === "small" && game.reserves[room.you].length === 3),
    counted: [...stats.counted, gameKey].slice(-COUNTED_LIMIT),
  };
}

/** Enregistre et renvoie les défis tout juste réussis. */
export function saveProgress(update: (stats: Stats) => Stats): readonly Challenge[] {
  const before = session.stats();
  const after = update(before);
  if (after === before) return [];
  session.saveStats(after);
  return CHALLENGES.filter((c) => !isDone(c, before) && isDone(c, after));
}
