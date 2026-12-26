/**
 * Recherche approfondie du niveau difficile.
 *
 * Le plateau tient dans six entiers de 9 bits, un par couleur et par taille :
 * c'est bien plus rapide que `applyMove`, qui reste la référence des règles.
 * `tests/ai.test.ts` vérifie que les deux sont d'accord.
 */
import { LINES, positionKey, topOf } from "../engine/rules.ts";
import type { GameState, Move, Seat } from "../engine/types.ts";

export const WIN = 100_000;
const PROVEN = WIN / 2;
const ALL = 0x1ff;
const RESERVE = 9;
const MAX_PLY = 64;

const LINE_MASKS = LINES.map((line) => line.reduce((mask, cell) => mask | (1 << cell), 0));
const COUNT = Uint8Array.from({ length: 512 }, (_, m) => m.toString(2).replaceAll("0", "").length);
const HAS_LINE = Uint8Array.from({ length: 512 }, (_, m) => Number(LINE_MASKS.some((l) => (m & l) === l)));

/** masks[couleur * 3 + taille - 1] : cases où se trouve un tel pion, visible ou non. */
const masks = new Int32Array(6);

/** Cases dont le pion visible appartient à `seat`. */
function visible(seat: number): number {
  const large = masks[2] | masks[5];
  const medium = masks[1] | masks[4];
  const own = seat * 3;
  return masks[own + 2] | (masks[own + 1] & ~large) | (masks[own] & ~(large | medium));
}

// Empreinte d'une position : deux nombres pseudo-aléatoires par pion et par case.
let seed = 0x2545f491;
const noise = () => {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return seed | 0;
};
const Z1 = Int32Array.from({ length: 54 }, noise);
const Z2 = Int32Array.from({ length: 54 }, noise);
const TURN1 = noise();
const TURN2 = noise();
let hash1 = 0;
let hash2 = 0;

function toggle(index: number, cell: number): void {
  masks[index] ^= 1 << cell;
  hash1 ^= Z1[index * 9 + cell];
  hash2 ^= Z2[index * 9 + cell];
}

// Mémoire des positions déjà étudiées.
const TABLE_BITS = 20;
const TABLE_MASK = (1 << TABLE_BITS) - 1;
let tableKey = new Int32Array(0);
let tableScore = new Int32Array(0);
let tableMove = new Int16Array(0);
let tableDepth = new Int8Array(0);
/** 0 : vide, 1 : exact, 2 : au moins, 3 : au plus. */
let tableKind = new Uint8Array(0);

/** Réservée au premier calcul : importer ce fichier ne doit rien coûter. */
function clearTable(): void {
  if (tableKind.length > 0) {
    tableKind.fill(0);
    return;
  }
  const size = 1 << TABLE_BITS;
  tableKey = new Int32Array(size);
  tableScore = new Int32Array(size);
  tableMove = new Int16Array(size);
  tableDepth = new Int8Array(size);
  tableKind = new Uint8Array(size);
}

/** Un coup : taille (2 bits), départ (4 bits, 9 = réserve), arrivée (4 bits). */
const encode = (size: number, from: number, to: number) => ((size - 1) << 8) | (from << 4) | to;

const buffers = Array.from({ length: MAX_PLY }, () => new Int16Array(64));
const success = [new Int32Array(1024), new Int32Array(1024)];
const path1 = new Int32Array(MAX_PLY);
const path2 = new Int32Array(MAX_PLY);
/** Positions réelles déjà vues deux fois : y revenir donne le nul. */
let nearDraw = new Set<string>();

let deadline = Infinity;
let nodes = 0;
class OutOfTime extends Error {}

function evaluate(seat: number): number {
  const large = masks[2] | masks[5];
  const medium = masks[1] | masks[4];
  const own = seat * 3;
  const other = 3 - own;
  const a3 = masks[own + 2], a2 = masks[own + 1] & ~large, a1 = masks[own] & ~(large | medium);
  const b3 = masks[other + 2], b2 = masks[other + 1] & ~large, b1 = masks[other] & ~(large | medium);
  let score = 0;
  for (let i = 0; i < 8; i++) {
    const line = LINE_MASKS[i];
    const mine = COUNT[a1 & line] * 3 + COUNT[a2 & line] * 4 + COUNT[a3 & line] * 5;
    const theirs = COUNT[b1 & line] * 3 + COUNT[b2 & line] * 4 + COUNT[b3 & line] * 5;
    score += mine * mine - theirs * theirs;
  }
  return score;
}

