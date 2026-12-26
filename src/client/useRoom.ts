import { useCallback, useEffect, useRef, useState } from "react";
import type { Move, Seat } from "../engine/types.ts";
import { MAX_GROUPS, type Reaction, type RoomView, type ServerErrorCode } from "../shared/protocol.ts";
import { Connection } from "./connection.ts";
import { session } from "./session.ts";

export type LinkStatus = "connecting" | "online" | "offline" | "gone";

/** Dernière réaction reçue ; `id` distingue deux envois identiques. */
export interface SeenReaction { readonly seat: Seat; readonly reaction: Reaction; readonly id: number }

export function useRoom(code: string, token: string, onError: (code: ServerErrorCode) => void) {
  const [room, setRoom] = useState<RoomView | null>(null);
  const [status, setStatus] = useState<LinkStatus>("connecting");
  /** Un coup est parti, la réponse du serveur n'est pas encore arrivée. */
  const [pending, setPending] = useState(false);
  const [reaction, setReaction] = useState<SeenReaction | null>(null);
  const connection = useRef<Connection | null>(null);
  const errorHandler = useRef(onError);
  errorHandler.current = onError;

  useEffect(() => {
    const link = new Connection(code, token, {
      greeting: () => ({
        type: "identify",
        profile: session.profile(),
        groups: session.groups().slice(0, MAX_GROUPS).map((g) => g.code),
      }),
      onStatus(next) {
        setStatus(next);
        if (next !== "online") setPending(false);
      },
      onMessage(message) {
        if (message.type === "state") {
          setRoom((previous) => {
            if (previous?.revision !== message.room.revision) setPending(false);
            // Pendant une mise en ligne, un serveur plus ancien peut répondre sans score.
            return { ...message.room, score: message.room.score ?? [0, 0] };
          });
        } else if (message.type === "reaction") {
          setReaction((previous) => ({ seat: message.seat, reaction: message.reaction, id: (previous?.id ?? 0) + 1 }));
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

  const react = useCallback((next: Reaction) => void connection.current?.send({ type: "reaction", reaction: next }), []);

  return { room, status, pending, reaction, play, rematch, react };
}
