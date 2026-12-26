import { useCallback, useEffect, useRef, useState } from "react";
import type { Move } from "../engine/types.ts";
import type { RoomView, ServerErrorCode } from "../shared/protocol.ts";
import { Connection } from "./connection.ts";

export type LinkStatus = "connecting" | "online" | "offline" | "gone";

export function useRoom(code: string, token: string, onError: (code: ServerErrorCode) => void) {
  const [room, setRoom] = useState<RoomView | null>(null);
  const [status, setStatus] = useState<LinkStatus>("connecting");
  /** Un coup est parti, la réponse du serveur n'est pas encore arrivée. */
  const [pending, setPending] = useState(false);
  const connection = useRef<Connection | null>(null);
  const errorHandler = useRef(onError);
  errorHandler.current = onError;

  useEffect(() => {
    const link = new Connection(code, token, {
      onStatus(next) {
        setStatus(next);
        if (next !== "online") setPending(false);
      },
      onMessage(message) {
        if (message.type === "state") {
          setRoom((previous) => {
            if (previous?.revision !== message.room.revision) setPending(false);
            return message.room;
          });
        } else {
          setPending(false);
          errorHandler.current(message.code);
        }
      },
    });
    connection.current = link;
    return () => link.stop();
  }, [code, token]);

  const play = useCallback((move: Move, revision: number) => {
    if (connection.current?.send({ type: "move", revision, move })) setPending(true);
  }, []);
  const rematch = useCallback(() => void connection.current?.send({ type: "rematch" }), []);

  return { room, status, pending, play, rematch };
}
