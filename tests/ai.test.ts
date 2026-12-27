import { describe, expect, it } from "vitest";
import { chooseMove, legalMoves, type Level } from "../src/ai/search.ts";
import { deepSearch, WIN } from "../src/ai/deep.ts";
import { applyMove, createGame, positionKey } from "../src/engine/rules.ts";
import type { GameState, Move, Piece, Seat, Size } from "../src/engine/types.ts";

const piece = (id: string): Piece => ({ id, owner: Number(id[0]) as Seat, size: Number(id[2]) as Size });
const ALL_IDS = [0, 1].flatMap((o) => [1, 2, 3].flatMap((s) => ["a", "b"].map((c) => `${o}-${s}${c}`)));

function position(turn: Seat, stacks: Record<number, string[]>): GameState {
  const used = Object.values(stacks).flat();
  const reserve = (o: Seat) => ALL_IDS.map(piece).filter((p) => p.owner === o && !used.includes(p.id));
  return {
    ...createGame(turn),
    board: Array.from({ length: 9 }, (_, i) => (stacks[i] ?? []).map(piece)),
    reserves: [reserve(0), reserve(1)],
    positions: {},
  };
}

function seeded(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
}

function next(state: GameState, move: Move): GameState {
  const outcome = applyMove(state, state.turn, move);
  if (!outcome.ok) throw new Error(outcome.error);
  return outcome.state;
}

const LEVELS: Level[] = ["easy", "medium", "hard"];
const winsNow = (s: GameState) =>
  legalMoves(s).some((m) => { const r = next(s, m).result; return r?.kind === "win" && r.winner === s.turn; });

describe("ordinateur", () => {
  it("connaît exactement les coups légaux", () => {
    const random = seeded(7);
    for (let g = 0; g < 30; g++) {
      let game = createGame(0);
      for (let ply = 0; ply < 40 && !game.result; ply++) {
        const brute = new Set<string>();
        for (const pieceId of ALL_IDS)
          for (const kind of ["place", "move"] as const)
            for (let to = 0; to < 9; to++) {
              const o = applyMove(game, game.turn, { kind, pieceId, to });
              if (o.ok) brute.add(positionKey(o.state.board, 0) + (o.state.inHand?.size ?? ""));
            }
        const moves = legalMoves(game);
        expect(new Set(moves.map((m) => { const s = next(game, m); return positionKey(s.board, 0) + (s.inHand?.size ?? ""); }))).toEqual(brute);
        game = next(game, moves[Math.floor(random() * moves.length)]);
      }
    }
  });

  it.each(LEVELS)("%s : gagne dès qu'il le peut", (level) => {
    const state = position(1, { 0: ["1-2a"], 1: ["1-3a"], 4: ["0-3a"], 8: ["0-1a"] });
    expect(next(state, chooseMove(state, level, { budgetMs: 100 })).result).toMatchObject({ winner: 1 });
  });

  it.each(LEVELS)("%s : ne dévoile pas une ligne adverse", (level) => {
    const state = position(1, { 0: ["0-1a"], 1: ["0-2a", "1-3a"], 2: ["0-1b"] });
    for (let i = 0; i < 25; i++) {
      const after = next(state, chooseMove(state, level, { budgetMs: 40, random: seeded(i + 1) }));
      expect(after.result).toBeNull();
    }
  });

  it.each(["medium", "hard"] as const)("%s : pare une menace immédiate", (level) => {
    const state = position(1, { 0: ["0-3a"], 1: ["0-1a"], 5: ["1-1a"] });
    for (let i = 0; i < 5; i++) {
      expect(winsNow(next(state, chooseMove(state, level, { budgetMs: 100, random: seeded(i + 1) })))).toBe(false);
    }
  });

  it("chaque niveau bat nettement le précédent", () => {
    const duel = (strong: Level, weak: Level, games: number) => {
      let points = 0;
      for (let g = 0; g < games; g++) {
        const random = seeded(g + 1);
        let game = createGame((g % 2) as Seat);
        for (let ply = 0; ply < 60 && !game.result; ply++) {
          game = next(game, chooseMove(game, game.turn === 0 ? strong : weak, { budgetMs: 150, random }));
        }
        points += game.result?.kind === "win" ? (game.result.winner === 0 ? 1 : 0) : 0.5;
      }
      console.log(`${strong} contre ${weak} : ${points}/${games}`);
      return points / games;
    };
    expect(duel("medium", "easy", 40)).toBeGreaterThan(0.75);
  }, 60_000);

  /** Issue démontrée en `depth` coups, calculée avec le moteur de règles officiel. */
  function reference(state: GameState, depth: number): number {
    if (state.result) return state.result.kind === "draw" ? 0 : state.result.winner === state.turn ? 1 : -1;
    if (depth === 0) return 0;
    let best = -1;
    for (const move of legalMoves(state)) {
      const after = next(state, move);
      // Après une fin de partie, le trait ne change pas.
      const value = after.result ? reference(after, 0) : -reference(after, depth - 1);
      if (value > best) best = value;
      if (best === 1) break;
    }
    return best;
  }

  it.each([["small", 150], ["large", 300]] as const)("difficile, %s : la recherche rapide s'accorde avec les règles officielles", (variant, games) => {
    const random = seeded(99);
    const seen = { "-1": 0, "0": 0, "1": 0 };
    for (let g = 0; g < games; g++) {
      let game = createGame((g % 2) as Seat, variant);
      const length = variant === "small" ? 3 + Math.floor(random() * 14) : 14 + Math.floor(random() * 30);
      for (let ply = 0; ply < length && !game.result; ply++) {
        const safe = legalMoves(game).map((m) => next(game, m)).filter((s) => !s.result);
        if (safe.length === 0) break;
        game = safe[Math.floor(random() * safe.length)];
      }
      // Une feuille de la recherche rapide voit déjà les gains en un coup : 1 + 1 = 2.
      const { score, move } = deepSearch(game, Infinity, 1);
      const proven = Math.abs(score) > WIN / 2 ? Math.sign(score) : 0;
      const expected = reference(game, 2);
      expect(proven).toBe(expected);
      expect(applyMove(game, game.turn, move).ok).toBe(true);
      seen[String(expected) as keyof typeof seen]++;
    }
    expect(Math.min(...Object.values(seen))).toBeGreaterThan(5);
  }, 60_000);

  it("difficile : gagne toujours quand il commence", () => {
    for (let g = 0; g < 12; g++) {
      const random = seeded(g + 1);
      let game = createGame(0);
      for (let ply = 0; ply < 40 && !game.result; ply++) {
        game = next(game, chooseMove(game, game.turn === 0 ? "hard" : "medium", { budgetMs: 3000, random }));
      }
      expect(game.result).toMatchObject({ winner: 0 });
    }
  }, 60_000);

  it("difficile : ne laisse passer aucune erreur quand il joue en second", () => {
    let wins = 0;
    for (let g = 0; g < 12; g++) {
      const random = seeded(g + 1);
      let game = createGame(0);
      for (let ply = 0; ply < 60 && !game.result; ply++) {
        game = next(game, chooseMove(game, game.turn === 1 ? "hard" : "medium", { budgetMs: 1000, random }));
      }
      if (game.result?.kind === "win" && game.result.winner === 1) wins++;
    }
    console.log(`difficile en second contre moyen : ${wins}/12`);
    expect(wins).toBeGreaterThanOrEqual(8);
  }, 60_000);
});
