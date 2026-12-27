import { useCallback, useEffect } from "react";
import { variantOf } from "../../engine/variants.ts";
import type { ServerErrorCode } from "../../shared/protocol.ts";
import { ERROR_TEXT, scoreText } from "../text.ts";
import { useProgress } from "../useProgress.ts";
import { useRoom } from "../useRoom.ts";
import { Game } from "./Game.tsx";
import { Invite } from "./Invite.tsx";
import { track } from "../tracking.ts";
import { Shell, useToast } from "./Shell.tsx";

interface RoomProps { code: string; token: string; onLeave: () => void; onGone: () => void }

export function Room({ code, token, onLeave, onGone }: RoomProps) {
  const { toast, notify } = useToast();
  const onError = useCallback((error: ServerErrorCode) => notify(ERROR_TEXT[error]), [notify]);
  const { room, status, pending, reaction, play, rematch, react } = useRoom(code, token, onError);
  useProgress(room, "online", `${code}:${room?.revision}`, notify);

  useEffect(() => {
    if (status === "gone") onGone();
  }, [status, onGone]);

  const variant = room?.game && variantOf(room.game.cells);
  useEffect(() => { if (variant) track(`online_${variant}`); }, [variant]);

  const myTurn = room?.game && !room.game.result && room.game.turn === room.you;
  useEffect(() => {
    document.title = `${myTurn ? "À vous ! " : ""}Morpion à poupées russes`;
    return () => { document.title = "Morpion à poupées russes"; };
  }, [myTurn]);

  return (
    <Shell title={(room && scoreText(room)) ?? `Partie ${code}`} toast={toast} onLeave={onLeave}>
      {status === "offline" && <p className="offline" role="status">Connexion perdue. Reconnexion en cours…</p>}
      {!room && <main className="home"><p className="lead" role="status">Connexion à la partie…</p></main>}
      {room && !room.game && <Invite code={code} />}
      {room?.game && (
        <Game room={room} game={room.game} locked={pending || status !== "online"}
          onPlay={play} onRematch={rematch} reaction={reaction} onReact={react} notify={notify} />
      )}
    </Shell>
  );
}
