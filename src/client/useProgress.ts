import { useEffect } from "react";
import type { RoomView } from "../shared/protocol.ts";
import { countGame, saveProgress, type Challenge, type Mode } from "./stats.ts";

export const announce = (challenges: readonly Challenge[]) =>
  `Défi réussi : ${challenges.map((c) => c.title).join(", ")} 🏆`;

/** Compte chaque partie terminée une seule fois et annonce les défis réussis. */
export function useProgress(room: RoomView | null, mode: Mode, gameId: string, notify: (text: string) => void): void {
  useEffect(() => {
    if (!room?.game?.result) return;
    const achieved = saveProgress((stats) => countGame(stats, mode, gameId, room));
    if (achieved.length === 0) return;
    // Laisse d'abord voir la fin de la partie.
    setTimeout(() => notify(announce(achieved)), 1800);
  }, [room, mode, gameId, notify]);
}
