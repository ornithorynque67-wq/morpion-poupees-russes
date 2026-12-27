import { useEffect, useRef, useState, type ReactNode } from "react";
import { canLandOn, opponentOf } from "../../engine/rules.ts";
import type { Move, Piece, Seat } from "../../engine/types.ts";
import { rulesOf, variantOf } from "../../engine/variants.ts";
import type { GameView } from "../../engine/view.ts";
import type { Reaction, RoomView } from "../../shared/protocol.ts";
import { COMPUTER_NAME, ERROR_TEXT, ofPlayer } from "../text.ts";
import { useGameSounds } from "../useGameSounds.ts";
import { usePieceMotion } from "../usePieceMotion.ts";
import type { SeenReaction } from "../useRoom.ts";
import { Board } from "./Board.tsx";
import { Confetti } from "./Confetti.tsx";
import { PlayerPanel } from "./PlayerPanel.tsx";

interface GameProps {
  room: RoomView;
  game: GameView;
  /** Coup en cours d'envoi ou connexion perdue. */
  locked: boolean;
  onPlay: (move: Move, revision: number) => void;
  onRematch?: () => void;
  notify: (text: string) => void;
  reaction?: SeenReaction | null;
  /** Absent hors des parties à distance. */
  onReact?: (reaction: Reaction) => void;
  /** Remplace l'indicateur de tour. */
  banner?: ReactNode;
  /** Pions recouverts à montrer en miniature (énigmes seulement). */
  under?: readonly (readonly Piece[])[];
}

export function Game(props: GameProps) {
  const { room, game, locked, onPlay, onRematch, notify, reaction, onReact, banner, under } = props;
  const { you, revision } = room;
  const them = opponentOf(you);
  const myTurn = !game.result && game.turn === you;
  const canAct = myTurn && !locked;

  const root = useRef<HTMLElement>(null);
  usePieceMotion(root, revision, game.lastMove?.pieceId ?? null);

  useGameSounds(game, revision, you, reaction ?? null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  useEffect(() => setSelectedId(null), [revision]);

  // Fêter une victoire obtenue sous nos yeux, pas une partie rouverte déjà finie.
  const [openedFinished] = useState(game.result && revision);
  const winner = game.result?.kind === "win" ? game.result.winner : null;
  const celebrating = winner === you && openedFinished !== revision;

  const fromCell = game.cells.findIndex((p) => p !== null && p.id === selectedId);
  const selected = game.cells[fromCell] ?? game.reserves[you].find((p) => p.id === selectedId) ?? null;
  const isTarget = (cell: number) =>
    selected !== null && cell !== fromCell && canLandOn(selected, game.cells[cell]);
  const targets = new Set(canAct ? game.cells.map((_, i) => i).filter(isTarget) : []);

  const toggle = (piece: Piece) => setSelectedId((id) => (id === piece.id ? null : piece.id));

  function onCell(cell: number) {
    if (game.result) return;
    if (!myTurn) return notify(ERROR_TEXT.NOT_YOUR_TURN);
    if (!canAct) return;
    const there = game.cells[cell];
    if (selected && targets.has(cell)) {
      onPlay({ kind: fromCell >= 0 ? "move" : "place", pieceId: selected.id, to: cell }, revision);
    } else if (there?.owner === you) {
      toggle(there);
    } else if (there) {
      notify(selected ? ERROR_TEXT.TOO_SMALL : ERROR_TEXT.NOT_YOUR_PIECE);
    } else {
      notify("Choisissez d'abord un de vos pions.");
    }
  }

  const panel = (seat: Seat) => (
    <PlayerPanel seat={seat} player={room.players[seat]!} isYou={seat === you}
      active={!game.result && game.turn === seat} reserve={game.reserves[seat]} rules={rulesOf(game.cells)}
      inHand={game.inHand?.owner === seat ? game.inHand : null}
      reaction={reaction?.seat === seat ? reaction : null} onReact={seat === you ? onReact : undefined}
      selectedId={selectedId} onPick={seat === you && canAct ? toggle : null} />
  );

  return (
    <main className={`game ${variantOf(game.cells) === "large" ? "is-large" : ""} ${winner === null ? "" : `won-${winner}`}`} ref={root}>
      {celebrating && <Confetti key={revision} />}
      {banner ?? <Status room={room} game={game} hasSelection={selected !== null} onRematch={onRematch} />}
      {panel(them)}
      <Board game={game} revision={revision} selectedId={selectedId} targets={targets} under={under} onCell={onCell} />
      {panel(you)}
    </main>
  );
}

function describe(room: RoomView, game: GameView, hasSelection: boolean): [title: string, detail: string] {
  const { you } = room;
  const opponent = room.players[opponentOf(you)]!.name;
  const { result } = game;

  if (result?.kind === "draw") return ["Match nul", "La même position est apparue trois fois."];
  if (result) {
    const won = result.winner === you;
    const detail = result.reason === "alignment"
      ? `${rulesOf(game.cells).side === 3 ? "Trois" : "Quatre"} pions alignés.`
      : won
        ? `${opponent} a soulevé un pion et dévoilé votre ligne.`
        : `Vous avez soulevé un pion et dévoilé la ligne ${ofPlayer(opponent)}.`;
    return [won ? "Vous avez gagné !" : `${opponent} a gagné`, detail];
  }
  const warning = game.repetitions === 2 ? "Position déjà vue deux fois : nul à la troisième." : null;
  return game.turn === you
    ? ["À vous de jouer", warning ?? (hasSelection ? "Choisissez la case d'arrivée." : "Posez un pion ou déplacez-en un.")]
    : [`Au tour ${ofPlayer(opponent)}`, warning ?? (opponent === COMPUTER_NAME ? "Il réfléchit…" : "Patientez pendant son coup.")];
}

function Status({ room, game, hasSelection, onRematch }: {
  room: RoomView; game: GameView; hasSelection: boolean; onRematch?: () => void;
}) {
  const [title, detail] = describe(room, game, hasSelection);
  const winner = game.result?.kind === "win" ? game.result.winner : null;
  const color = game.result ? winner : game.turn;
  const asked = room.rematch[room.you];
  const invited = room.rematch[opponentOf(room.you)];

  return (
    <div className={`status ${color === null ? "" : `status-${color}`} ${game.result ? "is-over" : ""}`}>
      <div role="status">
        <p className="status-title">{title}</p>
        <p className="status-detail">{detail}</p>
      </div>
      {game.result && (
        <button className="button primary" disabled={asked} onClick={onRematch}>
          {asked ? "Revanche demandée" : invited ? "Accepter la revanche" : "Revanche"}
        </button>
      )}
    </div>
  );
}
