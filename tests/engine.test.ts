import { describe, expect, it } from "vitest";
import { applyMove, canLandOn, createGame, topOf } from "../src/engine/rules.ts";
import { RULES } from "../src/engine/variants.ts";
import type { GameState, Move, MoveError, Piece, Seat, Size } from "../src/engine/types.ts";
import { toView } from "../src/engine/view.ts";

const LINES = RULES.small.lines;

const piece = (id: string): Piece => ({
  id, owner: Number(id[0]) as Seat, size: Number(id[2]) as Size,
});

const ALL_IDS = [0, 1].flatMap((o) => [1, 2, 3].flatMap((s) => ["a", "b"].map((c) => `${o}-${s}${c}`)));

/** Construit une position ; les pions non cités restent en réserve. */
function position(turn: Seat, stacks: Record<number, string[]>): GameState {
  const used = new Set(Object.values(stacks).flat());
  const reserve = (seat: Seat) => ALL_IDS.filter((id) => id.startsWith(`${seat}-`) && !used.has(id)).map(piece);
  return {
    ...createGame(turn),
    board: Array.from({ length: 9 }, (_, i) => (stacks[i] ?? []).map(piece)),
    reserves: [reserve(0), reserve(1)],
    positions: {},
  };
}

const place = (pieceId: string, to: number): Move => ({ kind: "place", pieceId, to });
const move = (pieceId: string, to: number): Move => ({ kind: "move", pieceId, to });

function play(state: GameState, seat: Seat, m: Move): GameState {
  const outcome = applyMove(state, seat, m);
  if (!outcome.ok) throw new Error(`coup refusé : ${outcome.error}`);
  return outcome.state;
}

function expectRefused(state: GameState, seat: Seat, m: Move, error: MoveError) {
  const before = structuredClone(state);
  expect(applyMove(state, seat, m)).toEqual({ ok: false, error });
  expect(state).toEqual(before);
}

const allPieces = (s: GameState) =>
  [...s.board.flat(), ...s.reserves.flat(), ...(s.inHand ? [s.inHand] : [])].map((p) => p.id).sort();

describe("mise en place", () => {
  it("donne à chacun 2 petits, 2 moyens et 2 grands pions, plateau vide", () => {
    const game = createGame(1);
    expect(game.turn).toBe(1);
    expect(game.board).toHaveLength(9);
    expect(game.board.flat()).toEqual([]);
    for (const seat of [0, 1] as const) {
      expect(game.reserves[seat].map((p) => p.size)).toEqual([1, 1, 2, 2, 3, 3]);
      expect(game.reserves[seat].every((p) => p.owner === seat)).toBe(true);
    }
  });
});

describe("pose et superposition", () => {
  it("pose un pion sur une case vide et passe la main", () => {
    const next = play(createGame(0), 0, place("0-1a", 4));
    expect(topOf(next.board[4])?.id).toBe("0-1a");
    expect(next.reserves[0].map((p) => p.id)).not.toContain("0-1a");
    expect(next.turn).toBe(1);
  });

  it.each([
    [1, 1, false], [1, 2, false], [1, 3, false],
    [2, 1, true], [2, 2, false], [2, 3, false],
    [3, 1, true], [3, 2, true], [3, 3, false],
  ] as const)("taille %i sur taille %i : %s", (size, under, allowed) => {
    for (const owner of [0, 1] as const) {
      expect(canLandOn(piece(`0-${size}a`), piece(`${owner}-${under}b`))).toBe(allowed);
      const state = position(0, { 4: [`${owner}-${under}b`] });
      const outcome = applyMove(state, 0, place(`0-${size}a`, 4));
      expect(outcome.ok).toBe(allowed);
      if (!outcome.ok) expect(outcome.error).toBe("TOO_SMALL");
    }
  });

  it("conserve les pions recouverts, sur plusieurs niveaux", () => {
    let game = createGame(0);
    game = play(game, 0, place("0-1a", 4));
    game = play(game, 1, place("1-2a", 4));
    game = play(game, 0, place("0-3a", 4));
    expect(game.board[4].map((p) => p.id)).toEqual(["0-1a", "1-2a", "0-3a"]);
  });

  it("compare la taille au pion visible, pas aux pions enfouis", () => {
    expectRefused(position(0, { 4: ["1-1a", "1-3a"] }), 0, place("0-2a", 4), "TOO_SMALL");
  });
});

