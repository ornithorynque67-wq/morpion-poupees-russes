import type { Line, Size } from "./types.ts";

/** « small » : le jeu d'origine en 3×3. « large » : la version 4×4. */
export type Variant = "small" | "large";
export const VARIANTS: readonly Variant[] = ["small", "large"];

export interface Rules {
  /** Côté du plateau ; c'est aussi le nombre de pions à aligner. */
  readonly side: number;
  readonly sizes: readonly Size[];
  /** Exemplaires de chaque taille par joueur, repérés par une lettre. */
  readonly copies: readonly string[];
  readonly lines: readonly Line[];
}

export function makeRules(side: number, sizeCount: number, copyCount: number): Rules {
  const range = Array.from({ length: side }, (_, i) => i);
  return {
    side,
    sizes: ([1, 2, 3, 4] as const).slice(0, sizeCount),
    copies: ["a", "b", "c", "d"].slice(0, copyCount),
    lines: [
      ...range.map((row) => range.map((i) => row * side + i)),
      ...range.map((column) => range.map((i) => i * side + column)),
      range.map((i) => i * side + i),
      range.map((i) => i * side + side - 1 - i),
    ],
  };
}

/**
 * Le 4×4 a été choisi par simulation (l'ordinateur contre lui-même). Aligner trois pions y donne la victoire
 * à celui qui commence, et moins de pions ou de tailles rend les parties interminables.
 */
export const RULES: Record<Variant, Rules> = { small: makeRules(3, 3, 2), large: makeRules(4, 4, 3) };

/** Le nombre de cases suffit à reconnaître la version, même dans une partie enregistrée avant le 4×4. */
export const variantOf = (cells: readonly unknown[]): Variant => (cells.length === 9 ? "small" : "large");
export const rulesOf = (cells: readonly unknown[]): Rules => RULES[variantOf(cells)];
