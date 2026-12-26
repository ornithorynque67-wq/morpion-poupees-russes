import type { Piece, Seat, Size } from "../../engine/types.ts";
import type { PlayerView } from "../../shared/protocol.ts";
import { COLOR_NAMES } from "../text.ts";
import { Doll, pieceLabel } from "./Doll.tsx";

const SIZES: Size[] = [1, 2, 3];

interface PlayerPanelProps {
  seat: Seat;
  player: PlayerView;
  isYou: boolean;
  active: boolean;
  reserve: readonly Piece[];
  /** Pion soulevé jamais reposé : il revient, incliné, à son emplacement. */
  inHand: Piece | null;
  selectedId: string | null;
  onPick: ((piece: Piece) => void) | null;
}

export function PlayerPanel(props: PlayerPanelProps) {
  const { seat, player, isYou, active, reserve, inHand, selectedId, onPick } = props;
  return (
    <section className={`panel panel-${seat} ${isYou ? "panel-you" : "panel-them"} ${active ? "is-active" : ""}`}
      aria-label={`Réserve de ${player.name}`}>
      <div className="panel-head">
        <span className="swatch" />
        <span className="panel-name">{player.name}</span>
        <span className="panel-tag">{isYou && player.name !== "Vous" ? `vous, ${COLOR_NAMES[seat]}` : COLOR_NAMES[seat]}</span>
        {!player.connected && <span className="panel-away">déconnecté</span>}
      </div>
      <div className="reserve">
        {SIZES.flatMap((size) => ["a", "b"].map((copy) => {
          const id = `${seat}-${size}${copy}`;
          const held = inHand?.id === id;
          const piece = held ? inHand : reserve.find((p) => p.id === id);
          return (
            <button key={id} className={`slot slot-${size} ${piece && selectedId === id ? "is-selected" : ""} ${held ? "is-held" : ""}`}
              data-piece={piece?.id} disabled={!piece || held || !onPick}
              aria-pressed={piece && onPick ? selectedId === id : undefined}
              aria-label={piece ? `Réserve : ${pieceLabel(piece)}` : "Emplacement vide"}
              onClick={() => piece && onPick?.(piece)}>
              {piece && <Doll owner={piece.owner} size={piece.size} />}
            </button>
          );
        }))}
      </div>
    </section>
  );
}