describe("déplacement", () => {
  it("permet de déplacer un pion dès le tour suivant sa pose", () => {
    let game = createGame(0);
    game = play(game, 0, place("0-2a", 0));
    game = play(game, 1, place("1-2a", 1));
    game = play(game, 0, move("0-2a", 8));
    expect(game.board[0]).toEqual([]);
    expect(topOf(game.board[8])?.id).toBe("0-2a");
  });

  it("dévoile le pion du dessous et peut en recouvrir un autre", () => {
    const next = play(position(0, { 0: ["1-1a", "0-3a"], 5: ["1-2a"] }), 0, move("0-3a", 5));
    expect(topOf(next.board[0])?.id).toBe("1-1a");
    expect(next.board[5].map((p) => p.id)).toEqual(["1-2a", "0-3a"]);
    expect(next.result).toBeNull();
  });
});

describe("coups interdits", () => {
  const state = position(0, { 0: ["0-1a", "1-2a"], 1: ["0-2a"], 2: ["1-3a"] });

  it("poser un pion déjà utilisé, visible ou recouvert", () => {
    expectRefused(state, 0, place("0-2a", 5), "ALREADY_PLACED");
    expectRefused(state, 0, place("0-1a", 5), "ALREADY_PLACED");
  });
  it("jouer un pion adverse", () => {
    expectRefused(state, 0, move("1-3a", 5), "NOT_YOUR_PIECE");
    expectRefused(state, 0, place("1-1a", 5), "NOT_YOUR_PIECE");
  });
  it("déplacer un pion recouvert", () => expectRefused(state, 0, move("0-1a", 5), "PIECE_COVERED"));
  it("déplacer un pion encore en réserve", () => expectRefused(state, 0, move("0-3a", 5), "NOT_ON_BOARD"));
  it("recouvrir un pion de taille égale ou supérieure", () => {
    expectRefused(state, 0, move("0-2a", 2), "TOO_SMALL");
    expectRefused(state, 0, move("0-2a", 0), "TOO_SMALL");
  });
  it("reposer le pion sur sa propre case", () => expectRefused(state, 0, move("0-2a", 1), "SAME_CELL"));
  it("viser une case inexistante ou un pion inconnu", () => {
    for (const cell of [-1, 9, 1.5, NaN]) expectRefused(state, 0, place("0-3a", cell), "INVALID_CELL");
    expectRefused(state, 0, place("nope", 5), "UNKNOWN_PIECE");
  });
  it("jouer deux fois de suite", () => {
    const next = play(state, 0, place("0-3a", 5));
    expectRefused(next, 0, place("0-3b", 6), "NOT_YOUR_TURN");
  });
  it("jouer après la fin de la partie", () => {
    const over = play(position(0, { 0: ["0-1a"], 1: ["0-2a"] }), 0, place("0-3a", 2));
    expect(over.result).not.toBeNull();
    expectRefused(over, 1, place("1-1a", 8), "GAME_OVER");
    expectRefused(over, 0, place("0-1b", 8), "GAME_OVER");
  });
});

describe("victoire classique", () => {
  it.each(LINES.map((l) => [l]))("aligner trois pions sur %j", (line) => {
    const next = play(position(0, { [line[0]]: ["0-1a"], [line[1]]: ["0-3a"] }), 0, place("0-2a", line[2]));
    expect(next.result).toEqual({ kind: "win", winner: 0, reason: "alignment", lines: [line] });
  });

  it("ne compte pas un pion recouvert", () => {
    const next = play(position(0, { 0: ["0-1a"], 1: ["0-1b", "1-2a"] }), 0, place("0-2a", 2));
    expect(next.result).toBeNull();
  });

  it("gagne en recouvrant un pion adverse ou en déplaçant un pion", () => {
    const next = play(position(1, { 0: ["1-1a"], 1: ["1-2a"], 2: ["0-1a"], 7: ["1-3a"] }), 1, move("1-3a", 2));
    expect(next.result).toMatchObject({ winner: 1, reason: "alignment" });
  });

  it("ne garde pas la ligne si le pion déplacé en faisait partie", () => {
    const next = play(position(0, { 0: ["0-1a"], 1: ["0-2a"], 5: ["0-3a"] }), 0, move("0-2a", 2));
    expect(next.result).toBeNull();
  });
});

