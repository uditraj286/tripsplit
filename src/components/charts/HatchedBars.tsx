"use client";

import { useState } from "react";

export interface BarDatum {
  key: string;
  label: string;
  value: number;
  /** Short line shown in the tooltip ("3 expenses · 72% stay"). */
  detail: string;
  valueLabel: string;
}

/**
 * The reference's stepped "funnel" of hatched columns, one per stop in route order. The selected column is solid,
 * with a floating tooltip. Each column is a button, so it works with keyboard and screen readers, and values are
 * written above the bars (never colour alone).
 */
export function HatchedBars({ data, axisLabel }: { data: BarDatum[]; axisLabel: (v: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const peak = data.reduce((best, d, i) => (d.value > (data[best]?.value ?? -1) ? i : best), 0);
  const [active, setActive] = useState(peak);
  const ticks = [1, 0.75, 0.5, 0.25].map((f) => f * max);
  const cur = data[active];
  return (
    <div className="relative">
      <div className="flex gap-2">
        <ul
          aria-hidden="true"
          className="hidden w-14 shrink-0 flex-col justify-between pb-1 pt-[4.5rem] text-caption text-muted sm:flex"
          style={{ height: 340 }}
        >
          {ticks.map((t) => (
            <li key={t}>{axisLabel(t)}</li>
          ))}
        </ul>
        <ol
          className="grid min-w-0 flex-1"
          style={{ gridTemplateColumns: `repeat(${Math.max(data.length, 1)}, minmax(0, 1fr))` }}
        >
          {data.map((d, i) => {
            const h = Math.max(4, Math.round((d.value / max) * 100));
            const on = i === active;
            return (
              <li
                key={d.key}
                className={`relative flex flex-col border-l border-line px-1.5 sm:px-3 ${on ? "bg-gradient-to-b from-accent-soft/70 to-transparent" : ""}`}
                style={{ height: 340 }}
              >
                <button
                  type="button"
                  onClick={() => setActive(i)}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  aria-pressed={on}
                  aria-label={`${d.label}: ${d.valueLabel}, ${d.detail}`}
                  className="absolute inset-0 z-10 rounded-none"
                />
                <p className={`truncate text-caption ${on ? "font-medium text-ink" : "text-muted"}`}>
                  {d.label}
                </p>
                <p
                  className={`truncate text-[clamp(1rem,2.2vw,1.9rem)] tabular-nums tracking-tight ${on ? "text-ink" : "text-muted/80"}`}
                >
                  {d.valueLabel}
                </p>
                <div className="mt-auto flex flex-col items-stretch">
                  <span className="mx-auto mb-2 h-1.5 w-8 rounded-full bg-accent/60" aria-hidden="true" />
                  <div
                    aria-hidden="true"
                    className={`rounded-t-md transition-all duration-500 ease-standard ${on ? "bg-gradient-to-br from-accent to-[#3b1fd1]" : "hatch"}`}
                    style={{ height: `${h * 2}px` }}
                  />
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      {cur && (
        <p
          className="pointer-events-none absolute left-1/2 top-[45%] z-20 hidden -translate-x-1/2 whitespace-nowrap rounded-full glass-card px-4 py-2 text-caption sm:block"
          aria-hidden="true"
        >
          <span className="font-semibold">{cur.valueLabel}</span>{" "}
          <span className="text-muted">{cur.label}</span> <span className="text-muted">| {cur.detail}</span>
        </p>
      )}
    </div>
  );
}
