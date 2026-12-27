import { useState } from "react";
import type { Piece, Seat } from "../../engine/types.ts";
import type { Rules } from "../../engine/variants.ts";
import { REACTIONS, type PlayerView, type Reaction } from "../../shared/protocol.ts";
import { COLOR_NAMES } from "../text.ts";
import type { SeenReaction } from "../useRoom.ts";
import { Doll, pieceLabel } from "./Doll.tsx";

interface PlayerPanelProps {
  seat: Seat;
  player: PlayerView;
  isYou: boolean;
  active: boolean;
  reserve: readonly Piece[];
  rules: Rules;
  /** Pion soulevé jamais reposé : il revient, incliné, à son emplacement. */
  inHand: Piece | null;
  reaction: SeenReaction | null;
  onReact?: (reaction: Reaction) => void;
  selectedId: string | null;
  onPick: ((piece: Piece) => void) | null;
}

export function PlayerPanel(props: PlayerPanelProps) {
  const { seat, player, isYou, active, reserve, rules, inHand, selectedId, onPick, reaction, onReact } = props;
  // Douze pions côte à côte seraient trop petits pour le doigt : le 4×4 les empile par taille.
  const stacked = rules.copies.length > 2;
  const slots = rules.sizes.flatMap((size) => stacked
    ? [{ key: `${seat}-${size}`, size, pieces: reserve.filter((p) => p.size === size) }]
    : rules.copies.map((copy) => {
      const key = `${seat}-${size}${copy}`;
      return { key, size, pieces: reserve.filter((p) => p.id === key) };
    }));
  const [choosing, setChoosing] = useState(false);
  return (
    <section className={`panel panel-${seat} ${isYou ? "panel-you" : "panel-them"} ${active ? "is-active" : ""}`}
      aria-label={`Réserve de ${player.name}`}>
      <div className="panel-head">
        <span className="swatch" />
        <span className="panel-name">{player.name}</span>
        <span className="panel-tag">{isYou && player.name !== "Vous" ? `vous, ${COLOR_NAMES[seat]}` : COLOR_NAMES[seat]}</span>
        {!player.connected && <span className="panel-away">déconnecté</span>}
        {onReact && (
          <button className="react-button" aria-label="Envoyer une réaction" aria-expanded={choosing}
            onClick={() => setChoosing(!choosing)}>🙂</button>
        )}
      </div>
      {onReact && choosing && (
        <div className="reactions" role="group" aria-label="Réactions">
          {REACTIONS.map((r) => (
            <button key={r} onClick={() => { onReact(r); setChoosing(false); }}>{r}</button>
          ))}
        </div>
      )}
      {reaction && <span key={reaction.id} className="bubble" role="status">{reaction.reaction}</span>}
      <div className="reserve">
        {slots.map(({ key, size, pieces }) => {
          const held = inHand !== null && inHand.size === size && (stacked || key === inHand.id);
          const piece = held ? inHand : pieces[0];
          const selected = piece !== undefined && selectedId === piece.id;
          const count = stacked && !held && pieces.length > 0 ? pieces.length : null;
          return (
            <button key={key} className={`slot slot-${size} ${selected ? "is-selected" : ""} ${held ? "is-held" : ""}`}
              data-piece={piece?.id} disabled={!piece || held || !onPick}
              aria-pressed={piece && onPick ? selected : undefined}
              aria-label={piece ? `Réserve : ${pieceLabel(piece)}${count ? `, reste ${count}` : ""}` : "Emplacement vide"}
              onClick={() => piece && onPick?.(piece)}>
              {piece && <Doll owner={piece.owner} size={piece.size} />}
              {count && <span className="slot-count">×{count}</span>}
            </button>
          );
        })}
      </div>
    </section>
  );
}
