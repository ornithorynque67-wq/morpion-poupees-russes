import { useState } from "react";

export interface Bar { readonly label: string; readonly value: number }

/** Colonnes d'une seule série. La valeur lue s'affiche au-dessus, au doigt, à la souris ou au clavier. */
export function BarChart({ title, bars, unit, ticks }: {
  title: string; bars: readonly Bar[]; unit: string; ticks: readonly number[];
}) {
  const [active, setActive] = useState<number | null>(null);
  const top = Math.max(1, ...bars.map((b) => b.value));
  const shown = active === null ? null : bars[active];
  return (
    <figure className="chart">
      <figcaption>
        <h2>{title}</h2>
        <p className="chart-read">{shown ? <><strong>{shown.value}</strong> {unit}, {shown.label}</> : `Maximum : ${top === 1 && bars.every((b) => !b.value) ? 0 : top} ${unit}`}</p>
      </figcaption>
      <div className="bars" onPointerLeave={() => setActive(null)}>
        {bars.map((bar, i) => (
          <button key={bar.label} type="button" className={i === active ? "is-read" : ""} aria-label={`${bar.label} : ${bar.value} ${unit}`}
            onPointerEnter={() => setActive(i)} onFocus={() => setActive(i)} onClick={() => setActive(i)} onBlur={() => setActive(null)}>
            <span style={{ height: `${(bar.value / top) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="chart-axis" aria-hidden="true">
        {ticks.map((i) => <span key={i} style={{ left: `${((i + 0.5) / bars.length) * 100}%` }}>{bars[i].label}</span>)}
      </div>
    </figure>
  );
}
