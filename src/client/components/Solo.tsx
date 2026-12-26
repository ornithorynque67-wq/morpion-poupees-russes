import { useCallback } from "react";
import type { MoveError } from "../../engine/types.ts";
import { ERROR_TEXT, LEVEL_NAMES } from "../text.ts";
import { useSolo } from "../useSolo.ts";
import { Game } from "./Game.tsx";
import { Shell, useToast } from "./Shell.tsx";

export function Solo({ onLeave }: { onLeave: () => void }) {
  const { toast, notify } = useToast();
  const onError = useCallback((error: MoveError) => notify(ERROR_TEXT[error]), [notify]);
  const { room, level, play, rematch } = useSolo(onError);
  return (
    <Shell title={`Niveau ${LEVEL_NAMES[level].toLowerCase()}`} toast={toast} onLeave={onLeave}>
      <Game room={room} game={room.game!} locked={false} onPlay={play} onRematch={rematch} notify={notify} />
    </Shell>
  );
}
