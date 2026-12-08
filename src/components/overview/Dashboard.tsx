"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ArrowUpRight, Receipt, Wallet, WalletCards } from "lucide-react";
import { useTripCtx } from "@/components/trip/TripContext";
import { AiNote, DeltaChip, KpiCard } from "@/components/ui/Kpi";
import { CountUp } from "@/components/ui/CountUp";
import { btn } from "@/components/ui/buttons";
import { formatCompact, formatMoney } from "@/lib/engine/money";
import { CATEGORY_LABEL } from "@/lib/labels";
import { nameOf } from "@/lib/data/actions";
import {
  budgetUse,
  DAY_PARTS,
  lastDayVsAverage,
  settledPercent,
  spendByDayPart,
  spendHeatmap,
} from "@/lib/dashboard";
import { useRecommendations } from "@/components/ai/useRecommendations";
import { useNow } from "@/lib/useNow";
import { dayKey } from "@/lib/engine/time";

const cardCls = "glass-card print-card relative min-w-0 rounded-card p-5 sm:p-6";
const Title = ({ id, children }: { id: string; children: React.ReactNode }) => (
  <h2 id={id} className="text-[1.2rem] font-medium tracking-[-0.01em] text-ink">
    {children}
  </h2>
);

/** Row 1 of the reference: three KPI tiles. */
export function KpiRow() {
  const { bundle, analysis, me } = useTripCtx();
  const cur = bundle.trip.currency;
  const base = `/t/${bundle.trip.id}`;
  const use = budgetUse(analysis);
  const trend = lastDayVsAverage(analysis);
  const mine = analysis.people.find((p) => p.uid === me.uid)?.net ?? 0;
  const lastDay = analysis.byDay.filter((d) => d.count > 0).at(-1);
  return (
    <>
      <KpiCard
        icon={Wallet}
        label="Total spent"
        href={`${base}/insights`}
        linkLabel="Open spending insights"
        value={<CountUp value={analysis.total} format={(v) => formatCompact(v, cur)} />}
        chip={
          use && (
            <DeltaChip up={use.percent <= 100} label="Budget used:">
              {use.percent}%
            </DeltaChip>
          )
        }
        note={
          use
            ? `${use.percent}% of the ${formatMoney(use.budget, cur)} budget`
            : `${formatMoney(analysis.total, cur)} in all`
        }
      />
      <KpiCard
        icon={WalletCards}
        label="Your balance"
        href={`${base}/settle`}
        linkLabel="Settle up"
        value={<CountUp value={Math.abs(mine)} format={(v) => formatCompact(v, cur)} />}
        chip={mine !== 0 && <DeltaChip up={mine > 0}>{mine > 0 ? "You’re owed" : "You owe"}</DeltaChip>}
        note={mine === 0 ? "You’re all square" : "After every expense and payment so far"}
      />
      <KpiCard
        icon={Receipt}
        label="Expenses logged"
        href={`${base}/expenses`}
        linkLabel="See all expenses"
        value={<CountUp value={analysis.expenseCount} format={(v) => String(Math.round(v))} />}
        chip={
          trend && (
            <DeltaChip up={trend.percent <= 0} label={`${trend.name} against the daily average:`}>
              {trend.percent > 0 ? "+" : ""}
              {trend.percent}%
            </DeltaChip>
          )
        }
        note={
          trend
            ? `${trend.name} spend against the daily average`
            : lastDay && `${lastDay.count} on ${lastDay.name}`
        }
      />
    </>
  );
}

const LEVEL = ["hatch [--hatch:var(--muted)] opacity-40", "bg-accent/35", "bg-accent/65", "bg-accent"];
/** A day after today: nothing could have been spent yet, so it is outlined instead of hatched as "nothing". */
const UPCOMING = "border border-dashed border-ink/25";

