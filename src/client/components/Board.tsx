import { useState } from "react";
import type { GameView } from "../../engine/view.ts";
import type { Piece } from "../../engine/types.ts";
import { rulesOf } from "../../engine/variants.ts";
import { Doll, pieceLabel } from "./Doll.tsx";

interface BoardProps {
  game: GameView;
  revision: number;
  selectedId: string | null;
  targets: ReadonlySet<number>;
  under?: readonly (readonly Piece[])[];
  onCell: (cell: number) => void;
}

/** Pion qui vient d'être recouvert : affiché jusqu'à l'atterrissage de l'autre. */
interface Swallowed { cell: number; piece: Piece }

function findSwallowed(before: GameView["cells"], game: GameView): Swallowed | null {
  const move = game.lastMove;
  if (!move || game.inHand) return null;
  const piece = before[move.to];
  return piece && piece.id !== move.pieceId ? { cell: move.to, piece } : null;
}

export function Board({ game, revision, selectedId, targets, under, onCell }: BoardProps) {
  const [shown, setShown] = useState({ revision, cells: game.cells, swallowed: null as Swallowed | null, fresh: false });
  if (shown.revision !== revision) {
    setShown({ revision, cells: game.cells, swallowed: findSwallowed(shown.cells, game), fresh: true });
  }

  const { side } = rulesOf(game.cells);
  const winning = new Set(game.result?.kind === "win" ? game.result.lines.flat() : []);
  const move = game.lastMove;

  return (
    <div className="board" role="group" aria-label="Plateau">
      {game.cells.map((piece, cell) => {
        const revealed = shown.fresh && move?.from === cell && piece !== null;
        const landed = move?.to === cell && !game.inHand;
        const classes = [
          "cell",
          targets.has(cell) && "is-target",
          piece && piece.id === selectedId && "is-selected",
          landed && "is-last",
          revealed && "is-revealed",
          winning.has(cell) && "is-winning",
        ].filter(Boolean).join(" ");
        const hidden = under?.[cell] ?? [];
        return (
          <button key={cell} className={classes} onClick={() => onCell(cell)} data-cell={cell}
            aria-label={`Ligne ${Math.floor(cell / side) + 1}, colonne ${(cell % side) + 1} : ${piece ? pieceLabel(piece) : "vide"}${targets.has(cell) ? ", jouable" : ""}${hidden.length > 0 ? `, cache ${hidden.map(pieceLabel).join(" et ")}` : ""}`}>
            {hidden.length > 0 && (
              <span className="hidden-stack">{hidden.map((p) => <Doll key={p.id} owner={p.owner} size={p.size} />)}</span>
            )}
            {shown.swallowed?.cell === cell && (
              <span key={`s${revision}`} className="swallowed"><Doll {...shown.swallowed.piece} /></span>
            )}
            {piece && (
              <span key={revealed ? `${piece.id}-${revision}` : piece.id} className="standing" data-piece={piece.id}>
                <Doll owner={piece.owner} size={piece.size} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
