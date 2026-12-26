import { useCallback, useEffect, useState } from "react";
import type { ServerErrorCode } from "../../shared/protocol.ts";
import { ERROR_TEXT } from "../text.ts";
import { useRoom } from "../useRoom.ts";
import { Game } from "./Game.tsx";
import { Invite } from "./Invite.tsx";
import { RulesButton } from "./Rules.tsx";

interface RoomProps { code: string; token: string; onLeave: () => void; onGone: () => void }

export function Room({ code, token, onLeave, onGone }: RoomProps) {
  const [toast, setToast] = useState<{ text: string; id: number } | null>(null);
  const notify = useCallback((text: string) => setToast({ text, id: Date.now() }), []);
  const onError = useCallback((error: ServerErrorCode) => notify(ERROR_TEXT[error]), [notify]);
  const { room, status, pending, play, rematch } = useRoom(code, token, onError);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (status === "gone") onGone();
  }, [status, onGone]);

  const myTurn = room?.game && !room.game.result && room.game.turn === room.you;
  useEffect(() => {
    document.title = `${myTurn ? "À vous ! " : ""}Morpion à poupées russes`;
    return () => { document.title = "Morpion à poupées russes"; };
  }, [myTurn]);

  return (
    <div className="room">
      <header className="topbar">
        <button className="link" onClick={onLeave}>Accueil</button>
        <span className="topbar-code">Partie {code}</span>
        <RulesButton className="link" />
      </header>
      {status === "offline" && <p className="offline" role="status">Connexion perdue. Reconnexion en cours…</p>}
      {!room && <main className="home"><p className="lead" role="status">Connexion à la partie…</p></main>}
      {room && !room.game && <Invite code={code} />}
      {room?.game && (
        <Game room={room} game={room.game} locked={pending || status !== "online"}
          onPlay={play} onRematch={rematch} notify={notify} />
      )}
      <div className="toast-zone" role="alert">{toast && <p key={toast.id} className="toast">{toast.text}</p>}</div>
    </div>
  );
}