describe("règle du dévoilement", () => {
  // Le rouge recouvre la case 1 ; l'or a déjà 0 et 2.
  const trap = { 0: ["1-1a"], 1: ["1-2a", "0-3a"], 2: ["1-1b"] };

  it("donne la victoire immédiate à l'adversaire dont la ligne apparaît", () => {
    const next = play(position(0, trap), 0, move("0-3a", 8));
    expect(next.result).toEqual({ kind: "win", winner: 1, reason: "reveal", lines: [[0, 1, 2]] });
  });

  it.each(LINES.map((l) => [l]))("fonctionne sur la ligne %j", (line) => {
    const target = [0, 1, 2, 3, 4, 5, 6, 7, 8].find((c) => !line.includes(c))!;
    const state = position(0, { [line[0]]: ["1-1a"], [line[1]]: ["1-1b"], [line[2]]: ["1-2a", "0-3a"] });
    expect(play(state, 0, move("0-3a", target)).result).toMatchObject({ winner: 1, reason: "reveal", lines: [line] });
  });

  it("prime sur une ligne que le joueur créerait avec le même déplacement", () => {
    const state = position(0, { ...trap, 6: ["0-1a"], 7: ["0-2a"] });
    expect(play(state, 0, move("0-3a", 8)).result).toMatchObject({ winner: 1, reason: "reveal" });
  });

  it("s'applique même si le pion visait une case de la ligne dévoilée", () => {
    const state = position(0, trap);
    for (const target of [0, 2]) {
      const next = play(state, 0, move("0-3a", target));
      expect(next.result).toMatchObject({ winner: 1, reason: "reveal" });
      expect(topOf(next.board[target])?.owner).toBe(1);
    }
  });

  it("s'applique dans les deux sens (l'or dévoile une ligne rouge)", () => {
    const state = position(1, { 2: ["0-1a"], 4: ["0-1b", "1-2a"], 6: ["0-3a"] });
    expect(play(state, 1, move("1-2a", 0)).result).toMatchObject({ winner: 0, reason: "reveal", lines: [[2, 4, 6]] });
  });

  it("signale toutes les lignes dévoilées en même temps", () => {
    const state = position(0, { 0: ["1-1a"], 8: ["1-1b"], 4: ["1-2a", "0-3a"], 2: ["1-2b"], 6: ["1-3a"] });
    const { result } = play(state, 0, move("0-3a", 1));
    expect(result).toMatchObject({ winner: 1, lines: [[0, 4, 8], [2, 4, 6]] });
  });

  it("ne dévoile que le pion juste en dessous", () => {
    const state = position(0, { 0: ["1-1a"], 1: ["1-1b", "0-2a", "0-3a"], 2: ["1-2a"] });
    expect(play(state, 0, move("0-3a", 8)).result).toBeNull();
  });

  it("laisse gagner le joueur si le dévoilement ne complète rien", () => {
    const state = position(0, { 0: ["1-1a"], 1: ["1-2a", "0-3a"], 6: ["0-1a"], 7: ["0-2a"] });
    expect(play(state, 0, move("0-3a", 8)).result).toMatchObject({ winner: 0, reason: "alignment" });
  });

  it("garde le pion soulevé dans l'état du jeu", () => {
    const next = play(position(0, trap), 0, move("0-3a", 8));
    expect(next.inHand?.id).toBe("0-3a");
    expect(allPieces(next)).toEqual([...ALL_IDS].sort());
  });

  it("refuse un déplacement illégal sans rien dévoiler", () => {
    expectRefused(position(0, { ...trap, 8: ["1-3a"] }), 0, move("0-3a", 8), "TOO_SMALL");
  });
});

describe("nul par triple répétition", () => {
  const shuffle: [Seat, Move][] = [
    [0, move("0-3a", 1)], [1, move("1-3a", 7)], [0, move("0-3a", 0)], [1, move("1-3a", 8)],
  ];
  const opening = () => play(play(createGame(0), 0, place("0-3a", 0)), 1, place("1-3a", 8));

  it("déclare le nul à la troisième apparition, pas avant", () => {
    let game = opening();
    const moves = [...shuffle, ...shuffle];
    moves.forEach(([seat, m], i) => {
      expect(game.result).toBeNull();
      game = play(game, seat, m);
      if (i === 3) expect(toView(game).repetitions).toBe(2);
    });
    expect(game.result).toEqual({ kind: "draw", reason: "repetition" });
  });

  it("distingue deux positions dont seuls les pions cachés diffèrent", () => {
    const a = position(0, { 0: ["1-1a", "0-3a"] });
    const b = position(0, { 0: ["0-3a"] });
    const next = [a, b].map((s) => Object.keys(play(s, 0, place("0-3b", 5)).positions)[0]);
    expect(next[0]).not.toBe(next[1]);
  });

  it("repart de zéro après une pose", () => {
    let game = opening();
    for (const [seat, m] of shuffle) game = play(game, seat, m);
    game = play(game, 0, place("0-1a", 4));
    expect(Object.values(game.positions)).toEqual([1]);
  });
});

