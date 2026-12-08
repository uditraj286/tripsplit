import { SiteLogo } from "@/components/ui/SiteLogo";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import type { Change } from "@/lib/engine/deals";

export type Money = (v: number) => string;

export const card =
  "rounded-2xl border border-line bg-surface shadow-[0_1px_0_rgb(var(--glass-hi)/0.6)_inset]";
export const kicker = "text-[0.7rem] font-medium text-muted";

/** Cheaper is good: a fall is green with a down arrow, a rise is red with an up arrow. Words for screen readers. */
export function ChangeChip({
  change,
  money,
  suffix,
}: {
  change: Change | null;
  money: Money;
  suffix?: string;
}) {
  if (!change) return null;
  const down = change.delta < 0;
  const flat = change.delta === 0;
  const Icon = down ? ArrowDownRight : ArrowUpRight;
  let tone = "bg-bad/10 text-bad";
  if (down) tone = "bg-good/15 text-good";
  if (flat) tone = "bg-ink/10 text-muted";
  const word = down ? "down" : "up";
  const said = flat ? "no change" : `${word} ${money(Math.abs(change.delta))}, ${Math.abs(change.pct)}%`;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[0.7rem] font-semibold tabular-nums ${tone}`}
    >
      {!flat && <Icon size={12} aria-hidden="true" />}
      <span aria-hidden="true">{flat ? "0%" : `${Math.abs(change.pct)}%`}</span>
      <span className="sr-only">
        {said}
        {suffix ? ` ${suffix}` : ""}
      </span>
    </span>
  );
}

/** A tiny line for a stat card; decoration only, the card's words carry the meaning. */
export function Sparkline({
  values,
  tone = "accent",
}: {
  values: readonly number[];
  tone?: "accent" | "good" | "bad";
}) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const span = Math.max(1, Math.max(...values) - min);
  const d = values
    .map(
      (v, i) =>
        `${i ? "L" : "M"}${((i / (values.length - 1)) * 60).toFixed(1)},${(20 - ((v - min) / span) * 16).toFixed(1)}`,
    )
    .join(" ");
  return (
    <svg viewBox="0 0 60 24" className="h-6 w-14 shrink-0" aria-hidden="true">
      <path d={d} fill="none" stroke={`rgb(var(--${tone}))`} strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

/** A booking site's own logo, or its initials when we have no logo for it. */
export function SiteAvatar({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  return <SiteLogo name={name} size={size} />;
}

/** "Live" pill with a pulsing dot (still under reduced motion). */
export function LiveBadge({ note }: { note: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-good/15 px-2.5 py-1 text-caption font-semibold text-good">
      <span className="relative flex h-2 w-2" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full rounded-full bg-good opacity-60 motion-safe:animate-ping" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-good" />
      </span>
      Live<span className="sr-only">: {note}</span>
    </span>
  );
}
