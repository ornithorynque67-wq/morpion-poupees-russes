import { useEffect, useRef } from "react";
import type { Seat } from "../engine/types.ts";
import type { GameView } from "../engine/view.ts";
import { sounds } from "./sound.ts";
import type { SeenReaction } from "./useRoom.ts";

/** Joue les sons d'un coup, et d'un seul : pas ceux d'une partie que l'on rouvre. */
export function useGameSounds(game: GameView, revision: number, you: Seat, reaction: SeenReaction | null): void {
  const heard = useRef({ revision, cells: game.cells });
  useEffect(() => {
    const before = heard.current;
    if (before.revision === revision) return;
    heard.current = { revision, cells: game.cells };
    const move = game.lastMove;
    if (!move) return;

    const landed = game.cells[move.to];
    const revealed = move.from !== null && game.cells[move.from] !== null;
    if (revealed) sounds.reveal();
    if (!game.inHand && landed) {
      if (before.cells[move.to]) sounds.swallow(landed.size);
      else sounds.place(landed.size);
    }
    if (game.result?.kind === "draw") sounds.draw();
    else if (game.result) (game.result.winner === you ? sounds.win : sounds.lose)();
  }, [game, revision, you]);

  const reactionId = reaction?.id ?? 0;
  const lastReaction = useRef(reactionId);
  useEffect(() => {
    if (lastReaction.current === reactionId) return;
    lastReaction.current = reactionId;
    sounds.reaction();
  }, [reactionId]);
}
