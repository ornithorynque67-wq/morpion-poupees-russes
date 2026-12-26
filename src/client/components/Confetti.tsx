import { useEffect, useRef } from "react";

const COLORS = ["#e2412e", "#f6bd3b", "#fbf1df", "#4fae8b", "#ff8672"];
const PIECES = 130;
const DURATION_MS = 3800;

/** Une pluie de confettis, une seule fois, sans gêner les clics. */
export function Confetti() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const element = canvas.current!;
    const pen = element.getContext("2d")!;
    const ratio = Math.min(devicePixelRatio, 2);
    const width = innerWidth;
    const height = innerHeight;
    element.width = width * ratio;
    element.height = height * ratio;
    pen.scale(ratio, ratio);

    const pieces = Array.from({ length: PIECES }, (_, i) => {
      const fromLeft = i % 2 === 0;
      return {
        x: fromLeft ? -10 : width + 10,
        y: height * (0.35 + Math.random() * 0.25),
        vx: (fromLeft ? 1 : -1) * width * (0.15 + Math.random() * 0.75),
        vy: -height * (0.45 + Math.random() * 0.75),
        size: 6 + Math.random() * 7,
        spin: Math.random() * 12 - 6,
        color: COLORS[i % COLORS.length],
        round: Math.random() < 0.3,
      };
    });

    let frame = 0;
    const start = performance.now() + 450; // Le pion gagnant se pose d'abord.
    const draw = (now: number) => {
      const t = Math.max(0, now - start) / 1000;
      pen.clearRect(0, 0, width, height);
      if (t * 1000 > DURATION_MS) return;
      pen.globalAlpha = Math.min(1, (DURATION_MS / 1000 - t) * 1.5);
      for (const p of pieces) {
        const drag = (1 - Math.exp(-1.6 * t)) / 1.6;
        pen.save();
        pen.translate(p.x + p.vx * drag, p.y + p.vy * drag + height * 0.17 * t * t);
        pen.rotate(p.spin * t);
        pen.scale(1, Math.cos(p.spin * t * 1.7));
        pen.fillStyle = p.color;
        if (p.round) {
          pen.beginPath();
          pen.arc(0, 0, p.size / 2, 0, 7);
          pen.fill();
        } else pen.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
        pen.restore();
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);

  return <canvas ref={canvas} className="confetti" aria-hidden="true" />;
}