/** The reference's activity heatmap: spending per category per day, plus a time-of-day split bar. */
export function HeatmapCard() {
  const { bundle, analysis } = useTripCtx();
  const cur = bundle.trip.currency;
  const h = useMemo(() => spendHeatmap(bundle, analysis), [bundle, analysis]);
  const parts = useMemo(() => spendByDayPart(bundle), [bundle]);
  const today = dayKey(useNow(), bundle.trip.timeZone);
  const third = Math.round(h.max / 3);
  const hasUpcoming = h.dates.some((d) => d > today);
  const PART_BG = { morning: "bg-[#a3e635]", afternoon: "bg-accent", evening: "bg-ink/25" } as const;
  return (
    <section aria-labelledby="heat-t" className={`${cardCls} flex flex-col lg:row-span-2`}>
      <Title id="heat-t">Spending heatmap</Title>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted" aria-label="Legend">
        <li className="flex items-center gap-1.5">
          <span className={`h-3 w-4 rounded ${LEVEL[0]}`} /> Nothing
        </li>
        <li className="flex items-center gap-1.5">
          <span className={`h-3 w-4 rounded ${LEVEL[1]}`} /> Under {formatMoney(third, cur, { whole: true })}
        </li>
        <li className="flex items-center gap-1.5">
          <span className={`h-3 w-4 rounded ${LEVEL[3]}`} /> Over{" "}
          {formatMoney(third * 2, cur, { whole: true })}
        </li>
        {hasUpcoming && (
          <li className="flex items-center gap-1.5">
            <span className={`h-3 w-4 rounded ${UPCOMING}`} /> Still to come
          </li>
        )}
      </ul>
      {h.rows.length === 0 ? (
        <p className="mt-6 text-label text-muted">Add expenses to see when and where the money goes.</p>
      ) : (
        <div className="mt-5">
          <table className="w-full table-fixed border-separate border-spacing-1 text-caption">
            <caption className="sr-only">Spending per category on each day of the trip</caption>
            <colgroup>
              <col className="w-[4.5rem]" />
            </colgroup>
            <thead>
              <tr>
                <th scope="col" className="sr-only">
                  Category
                </th>
                {h.days.map((d, i) => (
                  <th key={d} scope="col" className="pt-1 font-normal text-muted">
                    <DayLabel label={h.labels[i] ?? ""} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {h.rows.map((cat, r) => (
                <tr key={cat}>
                  <th scope="row" className="truncate pr-1 text-left font-normal text-muted">
                    {CATEGORY_LABEL[cat]}
                  </th>
                  {h.cells
                    .filter((c) => c.category === cat)
                    .map((c, k) => {
                      const upcoming = c.total === 0 && (h.dates[k] ?? "") > today;
                      const said = upcoming ? "still to come" : formatMoney(c.total, cur);
                      return (
                        <td key={c.day} className="p-0">
                          <span
                            title={`${CATEGORY_LABEL[cat]}, ${h.labels[k]}: ${said}`}
                            className={`pop-in block h-9 rounded-lg ${upcoming ? UPCOMING : LEVEL[c.level]}`}
                            style={{ animationDelay: `${(r * h.days.length + k) * 22}ms` }}
                          >
                            <span className="sr-only">{c.total || upcoming ? said : "nothing"}</span>
                          </span>
                        </td>
                      );
                    })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-auto pt-6">
        <div className="flex h-2 gap-1 overflow-hidden rounded-full" aria-hidden="true">
          {DAY_PARTS.map((p) => (
            <span
              key={p.key}
              className={`${PART_BG[p.key]} rounded-full`}
              style={{ flexGrow: parts[p.key] || 0.001 }}
            />
          ))}
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-2">
          {DAY_PARTS.map((p) => (
            <div key={p.key}>
              <dt className="sr-only">{p.label}</dt>
              <dd className="text-[1.35rem] font-medium tabular-nums text-ink">{parts[p.key]}%</dd>
              <dd className="text-caption text-muted">{p.label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/** "9 Dec" stacks as "9" over "Dec" so it never wraps sideways. */
function DayLabel({ label }: { label: string }) {
  const [day, month] = label.split(" ");
  return (
    <span className="flex flex-col items-center">
      <span>{day}</span>
      <span className="text-[9px] uppercase tracking-wide opacity-70">{month}</span>
    </span>
  );
}

// Horizontal tangents preserve the shape of the daily totals without overshooting the values.
function spendCurve(points: { x: number; y: number }[]) {
  return points
    .map((point, index) => {
      const prev = points[index - 1];
      if (!prev) return `M${point.x},${point.y}`;
      const mid = (prev.x + point.x) / 2;
      return `C${mid},${prev.y} ${mid},${point.y} ${point.x},${point.y}`;
    })
    .join(" ");
}

/** Round the top of the scale to a readable amount in the trip currency. */
function spendScale(peak: number) {
  const unit = 10 ** Math.floor(Math.log10(peak));
  const step = [1, 2, 2.5, 5, 10].find((value) => value * unit >= peak) ?? 10;
  return step * unit;
}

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

/** A column of 12 bars, filled from the bottom (the reference's comparison meters). */
function Meter({ percent, tone, label }: { percent: number; tone: "good" | "bad"; label: string }) {
  const n = 12;
  const on = Math.round((Math.max(0, Math.min(100, percent)) / 100) * n);
  const fill = tone === "good" ? "bg-[#a3e635]" : "bg-[#ef4444]";
  return (
    <div role="img" aria-label={label} className="flex flex-col-reverse gap-1">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className={`h-1.5 rounded-full ${i < on ? fill : "bg-ink/[0.07]"}`} />
      ))}
    </div>
  );
}

/** The reference's "AI-derived comparison": budget left vs. money still owed, with a code-written note. */
export function ComparisonCard() {
  const { bundle, analysis } = useTripCtx();
  const use = budgetUse(analysis);
  const settled = settledPercent(bundle, analysis);
  const left = use ? Math.max(0, 100 - use.percent) : 100;
  const recs = useRecommendations(6);
  const warn = recs.find((r) => r.tone === "bad") ?? recs[0];
  return (
    <section aria-labelledby="cmp-t" className={cardCls}>
      <Title id="cmp-t">Trip health</Title>
      <div className="mt-5 grid grid-cols-2 gap-5">
        <div>
          <p className="text-[2rem] font-medium leading-none tabular-nums">{use ? `${left}%` : "–"}</p>
          <p className="mb-4 mt-1 text-label text-muted">Budget left</p>
          <Meter percent={left} tone="good" label={use ? `${left}% of the budget left` : "No budget set"} />
        </div>
        <div>
          <p className="text-[2rem] font-medium leading-none tabular-nums">{100 - settled}%</p>
          <p className="mb-4 mt-1 text-label text-muted">Still to settle</p>
          <Meter
            percent={100 - settled}
            tone="bad"
            label={`${100 - settled}% of what's owed is still unpaid`}
          />
        </div>
      </div>
      {warn && <AiNote kind={warn.tone === "bad" ? "warning" : "note"}>{warn.text}</AiNote>}
    </section>
  );
}

const SHADES = ["#fb923c", "#ea580c", "#fdba74", "#c2410c", "#fed7aa", "#f97316", "#9a3412", "#ffedd5"];

/** The reference's "Audience" donut: who paid how much, with a dashed leader list. */
export function WhoPaidCard() {
  const { bundle, analysis } = useTripCtx();
  const cur = bundle.trip.currency;
  const rows = [...analysis.people].filter((p) => p.paid > 0).sort((a, b) => b.paid - a.paid);
  const total = rows.reduce((s, p) => s + p.paid, 0) || 1;
  const R = 70;
  const C = 2 * Math.PI * R;
  const lens = rows.map((p) => (p.paid / total) * C);
  const offsets = lens.map((_, i) => lens.slice(0, i).reduce((s, l) => s + l, 0));
  const top = rows[0];
  return (
    <section aria-labelledby="who-t" className={`${cardCls} md:col-span-2`}>
      <div className="flex items-center justify-between gap-3">
        <Title id="who-t">Who paid</Title>
        <Link href={`/t/${bundle.trip.id}/balances`} className={btn.soft} aria-label="Open balances">
          Balances <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <div className="mt-4 grid items-center gap-6 sm:grid-cols-[200px_1fr]">
        <div className="relative mx-auto h-[200px] w-[200px]">
          <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90" aria-hidden="true">
            <circle cx="100" cy="100" r={R} fill="none" stroke="rgb(var(--ink) / 0.08)" strokeWidth="26" />
            {rows.map((p, i) => (
              <circle
                key={p.uid}
                cx="100"
                cy="100"
                r={R}
                fill="none"
                stroke={SHADES[i % SHADES.length]}
                strokeWidth="26"
                strokeDasharray={`${Math.max(0, (lens[i] ?? 0) - 4)} ${C}`}
                strokeDashoffset={-(offsets[i] ?? 0)}
              />
            ))}
          </svg>
          <div className="absolute inset-0 grid place-content-center text-center">
            <p className="text-[1.6rem] font-medium tabular-nums">{formatCompact(analysis.total, cur)}</p>
            <p className="text-caption text-muted">Total</p>
          </div>
        </div>
        <ul className="space-y-2.5">
          {rows.map((p, i) => (
            <li key={p.uid} className="flex items-center gap-3 text-label">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: SHADES[i % SHADES.length] }}
              />
              <span className="shrink-0 text-muted">{nameOf(bundle, p.uid)}</span>
              <span aria-hidden="true" className="h-px min-w-4 flex-1 border-t border-dashed border-ink/20" />
              <span className="shrink-0 tabular-nums text-ink">{formatMoney(p.paid, cur)}</span>
              <span className="w-10 shrink-0 text-right tabular-nums text-muted">
                {Math.round((p.paid / total) * 100)}%
              </span>
            </li>
          ))}
          {!rows.length && <li className="text-label text-muted">Nobody has paid for anything yet.</li>}
        </ul>
      </div>
      {top && (
        <AiNote>
          {nameOf(bundle, top.uid)} has covered {Math.round((top.paid / total) * 100)}% of the group’s
          spending so far.
        </AiNote>
      )}
    </section>
  );
}

/** The reference's segmented "Quality score" gauge, for how much of what's owed has been paid back. */
export function SettledGauge() {
  const { bundle, analysis } = useTripCtx();
  const pct = settledPercent(bundle, analysis);
  const n = 20;
  const on = Math.round((pct / 100) * n);
  return (
    <section aria-labelledby="gauge-t" className={cardCls}>
      <div className="flex items-center justify-between gap-3">
        <Title id="gauge-t">Settled so far</Title>
        <Link href={`/t/${bundle.trip.id}/settle`} className={btn.corner} aria-label="Open Settle up">
          <ArrowUpRight size={18} aria-hidden="true" />
        </Link>
      </div>
      <div className="relative mx-auto mt-4 aspect-[2/1.15] w-full max-w-[300px]">
        <svg viewBox="0 0 240 140" className="h-full w-full" aria-hidden="true">
          {Array.from({ length: n }, (_, i) => {
            const a = Math.PI - (i / (n - 1)) * Math.PI;
            const cx = 120 + Math.cos(a) * 92;
            const cy = 124 - Math.sin(a) * 92;
            const deg = 90 - (a * 180) / Math.PI;
            return (
              <rect
                key={i}
                className="seg-in"
                style={{ animationDelay: `${i * 40}ms` }}
                x={cx - 7}
                y={cy - 17}
                width="14"
                height="34"
                rx="7"
                transform={`rotate(${deg} ${cx} ${cy})`}
                fill={i < on ? "rgb(var(--accent))" : "rgb(var(--ink) / 0.12)"}
              />
            );
          })}
        </svg>
        <div className="absolute inset-x-0 bottom-1 text-center">
          <p className="text-[2.6rem] font-medium leading-none tabular-nums">{pct}%</p>
          <p className="mt-1 text-label text-muted">of what’s owed is paid</p>
        </div>
      </div>
      <p className="sr-only">{pct}% of the money owed between friends has been paid back.</p>
    </section>
  );
}
