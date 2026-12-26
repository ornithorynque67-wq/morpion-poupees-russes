import type { Piece, Seat, Size } from "../../engine/types.ts";
import { COLOR_NAMES, SIZE_NAMES } from "../text.ts";

const BODY =
  "M50 3C31 3 23 16 23 30c0 8 3 13 0 19C15 58 9 68 9 82c0 21 16 34 41 34s41-13 41-34c0-14-6-24-14-33-3-6 0-11 0-19C77 16 69 3 50 3Z";

/** Une à trois fleurs selon la taille, rondes pour le rouge, pointues pour l'or. */
const FLOWERS: Record<Size, [number, number, number][]> = {
  1: [[50, 84, 15]],
  2: [[35, 85, 12], [65, 85, 12]],
  3: [[50, 74, 10.5], [31, 91, 10.5], [69, 91, 10.5]],
};

function Flower({ x, y, r, seat }: { x: number; y: number; r: number; seat: Seat }) {
  const petals = seat === 0 ? [0, 60, 120, 180, 240, 300] : [0, 45, 90, 135];
  return (
    <g transform={`translate(${x} ${y})`}>
      {petals.map((angle) =>
        seat === 0
          ? <circle key={angle} className="doll-petal" cy={-r * 0.6} r={r * 0.4} transform={`rotate(${angle})`} />
          : <path key={angle} className="doll-petal" transform={`rotate(${angle})`}
              d={`M0 ${-r} L${r * 0.24} 0 L0 ${r} L${-r * 0.24} 0 Z`} />,
      )}
      <circle className="doll-heart" r={r * 0.32} />
    </g>
  );
}

export function Doll({ owner, size }: { owner: Seat; size: Size }) {
  return (
    <svg className={`doll doll-${owner} doll-size-${size}`} viewBox="0 0 100 119" aria-hidden="true">
      <path className="doll-body" d={BODY} />
      <path className="doll-apron" d="M50 58c-17 0-29 11-29 27 0 14 11 25 29 25s29-11 29-25c0-16-12-27-29-27Z" />
      <ellipse className="doll-face" cx="50" cy="31" rx="17.5" ry="18.5" />
      <path className="doll-hair" d="M50 12.500c-11 0-17.500 8-17.500 18.500C39 28 46 23 50 16c4 7 11 12 17.500 15 0-10.500-6.500-18.500-17.500-18.500Z" />
      <circle className="doll-ink" cx="43" cy="34" r="1.900" /><circle className="doll-ink" cx="57" cy="34" r="1.900" />
      <circle className="doll-cheek" cx="38.500" cy="39.500" r="3" /><circle className="doll-cheek" cx="61.500" cy="39.500" r="3" />
      <path className="doll-mouth" d="M46.500 41.500q3.500 3 7 0" />
      <path className="doll-knot" d="M50 53c-5-5-13-5-14 0s8 7 14 2c6 5 15 3 14-2s-9-5-14 0Z" />
      {FLOWERS[size].map(([x, y, r]) => <Flower key={x} x={x} y={y} r={r} seat={owner} />)}
      <path className="doll-shine" d="M30 14c-4 5-5 11-4 18M18 68c-3 6-4 12-3 19" />
    </svg>
  );
}

export const pieceLabel = (p: Piece) => `${SIZE_NAMES[p.size]} pion ${COLOR_NAMES[p.owner]}`;
