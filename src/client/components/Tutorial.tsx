import { useEffect, useState } from "react";
import { applyMove } from "../../engine/rules.ts";
import type { Move } from "../../engine/types.ts";
import { toView } from "../../engine/view.ts";
import type { RoomView } from "../../shared/protocol.ts";
import { LESSONS } from "../lessons.ts";
import { saveProgress } from "../stats.ts";
import { ERROR_TEXT } from "../text.ts";
import { announce } from "../useProgress.ts";
import { track } from "../tracking.ts";
import { Game } from "./Game.tsx";
import { Shell, useToast } from "./Shell.tsx";

export function Tutorial({ onLeave }: { onLeave: () => void }) {
  const { toast, notify, clear } = useToast();
  const [{ step, game, revision, done }, setState] = useState(
    { step: 0, game: LESSONS[0].start, revision: 0, done: false });
  const lesson = LESSONS[step];
  const last = step === LESSONS.length - 1;

  useEffect(() => track("tutorial"), []);

  function play(move: Move) {
    const outcome = applyMove(game, 0, move);
    if (!outcome.ok) return notify(ERROR_TEXT[outcome.error]);
    if (!lesson.accepts(game, move, outcome.state)) return notify(lesson.hint);
    clear();
    setState({ step, game: outcome.state, revision: revision + 1, done: true });
    if (!last) return;
    const achieved = saveProgress((stats) => (stats.tutorialDone ? stats : { ...stats, tutorialDone: true }));
    if (achieved.length > 0) setTimeout(() => notify(announce(achieved)), 1500);
  }

  function advance() {
    if (last) return onLeave();
    setState({ step: step + 1, game: LESSONS[step + 1].start, revision: revision + 1, done: false });
  }

  const room: RoomView = {
    code: "", you: 0, revision, game: toView(game), rematch: [false, false], score: [0, 0],
    players: [{ name: "Vous", connected: true }, { name: "Adversaire", connected: true }],
  };

  return (
    <Shell title={`Tutoriel ${step + 1} sur ${LESSONS.length}`} toast={toast} onLeave={onLeave}>
      {/* La clé repart d'un plateau neuf à chaque leçon, sans animer la transition. */}
      <Game key={step} room={room} game={room.game!} locked={done} onPlay={play} notify={notify}
        banner={
          <div className="status status-lesson">
            <div role="status">
              <p className="status-title">{lesson.title}</p>
              <p className="status-detail">{done ? lesson.success : lesson.task}</p>
            </div>
            {done && <button className="button primary" onClick={advance}>{last ? "Terminer" : "Continuer"}</button>}
          </div>
        } />
    </Shell>
  );
}
