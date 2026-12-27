import { useCallback, useEffect } from "react";
import type { MoveError } from "../../engine/types.ts";
import { variantOf } from "../../engine/variants.ts";
import { ERROR_TEXT, LEVEL_NAMES, scoreText } from "../text.ts";
import { useProgress } from "../useProgress.ts";
import { useSolo } from "../useSolo.ts";
import { Game } from "./Game.tsx";
import { track } from "../tracking.ts";
import { Shell, useToast } from "./Shell.tsx";

export function Solo({ onLeave }: { onLeave: () => void }) {
  const { toast, notify } = useToast();
  const onError = useCallback((error: MoveError) => notify(ERROR_TEXT[error]), [notify]);
  const { room, level, gameId, play, rematch } = useSolo(onError);
  useProgress(room, level, gameId, notify);
  const variant = variantOf(room.game!.cells);
  useEffect(() => track(`solo_${variant}`), [variant]);
  return (
    <Shell title={scoreText(room) ?? `Niveau ${LEVEL_NAMES[level].toLowerCase()}`} toast={toast} onLeave={onLeave}>
      <Game room={room} game={room.game!} locked={false} onPlay={play} onRematch={rematch} notify={notify} />
    </Shell>
  );
}
