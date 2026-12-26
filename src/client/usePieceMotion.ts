import { useLayoutEffect, useRef, type RefObject } from "react";

export const FLIGHT_MS = 420;

/**
 * Fait voyager chaque pion de son ancienne place à la nouvelle. Les pions sont
 * repérés par `data-piece` ; la mesure a lieu à chaque nouvelle révision.
 */
export function usePieceMotion(root: RefObject<HTMLElement | null>, revision: number, movedId: string | null): void {
  const places = useRef(new Map<string, DOMRect>());
  const seen = useRef(revision);

  useLayoutEffect(() => {
    const previous = places.current;
    const current = new Map<string, DOMRect>();
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    root.current?.querySelectorAll<HTMLElement>("[data-piece]").forEach((element) => {
      const id = element.dataset.piece!;
      const doll = element.querySelector<SVGElement>(".doll")!;
      const place = doll.getBoundingClientRect();
      current.set(id, place);

      const old = previous.get(id);
      if (calm || !old || id !== movedId || seen.current === revision) return;
      const dx = old.left + old.width / 2 - place.left - place.width / 2;
      const dy = old.bottom - place.bottom;
      const scale = old.height / place.height;
      const at = (x: number, y: number, s: number) => `translate(${x}px, ${y}px) scale(${s})`;
      const lift = place.height * 0.35;
      doll.animate(
        [
          { transform: at(dx, dy, scale), easing: "cubic-bezier(.3,0,.5,1)" },
          { transform: at(dx * 0.12, dy * 0.12 - lift, 1.08), offset: 0.7, easing: "cubic-bezier(.6,0,.9,.6)" },
          { transform: "scale(1.09, .9)", offset: 0.9 },
          { transform: "none" },
        ],
        { duration: FLIGHT_MS },
      );
    });
    places.current = current;
    seen.current = revision;
  });
}
