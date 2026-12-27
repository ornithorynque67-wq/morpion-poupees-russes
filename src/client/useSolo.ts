import { useCallback, useEffect, useState } from "react";
import type { Level } from "../ai/search.ts";
import type { ThinkRequest } from "../ai/worker.ts";
// Intégré au fichier principal : une mise en ligne ne peut pas le faire disparaître en pleine partie.
import ThinkWorker from "../ai/worker.ts?worker&inline";
import { addWin, applyMove, createGame, opponentOf } from "../engine/rules.ts";
import type { GameState, Move, MoveError, Seat } from "../engine/types.ts";
import { variantOf, type Variant } from "../engine/variants.ts";
import { toView } from "../engine/view.ts";
import type { RoomView } from "../shared/protocol.ts";
import { newToken, session } from "./session.ts";
import { COMPUTER_NAME } from "./text.ts";

export interface SoloGame {
  readonly id: string;
  readonly level: Level;
  readonly starter: Seat;
  readonly game: GameState;
  readonly revision: number;
  readonly score: readonly [number, number];
}

const HUMAN: Seat = 0;
const COMPUTER: Seat = 1;
/** Laisse au joueur le temps de voir son propre pion se poser. */
const MIN_THINKING_MS = 900;

export function newSoloGame(level: Level, variant: Variant = "small"): SoloGame {
  const starter: Seat = Math.random() < 0.5 ? HUMAN : COMPUTER;
  return { id: newToken(), level, starter, game: createGame(starter, variant), revision: 0, score: [0, 0] };
}

const advance = (solo: SoloGame, game: GameState): SoloGame =>
  ({ ...solo, game, revision: solo.revision + 1, score: addWin(solo.score, game.result) });

/** Partie contre l'ordinateur, avec la même interface que `useRoom`. */
export function useSolo(onError: (error: MoveError) => void) {
  const [solo, setSolo] = useState(() => session.solo() ?? newSoloGame("medium"));
  const { game, level, revision } = solo;

  useEffect(() => session.saveSolo(solo), [solo]);

  useEffect(() => {
    if (game.result || game.turn !== COMPUTER) return;
    const startedAt = performance.now();
    let timer = 0;
    const thinker = new ThinkWorker();
    thinker.onmessage = ({ data: move }: MessageEvent<Move>) => {
      timer = window.setTimeout(() => {
        const outcome = applyMove(game, COMPUTER, move);
        if (outcome.ok) setSolo(advance(solo, outcome.state));
      }, Math.max(0, MIN_THINKING_MS - (performance.now() - startedAt)));
    };
    thinker.postMessage({ state: game, level } satisfies ThinkRequest);
    return () => {
      thinker.terminate();
      clearTimeout(timer);
    };
  }, [solo, game, level]);

  const play = useCallback((move: Move) => {
    const outcome = applyMove(game, HUMAN, move);
    if (outcome.ok) setSolo(advance(solo, outcome.state));
    else onError(outcome.error);
  }, [solo, game, onError]);

  const rematch = useCallback(() => {
    const starter = opponentOf(solo.starter);
    setSolo({ ...solo, starter, game: createGame(starter, variantOf(game.board)), revision: revision + 1 });
  }, [solo, game, revision]);

  const room: RoomView = {
    code: "",
    you: HUMAN,
    players: [
      { name: session.name() || "Vous", connected: true },
      { name: COMPUTER_NAME, connected: true },
    ],
    game: toView(game),
    revision,
    rematch: [false, false],
    score: solo.score,
  };
  return { room, level, gameId: `${solo.id}:${revision}`, play, rematch };
}