describe("vue envoyée aux joueurs", () => {
  it("ne contient aucun pion recouvert", () => {
    const view = toView(position(0, { 0: ["1-1a", "0-3a"], 1: ["0-1a", "1-2a"] }));
    const text = JSON.stringify(view);
    expect(view.cells[0]?.id).toBe("0-3a");
    expect(text).not.toContain("1-1a");
    expect(text).not.toContain("0-1a");
  });
});

describe("parties aléatoires", () => {
  it("ne perd jamais un pion, ne bloque jamais un joueur et respecte les victoires", () => {
    let seed = 42;
    const random = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.floor((seed / 2147483648) * n);
    };
    const endings = { alignment: 0, reveal: 0, repetition: 0 };
    for (let g = 0; g < 1500; g++) {
      let game = createGame(random(2) as Seat);
      for (let ply = 0; ply < 300 && !game.result; ply++) {
        const seat = game.turn;
        const legal: GameState[] = [];
        for (const id of ALL_IDS)
          for (const kind of ["place", "move"] as const)
            for (let to = 0; to < 9; to++) {
              const outcome = applyMove(game, seat, { kind, pieceId: id, to });
              if (outcome.ok) legal.push(outcome.state);
            }
        expect(legal.length).toBeGreaterThan(0);
        game = legal[random(legal.length)];
        expect(allPieces(game)).toEqual([...ALL_IDS].sort());
        for (const stack of game.board)
          for (let i = 1; i < stack.length; i++) expect(stack[i].size).toBeGreaterThan(stack[i - 1].size);
        const visibleWin = ([0, 1] as Seat[]).filter((s) =>
          LINES.some((l) => l.every((c) => topOf(game.board[c])?.owner === s)));
        expect(visibleWin).toEqual(game.result?.kind === "win" ? [game.result.winner] : []);
      }
      if (game.result) endings[game.result.reason]++;
    }
    expect(endings.alignment).toBeGreaterThan(0);
    expect(endings.reveal).toBeGreaterThan(0);
  }, 60_000);
});

describe("plateau 4×4", () => {
  const start = () => createGame(0, "large");
  const run = (moves: [Seat, Move][]) => moves.reduce((game, [seat, m]) => {
    expect(game.result).toBeNull();
    return play(game, seat, m);
  }, start());

  it("donne à chacun 12 pions : quatre tailles en trois exemplaires", () => {
    const { board, reserves } = start();
    expect(board).toHaveLength(16);
    for (const reserve of reserves) expect(reserve.map((p) => p.size)).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4]);
    expect(RULES.large.lines).toHaveLength(10);
  });

  it("demande quatre pions alignés, pas trois", () => {
    const game = run([
      [0, place("0-4a", 3)], [1, place("1-1a", 0)], [0, place("0-4b", 6)], [1, place("1-1b", 1)],
      [0, place("0-4c", 9)], [1, place("1-1c", 2)], [0, place("0-3a", 12)],
    ]);
    expect(game.result).toMatchObject({ winner: 0, reason: "alignment", lines: [[3, 6, 9, 12]] });
  });

  it("un géant recouvre un grand, jamais un autre géant", () => {
    const game = run([[0, place("0-3a", 5)], [1, place("1-4a", 5)]]);
    expect(applyMove(game, 0, place("0-4a", 5))).toEqual({ ok: false, error: "TOO_SMALL" });
    expect(applyMove(game, 0, place("0-4a", 16))).toEqual({ ok: false, error: "INVALID_CELL" });
  });

  it("dévoiler une ligne de quatre donne la victoire à l'adversaire", () => {
    const game = run([
      [0, place("0-1a", 4)], [1, place("1-4a", 4)], [0, place("0-1b", 5)], [1, place("1-1a", 15)],
      [0, place("0-1c", 6)], [1, place("1-1b", 14)], [0, place("0-2a", 7)], [1, move("1-4a", 5)],
    ]);
    expect(game.result).toMatchObject({ winner: 0, reason: "reveal", lines: [[4, 5, 6, 7]] });
    expect(game.inHand?.id).toBe("1-4a");
  });
});
