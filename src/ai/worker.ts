import type { GameState, Move } from "../engine/types.ts";
import { chooseMove, type Level } from "./search.ts";

export interface ThinkRequest { readonly state: GameState; readonly level: Level }

// Dans un fil séparé, la réflexion ne fige pas l'affichage.
self.onmessage = (event: MessageEvent<ThinkRequest>) => {
  const move: Move = chooseMove(event.data.state, event.data.level);
  self.postMessage(move);
};