/** Remplit `out` ; renvoie le nombre de coups, ou -1 si l'un d'eux gagne aussitôt (placé en tête). */
function generate(seat: number, out: Int16Array): number {
  const large = masks[2] | masks[5];
  const medium = masks[1] | masks[4];
  const small = masks[0] | masks[3];
  const blocked = [large | medium | small, large | medium, large];
  const covering = [large | medium, large, 0];
  let count = 0;

  for (let size = 3; size >= 1; size--) {
    const index = seat * 3 + size - 1;
    const targets = ALL & ~blocked[size - 1];
    const movable = masks[index] & ~covering[size - 1];
    for (let from = 0; from <= RESERVE; from++) {
      if (from === RESERVE ? COUNT[masks[index]] >= 2 : !(movable & (1 << from))) continue;
      if (from !== RESERVE) masks[index] ^= 1 << from;
      // Soulever ce pion ferait gagner l'adversaire : coup exclu de la recherche.
      const suicidal = from !== RESERVE && HAS_LINE[visible(1 - seat)] === 1;
      const mine = visible(seat);
      if (from !== RESERVE) masks[index] ^= 1 << from;
      if (suicidal) continue;
      for (let to = 0; to < 9; to++) {
        if (!(targets & (1 << to))) continue;
        const move = encode(size, from, to);
        if (HAS_LINE[mine | (1 << to)]) {
          out[0] = move;
          return -1;
        }
        out[count++] = move;
      }
    }
  }
  return count;
}

function play(seat: number, move: number): void {
  const index = seat * 3 + (move >> 8);
  const from = (move >> 4) & 15;
  if (from !== RESERVE) toggle(index, from);
  toggle(index, move & 15);
  hash1 ^= TURN1;
  hash2 ^= TURN2;
}

function isRepeated(ply: number): boolean {
  for (let i = ply - 2; i >= 0; i -= 2) {
    if (path1[i] === hash1 && path2[i] === hash2) return true;
  }
  return nearDraw.size > 0 && nearDraw.has(`${hash1},${hash2}`);
}

function search(seat: number, depth: number, ply: number, alpha: number, beta: number): number {
  if ((++nodes & 2047) === 0 && performance.now() > deadline) throw new OutOfTime();
  if (ply > 0 && isRepeated(ply)) return 0;

  const slot = hash1 & TABLE_MASK;
  let known = -1;
  if (tableKind[slot] !== 0 && tableKey[slot] === hash2) {
    known = tableMove[slot];
    if (ply > 0 && tableDepth[slot] >= depth) {
      let score = tableScore[slot];
      if (score > PROVEN) score -= ply;
      else if (score < -PROVEN) score += ply;
      const kind = tableKind[slot];
      if (kind === 1 || (kind === 2 && score >= beta) || (kind === 3 && score <= alpha)) return score;
    }
  }

  const moves = buffers[ply];
  const count = generate(seat, moves);
  if (count === -1) return WIN - ply - 1;
  // Seuls restent des coups qui dévoilent une ligne adverse.
  if (count === 0) return ply + 1 - WIN;
  if (depth === 0) return evaluate(seat);

  path1[ply] = hash1;
  path2[ply] = hash2;
  const saved1 = hash1;
  const saved2 = hash2;
  const merit = success[seat];
  const alphaBefore = alpha;
  let best = -Infinity;
  let bestMove = moves[0];

  for (let i = 0; i < count; i++) {
    let pick = i;
    for (let j = i; j < count; j++) {
      if (moves[j] === known) { pick = j; break; }
      if (merit[moves[j]] > merit[moves[pick]]) pick = j;
    }
    const move = moves[pick];
    moves[pick] = moves[i];
    moves[i] = move;

    play(seat, move);
    let score: number;
    try {
      // Fenêtre étroite d'abord : le premier coup est le plus souvent le bon.
      score = i === 0 ? -search(1 - seat, depth - 1, ply + 1, -beta, -alpha)
        : -search(1 - seat, depth - 1, ply + 1, -alpha - 1, -alpha);
      if (i > 0 && score > alpha && score < beta) score = -search(1 - seat, depth - 1, ply + 1, -beta, -alpha);
    } finally {
      play(seat, move); // Rejouer un coup l'annule : tout est en ou exclusif.
    }

    if (score > best) {
      best = score;
      bestMove = move;
    }
    if (best > alpha) alpha = best;
    if (alpha >= beta) {
      merit[move] += depth * depth;
      break;
    }
  }

  const slotAfter = saved1 & TABLE_MASK;
  tableKey[slotAfter] = saved2;
  tableScore[slotAfter] = best > PROVEN ? best + ply : best < -PROVEN ? best - ply : best;
  tableMove[slotAfter] = bestMove;
  tableDepth[slotAfter] = depth;
  tableKind[slotAfter] = best >= beta ? 2 : best <= alphaBefore ? 3 : 1;
  return best;
}

