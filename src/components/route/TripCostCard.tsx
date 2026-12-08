"use client";

import { useMemo, useState } from "react";
import { useTripCtx } from "@/components/trip/TripContext";
import { Card } from "@/components/ui/Card";
import { Segmented } from "@/components/ui/Segmented";
import { estimateTrip, TRAVEL_CLASS, type TripStyle } from "@/lib/engine/estimate";
import { formatMoney } from "@/lib/engine/money";

const STYLE_OPTIONS = [
  { value: "budget", label: "Budget" },
  { value: "comfort", label: "Comfort" },
  { value: "premium", label: "Premium" },
] as const;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "What will this trip cost?": travel from the fare table plus typical stay, food and local prices. */
export function TripCostCard() {
  const { bundle, analysis } = useTripCtx();
  const [style, setStyle] = useState<TripStyle>("comfort");
  const e = useMemo(
    () => estimateTrip(bundle.trip, bundle.stops, bundle.members, style),
    [bundle.trip, bundle.stops, bundle.members, style],
  );
  if (!e) return null;
  const cur = bundle.trip.currency;
  const money = (m: number) => formatMoney(m, cur, { whole: true });
  const budget = Object.values(bundle.trip.budgets).reduce((s, v) => s + (v ?? 0), 0);
  const rows = [
    { label: "Travel", hint: TRAVEL_CLASS[style].label, value: e.travel },
    {
      label: "Stay",
      hint: `${plural(e.nights, "night", "nights")}, ${plural(e.rooms, "room", "rooms")} for two`,
      value: e.stay,
    },
    { label: "Food", hint: `${plural(e.days, "day", "days")} for ${e.people}`, value: e.food },
    { label: "Local travel and tickets", hint: "autos, cabs, entry fees", value: e.local },
  ];
  return (
    <Card id="trip-cost" title="What this trip may cost" className="mt-5">
      <div className="-mt-2 mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-label text-muted">A rough plan before you book. Pick how you like to travel.</p>
        <Segmented label="Travel style" value={style} options={STYLE_OPTIONS} onChange={setStyle} size="sm" />
      </div>
      <div className="grid gap-6 md:grid-cols-[1fr_1.4fr] md:items-center">
        <div>
          <p className="text-[clamp(2.2rem,5vw,3.2rem)] font-semibold leading-none tracking-[-0.03em] tabular-nums">
            {money(e.total)}
          </p>
          <p className="mt-2 text-label text-ink">
            About <b className="tabular-nums">{money(e.perPerson)}</b> per person for{" "}
            {plural(e.people, "person", "people")}
          </p>
          {analysis.total > 0 && (
            <p className="mt-2 text-label text-muted">
              Spent so far: <b className="tabular-nums text-ink">{money(analysis.total)}</b> (
              {Math.round((analysis.total / Math.max(1, e.total)) * 100)}% of this estimate)
            </p>
          )}
          {budget > 0 && (
            <p className={`mt-2 text-label ${e.total > budget ? "text-bad" : "text-good"}`}>
              {e.total > budget
                ? `${money(e.total - budget)} more than your ${money(budget)} budget`
                : `Fits your ${money(budget)} budget, with ${money(budget - e.total)} to spare`}
            </p>
          )}
        </div>
        <dl className="grid gap-3 text-label">
          {rows.map((r) => (
            <div
              key={r.label}
              className="flex items-baseline justify-between gap-3 border-b border-line pb-2 last:border-0"
            >
              <dt className="min-w-0">
                <span className="font-medium text-ink">{r.label}</span>{" "}
                <span className="text-caption text-muted">· {r.hint}</span>
              </dt>
              <dd className="shrink-0 tabular-nums">{money(r.value)}</dd>
            </div>
          ))}
        </dl>
      </div>
      <p className="mt-4 text-caption text-muted">
        Typical prices, not quotes. Check the booking links on each leg before you pay.
        {e.unknownLegs > 0 &&
          ` Travel leaves out ${plural(e.unknownLegs, "leg", "legs")} without a map position.`}
      </p>
    </Card>
  );
}
