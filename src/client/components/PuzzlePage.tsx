import { useEffect, useState } from "react";
import { applyMove } from "../../engine/rules.ts";
import type { Move } from "../../engine/types.ts";
import { toView } from "../../engine/view.ts";
import { dayNumber, judge, loadPosition, puzzleOfDay, solutions } from "../../puzzle/puzzle.ts";
import type { RoomView } from "../../shared/protocol.ts";
import { session } from "../session.ts";
import { saveProgress } from "../stats.ts";
import { ERROR_TEXT } from "../text.ts";
import { announce } from "../useProgress.ts";
import { pieceLabel } from "./Doll.tsx";
import { Game } from "./Game.tsx";
import { track } from "../tracking.ts";
import { Shell, useToast } from "./Shell.tsx";

const ERRORS_BEFORE_HINT = 2;
const REPLY_DELAY_MS = 1000;

export function PuzzlePage({ onLeave }: { onLeave: () => void }) {
  const { toast, notify, clear } = useToast();
  const [day] = useState(() => dayNumber(new Date()));
  const [puzzle] = useState(() => puzzleOfDay(day));
  const [already] = useState(() => session.stats().lastPuzzle === day);
  const [start] = useState(() => loadPosition(puzzle.position));
  const [{ game, left, revision, reply }, setPlay] = useState(
    { game: start, left: puzzle.moves as number, revision: 0, reply: null as Move | null });
  const [errors, setErrors] = useState(0);
  const solved = game.result?.kind === "win" && game.result.winner === 0;

  useEffect(() => track("puzzle"), []);

  // La réponse adverse arrive après l'animation du coup du joueur.
  useEffect(() => {
    if (!reply) return;
    const timer = setTimeout(() => {
      const outcome = applyMove(game, 1, reply);
      if (outcome.ok) setPlay({ game: outcome.state, left: left - 1, revision: revision + 1, reply: null });
    }, REPLY_DELAY_MS);
    return () => clearTimeout(timer);
  }, [game, left, revision, reply]);

  useEffect(() => {
    if (!solved) return;
    const achieved = saveProgress((stats) =>
      stats.lastPuzzle === day ? stats : { ...stats, lastPuzzle: day, puzzles: stats.puzzles + 1 });
    if (achieved.length > 0) setTimeout(() => notify(announce(achieved)), 1800);
  }, [solved, day, notify]);

  function play(move: Move) {
    const outcome = applyMove(game, 0, move);
    if (!outcome.ok) return notify(ERROR_TEXT[outcome.error]);
    const verdict = judge(game, move, left);
    if (verdict.kind === "wrong") {
      setErrors(errors + 1);
      const { result } = outcome.state;
      return notify(result?.kind === "win" && result.winner === 1
        ? "Aïe ! Ce coup dévoilerait une ligne adverse."
        : left === 1 ? "Ce coup ne gagne pas. Cherchez encore." : "L'adversaire peut s'en sortir. Cherchez encore.");
    }
    clear();
    setPlay({
      game: verdict.state, left, revision: revision + 1,
      reply: verdict.kind === "good" ? verdict.reply : null,
    });
  }

  function hint() {
    const move = solutions(game, left)[0];
    const piece = [...game.reserves[0], ...game.board.flat()].find((p) => p.id === move.pieceId)!;
    notify(`Jouez un ${pieceLabel(piece)} ${move.kind === "place" ? "de votre réserve" : "déjà sur le plateau"}.`);
  }

  function restart() {
    setErrors(0);
    setPlay({ game: start, left: puzzle.moves, revision: revision + 1, reply: null });
  }

  const room: RoomView = {
    code: "", you: 0, revision, game: toView(game), rematch: [false, false], score: [0, 0],
    players: [{ name: "Vous", connected: true }, { name: "Adversaire", connected: true }],
  };
  const title = solved ? "Résolue !" : left === 1 ? "Gagnez maintenant" : `Gagnez en ${left} coups`;
  const detail = solved
    ? "Bravo ! Une nouvelle énigme vous attend demain."
    : reply ? "Bien vu ! L'adversaire se défend…"
      : already && left === puzzle.moves ? "Déjà résolue aujourd'hui. Vous pouvez la refaire."
        : "Quoi que fasse l'adversaire. Les pions cachés sont montrés en miniature.";

  return (
    <Shell title="Énigme du jour" toast={toast} onLeave={onLeave}>
      <Game room={room} game={room.game!} under={game.board.map((stack) => stack.slice(0, -1))}
        locked={reply !== null || solved} onPlay={play} notify={notify}
        banner={
          <div className="status status-lesson">
            <div role="status">
              <p className="status-title">{title}</p>
              <p className="status-detail">{detail}</p>
            </div>
            {solved && <button className="button" onClick={restart}>Revoir</button>}
            {!solved && errors >= ERRORS_BEFORE_HINT && !reply && <button className="button" onClick={hint}>Indice</button>}
          </div>
        } />
    </Shell>
  );
}