function loadKey(key: string): Seat {
  masks.fill(0);
  hash1 = 0;
  hash2 = 0;
  const [turn, cells] = key.split("|");
  cells.split("/").forEach((stack, cell) => {
    for (const piece of stack.split(".")) if (piece) toggle(Number(piece[0]) * 3 + Number(piece[1]) - 1, cell);
  });
  if (turn === "1") {
    hash1 ^= TURN1;
    hash2 ^= TURN2;
  }
  return turn === "1" ? 1 : 0;
}

export interface DeepResult {
  readonly move: Move;
  /** Au-delà de ±WIN/2, l'issue est démontrée. */
  readonly score: number;
  readonly depth: number;
}

/** Approfondit la recherche jusqu'à l'échéance ou jusqu'à démontrer l'issue. */
export function deepSearch(state: GameState, budgetMs: number, maxDepth = 40): DeepResult {
  nearDraw = new Set();
  for (const [key, times] of Object.entries(state.positions)) {
    if (times < 2) continue;
    loadKey(key);
    nearDraw.add(`${hash1},${hash2}`);
  }
  const seat = loadKey(positionKey(state.board, state.turn));
  clearTable();
  success.forEach((table) => table.fill(0));
  nodes = 0;
  deadline = performance.now() + budgetMs;

  const root = new Int16Array(64);
  const count = generate(seat, root);
  if (count === -1) return { move: decode(state, root[0]), score: WIN - 1, depth: 1 };
  if (count === 0) return { move: anyMove(state), score: 1 - WIN, depth: 1 };

  let result = { move: root[0], score: 0, depth: 0 };
  try {
    for (let depth = 1; depth <= maxDepth; depth++) {
      const score = search(seat, depth, 0, -Infinity, Infinity);
      result = { move: tableMove[hash1 & TABLE_MASK], score, depth };
      if (Math.abs(score) > PROVEN) break;
    }
  } catch (error) {
    if (!(error instanceof OutOfTime)) throw error;
  }
  return { ...result, move: decode(state, result.move) };
}

function decode(state: GameState, move: number): Move {
  const size = (move >> 8) + 1;
  const from = (move >> 4) & 15;
  const to = move & 15;
  return from === RESERVE
    ? { kind: "place", pieceId: state.reserves[state.turn].find((p) => p.size === size)!.id, to }
    : { kind: "move", pieceId: topOf(state.board[from])!.id, to };
}

/** Tous les coups perdent : n'importe quel pion mobile fait l'affaire. */
function anyMove(state: GameState): Move {
  for (const stack of state.board) {
    const piece = topOf(stack);
    if (piece?.owner !== state.turn) continue;
    const to = state.board.findIndex((s) => s !== stack && (topOf(s)?.size ?? 0) < piece.size);
    if (to >= 0) return { kind: "move", pieceId: piece.id, to };
  }
  throw new Error("aucun coup possible");
}
