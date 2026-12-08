"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ArrowUpRight } from "lucide-react";
import { useTripCtx } from "@/components/trip/TripContext";
import { btn } from "@/components/ui/buttons";
import { formatCompact, formatMoney } from "@/lib/engine/money";
import { DayLabel, spendCurve, spendScale } from "@/components/overview/chartParts";
import { cardCls, Title } from "@/components/overview/cardParts";

/** Daily buckets come from the same live trip snapshot as the expense list. */
export function DailyAreaCard() {
  const { bundle, analysis } = useTripCtx();
  const cur = bundle.trip.currency;
  const recorded = analysis.byDay.filter((day) => day.count > 0);
  const days = recorded.slice(-14);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const selected = days.find((day) => day.date === selectedDate) ?? days.at(-1);
  const index = selected ? days.indexOf(selected) : -1;
  const previous = days[index - 1];
  const next = days[index + 1];
  useEffect(() => {
    const container = scroller.current;
    if (!container) return;
    const reveal = () => {
      const point = container.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
      if (!point) return;
      const bounds = point.getBoundingClientRect();
      const frame = container.getBoundingClientRect();
      if (bounds.left < frame.left) container.scrollLeft += bounds.left - frame.left;
      if (bounds.right > frame.right) container.scrollLeft += bounds.right - frame.right;
    };
    reveal();
    // Re-scroll only when the chart's width really changes. Reacting to every resize let a scrollbar that
    // appears and disappears feed back into the scroll, and the chart shook from side to side.
    let width = container.clientWidth;
    const observer = new ResizeObserver(() => {
      if (Math.abs(container.clientWidth - width) < 24) return;
      width = container.clientWidth;
      reveal();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [selected?.date, days.length]);
  const max = spendScale(Math.max(1, ...days.map((day) => day.total)));
  const chartId = useId();
  const points = days.map((day, index) => ({
    x: ((index + 0.5) / days.length) * 100,
    y: 100 - (day.total / max) * 92,
  }));
  const first = points[0];
  const last = points.at(-1);
  const line = spendCurve(points);
  const area = first && last ? `${line} L${last.x},100 H${first.x} Z` : "";
  const span = days.length > 1 ? `${days[0]?.label} – ${days.at(-1)?.label}` : days[0]?.label;

  return (
    <section aria-labelledby="area-t" className={`${cardCls} md:col-span-2`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <Title id="area-t">Daily spend</Title>
          <p className="mt-1 text-caption text-muted">
            {span ? `${span} · Days with recorded expenses` : "Totals from your trip expenses"}
          </p>
        </div>
        <Link href={`/t/${bundle.trip.id}/insights`} className={btn.corner} aria-label="Open spending by day">
          <ArrowUpRight size={18} aria-hidden="true" />
        </Link>
      </div>
      {selected ? (
        <>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div aria-live="polite" aria-atomic="true">
              <p className="text-[1.85rem] font-semibold leading-tight tracking-tight tabular-nums text-ink">
                {formatMoney(selected.total, cur)}
              </p>
              <p className="mt-1 text-caption text-muted">
                {selected.label} · {selected.count} {selected.count === 1 ? "expense" : "expenses"}
              </p>
            </div>
            {days.length > 1 && (
              <div className="flex rounded-full border border-line bg-ink/[0.03]">
                <button
                  className={btn.icon + " disabled:opacity-35"}
                  type="button"
                  aria-label="Previous spending day"
                  disabled={!previous}
                  onClick={() => previous && setSelectedDate(previous.date)}
                >
                  <ChevronLeft size={17} />
                </button>
                <button
                  className={btn.icon + " disabled:opacity-35"}
                  type="button"
                  aria-label="Next spending day"
                  disabled={!next}
                  onClick={() => next && setSelectedDate(next.date)}
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            )}
          </div>
          <div className="mt-4 flex gap-3">
            <div
              aria-hidden="true"
              className="flex h-32 shrink-0 flex-col justify-between pt-2 text-right text-caption tabular-nums text-muted sm:h-40"
            >
              <span>{formatCompact(max, cur)}</span>
              <span>{formatCompact(Math.round(max / 2), cur)}</span>
              <span>{formatMoney(0, cur)}</span>
            </div>
            <div
              ref={scroller}
              className="min-w-0 flex-1 overflow-x-auto overflow-y-hidden overscroll-x-contain pb-1"
            >
              <div
                role="group"
                aria-label="Choose a day"
                className="relative grid"
                style={{
                  gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`,
                  minWidth: `${days.length * 2.75}rem`,
                }}
              >
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 flex h-32 flex-col justify-between pt-[10px] sm:h-40 sm:pt-[13px]"
                  aria-hidden="true"
                >
                  <span className="border-t border-dashed border-line" />
                  <span className="border-t border-dashed border-line" />
                  <span className="border-t border-dashed border-line" />
                </div>
                <svg
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-32 w-full sm:h-40"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                >
                  <defs>
                    <linearGradient id={`${chartId}-fill`} x2="0" y2="100%" gradientUnits="objectBoundingBox">
                      <stop stopColor="rgb(var(--accent))" stopOpacity=".46" />
                      <stop offset="0.6" stopColor="rgb(var(--accent))" stopOpacity=".13" />
                      <stop offset="1" stopColor="rgb(var(--accent))" stopOpacity=".01" />
                    </linearGradient>
                    <clipPath id={`${chartId}-reveal`}>
                      <rect className="chart-reveal" width="100" height="100" />
                    </clipPath>
                  </defs>
                  <g clipPath={`url(#${chartId}-reveal)`}>
                    <path d={area} fill={`url(#${chartId}-fill)`} />
                    <path
                      d={line}
                      fill="none"
                      stroke="rgb(var(--accent))"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                </svg>
                {days.map((day, index) => (
                  <button
                    type="button"
                    key={day.date}
                    aria-pressed={selected.date === day.date}
                    aria-label={`${day.label}: ${formatMoney(day.total, cur)}`}
                    tabIndex={selected.date === day.date ? 0 : -1}
                    onKeyDown={(event) => {
                      const nextIndex = {
                        ArrowLeft: Math.max(0, index - 1),
                        ArrowRight: Math.min(days.length - 1, index + 1),
                        Home: 0,
                        End: days.length - 1,
                      }[event.key];
                      const nextDay = nextIndex === undefined ? undefined : days[nextIndex];
                      if (nextIndex === undefined || !nextDay) return;
                      event.preventDefault();
                      setSelectedDate(nextDay.date);
                      event.currentTarget.parentElement?.querySelectorAll("button")[nextIndex]?.focus();
                    }}
                    className="group relative min-w-0 rounded-lg text-caption text-muted hover:bg-ink/5 aria-pressed:text-ink focus-visible:-outline-offset-2"
                    onClick={() => setSelectedDate(day.date)}
                  >
                    <span aria-hidden="true" className="relative block h-32 sm:h-40">
                      <span className="absolute inset-y-0 left-1/2 hidden border-l border-dashed border-accent/55 group-hover:block group-aria-pressed:block" />
                      <span
                        className="daily-spend-point absolute left-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-accent bg-panel group-aria-pressed:bg-accent group-aria-pressed:ring-4 group-aria-pressed:ring-accent/20"
                        style={{
                          top: `${points[index]?.y}%`,
                          animationDelay: `${(points[index]?.x ?? 0) * 5}ms`,
                        }}
                      />
                    </span>
                    <span className="flex min-h-11 items-center justify-center pt-1 group-aria-pressed:font-semibold">
                      <span className="rounded-lg px-1.5 py-1 group-aria-pressed:bg-accent-soft">
                        <DayLabel label={day.label} />
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
          {recorded.length > days.length && (
            <Link
              href={`/t/${bundle.trip.id}/insights`}
              className="mt-2 inline-block text-caption text-accent underline"
            >
              Showing the latest 14 spending days. View all days
            </Link>
          )}
        </>
      ) : (
        <div className="mt-4 rounded-2xl border border-dashed border-line py-9 text-center">
          <p className="font-medium text-ink">No expenses yet</p>
          <p className="mt-1 text-caption text-muted">
            Your daily totals will appear here after you add an expense.
          </p>
        </div>
      )}
    </section>
  );
}
