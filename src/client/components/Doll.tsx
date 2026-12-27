import type { Piece, Seat, Size } from "../../engine/types.ts";
import { COLOR_NAMES, SIZE_NAMES } from "../text.ts";

/**
 * Une silhouette par taille, pour ne jamais les confondre : le petit est un
 * bébé tout rond, le moyen une matriochka, le grand une reine
 * couronnée, le géant (4×4) une tsarine à haute coiffe ronde.
 */
const SHAPES: Record<Size, { viewBox: string; body: string; flowers: [x: number, y: number, r: number][] }> = {
  1: {
    viewBox: "0 0 100 100",
    body: "M50 3C28 3 18 18 18 36c0 7-9 16-9 31 0 20 16 31 41 31s41-11 41-31c0-15-9-24-9-31C82 18 72 3 50 3Z",
    flowers: [[50, 80, 13]],
  },
  2: {
    viewBox: "0 0 100 119",
    body: "M50 3C31 3 23 16 23 30c0 8 3 13 0 19C15 58 9 68 9 82c0 21 16 34 41 34s41-13 41-34c0-14-6-24-14-33-3-6 0-11 0-19C77 16 69 3 50 3Z",
    flowers: [[35, 85, 12], [65, 85, 12]],
  },
  3: {
    viewBox: "-9 -21 118 140",
    body: "M50 3C31 3 22 16 22 30c0 8 2 12-2 18C6 57-6 67-6 83c0 22 22 33 56 33s56-11 56-33c0-16-12-26-26-35-4-6-2-10-2-18C78 16 69 3 50 3Z",
    flowers: [[50, 73, 10], [28, 85, 10], [72, 85, 10]],
  },
  4: {
    viewBox: "-15 -40 130 159",
    body: "M50 3C31 3 22 16 22 30c0 8 2 11-3 16C1 54-12 65-12 83c0 23 25 33 62 33s62-10 62-33c0-18-13-29-31-37-5-5-3-8-3-16C78 16 69 3 50 3Z",
    flowers: [[50, 74, 13], [23, 83, 10], [77, 83, 10], [3, 80, 6], [97, 80, 6]],
  },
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

function Face({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse className="doll-face" rx="17.5" ry="18.5" />
      <circle className="doll-ink" cx="-7" cy="3" r="1.9" /><circle className="doll-ink" cx="7" cy="3" r="1.9" />
      <circle className="doll-cheek" cx="-11.5" cy="8.5" r="3" /><circle className="doll-cheek" cx="11.5" cy="8.5" r="3" />
      <path className="doll-mouth" d="M-3.500 10.500q3.500 3 7 0" />
    </g>
  );
}

const HAIR = "M50 12.500c-11 0-17.500 8-17.500 18.500C39 28 46 23 50 16c4 7 11 12 17.500 15 0-10.500-6.500-18.500-17.500-18.500Z";
const KNOT = "M50 53c-5-5-13-5-14 0s8 7 14 2c6 5 15 3 14-2s-9-5-14 0Z";

export function Doll({ owner, size }: { owner: Seat; size: Size }) {
  const { viewBox, body, flowers } = SHAPES[size];
  return (
    <svg className={`doll doll-${owner} doll-size-${size}`} viewBox={viewBox} aria-hidden="true">
      {size === 3 && (
        <>
          <path className="doll-crown" d="M20 22C14 8 14-2 17-8l12 9L35-14l10 11 5-16 5 16 10-11 6 15 12-9c3 6 3 16-3 30Z" />
          <circle className="doll-jewel" cx="50" cy="-6" r="3.6" />
          <circle className="doll-jewel" cx="35" cy="-2" r="2.6" /><circle className="doll-jewel" cx="65" cy="-2" r="2.6" />
        </>
      )}
      {size === 4 && (
        <>
          <path className="doll-crown" d="M16 42C-2 22-2-10 20-26 34-37 66-37 80-26 102-10 102 22 84 42Z" />
          {[[10, 18], [11, -2], [23, -18], [50, -26], [77, -18], [89, -2], [90, 18]].map(([x, y]) => (
            <circle key={x} className="doll-jewel" cx={x} cy={y} r="4.500" />
          ))}
        </>
      )}
      <path className="doll-body" d={body} />
      {size === 1 && (
        <>
          <Face x={50} y={36} scale={1.35} />
          <path className="doll-curl" d="M50 18c-6 0-7 8-1 8 5 0 5-6 1-6" />
        </>
      )}
      {size === 2 && (
        <>
          <path className="doll-apron" d="M50 58c-17 0-29 11-29 27 0 14 11 25 29 25s29-11 29-25c0-16-12-27-29-27Z" />
          <Face x={50} y={31} scale={1} />
          <path className="doll-hair" d={HAIR} />
          <path className="doll-knot" d={KNOT} />
        </>
      )}
      {size === 3 && (
        <>
          <path className="doll-apron" d="M50 57C25 57 10 67 10 81c0 13 15 19 40 19s40-6 40-19c0-14-15-24-40-24Z" />
          <path className="doll-hem" d="M-3 95c8 15 26 21 53 21s45-6 53-21c-9 9-27 13-53 13S6 104-3 95Z" />
          <Face x={50} y={31} scale={1} />
          <path className="doll-hair" d={HAIR} />
          <path className="doll-knot" d={KNOT} />
        </>
      )}
      {size === 4 && (
        <>
          <path className="doll-apron" d="M50 56C20 56-4 66-4 82c0 14 22 21 54 21s54-7 54-21c0-16-24-26-54-26Z" />
          <Face x={50} y={31} scale={1} />
          <path className="doll-hair" d={HAIR} />
          <path className="doll-knot" d={KNOT} />
        </>
      )}
      {flowers.map(([x, y, r]) => <Flower key={x} x={x} y={y} r={r} seat={owner} />)}
      <path className="doll-shine" d={size >= 3 ? "M29 14c-4 5-5 11-4 18M4 70c-3 5-4 10-3 16" : size === 2 ? "M30 14c-4 5-5 11-4 18M18 68c-3 6-4 12-3 19" : "M27 15c-3 4-4 9-4 14M17 60c-2 4-2 9-1 13"} />
    </svg>
  );
}

export const pieceLabel = (p: Piece) => `${SIZE_NAMES[p.size]} pion ${COLOR_NAMES[p.owner]}`;
