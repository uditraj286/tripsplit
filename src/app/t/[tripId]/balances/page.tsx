"use client";

import { useMemo, useState } from "react";
import { useTripCtx } from "@/components/trip/TripContext";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { computeBalances, explainBalance } from "@/lib/engine/balances";
import { formatMoney } from "@/lib/engine/money";
import { dateRange } from "@/lib/engine/time";
import { isCurrent, joinedAt, leftAt } from "@/lib/engine/eligibility";
import { formatDate, formatWhen } from "@/lib/datetime";
import { atIst } from "@/lib/data/demoSeed";
import { netTone, netWords } from "@/lib/labels";

/** Running balances for everyone, with a slider to see them on any day and an itemised "why". */
export default function BalancesPage() {
  const { bundle, me } = useTripCtx();
  const cur = bundle.trip.currency;
  const days = dateRange(bundle.trip.startDate, bundle.trip.endDate);
  const [day, setDay] = useState(days.length); // days.length = "now"
  const asOf =
    day >= days.length ? Number.POSITIVE_INFINITY : atIst(days[day] ?? bundle.trip.endDate, "23:59");
  const rows = useMemo(
    () => computeBalances(bundle.members, bundle.expenses, bundle.payments, asOf),
    [bundle, asOf],
  );
  const [open, setOpen] = useState<string | null>(null);
  const max = Math.max(1, ...[...rows.values()].map((r) => Math.max(r.paid, r.consumed)));

  return (
    <>
      <PageHeader title="Balances" />
      <Card id="as-of" className="mb-5">
        <label
          htmlFor="as-of-day"
          className="flex flex-wrap items-baseline justify-between gap-2 text-label font-medium"
        >
          Balances as of
          <span className="text-title tabular-nums">{asOfLabel(day, days)}</span>
        </label>
        <input
          id="as-of-day"
          type="range"
          min={0}
          max={days.length}
          value={day}
          onChange={(e) => setDay(Number(e.target.value))}
          className="mt-3 w-full accent-[rgb(var(--accent))]"
          aria-valuetext={day >= days.length ? "Now" : `Day ${day + 1}`}
        />
        <p className="mt-1 text-caption text-muted">
          Slide back to see who owed whom on any day of the trip.
        </p>
      </Card>
      <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {bundle.members.map((m) => {
          const r = rows.get(m.uid) ?? { paid: 0, consumed: 0, sent: 0, received: 0, net: 0 };
          const tone = netTone(r.net);
          const lines =
            open === m.uid
              ? explainBalance(
                  m.uid,
                  bundle.expenses.filter((e) => e.occurredAt <= asOf),
                  bundle.payments.filter((p) => p.at <= asOf),
                )
              : [];
          return (
            <li key={m.uid} className="rounded-card glass-card p-5 sm:p-6">
              <div className="flex items-center gap-3">
                <Avatar name={m.name} color={m.color} size={44} label={false} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {m.name}
                    {m.uid === me.uid && " (you)"}
                  </p>
                  <p className="text-caption text-muted">
                    Joined {formatWhen(joinedAt(m), bundle.trip.timeZone)}
                    {!isCurrent(m) && leftAt(m)
                      ? ` · left ${formatWhen(leftAt(m) ?? 0, bundle.trip.timeZone)}`
                      : ""}
                  </p>
                </div>
              </div>
              <p className={`mt-4 text-stat tabular-nums ${tone}`}>
                {formatMoney(r.net, cur, { sign: true })}
              </p>
              <p className="text-label text-muted">{netWords(r.net)}</p>
              <dl className="mt-4 space-y-3 text-label">
                <div>
                  <div className="flex justify-between">
                    <dt className="text-muted">Paid</dt>
                    <dd className="tabular-nums">{formatMoney(r.paid, cur)}</dd>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-subtle">
                    <div className="hatch h-2 rounded-full" style={{ width: `${(r.paid / max) * 100}%` }} />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between">
                    <dt className="text-muted">Their share</dt>
                    <dd className="tabular-nums">{formatMoney(r.consumed, cur)}</dd>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-subtle">
                    <div
                      className="h-2 rounded-full bg-pink"
                      style={{ width: `${(r.consumed / max) * 100}%` }}
                    />
                  </div>
                </div>
                {(r.sent > 0 || r.received > 0) && (
                  <div className="flex justify-between">
                    <dt className="text-muted">Settled up</dt>
                    <dd className="tabular-nums">
                      +{formatMoney(r.sent, cur)} / −{formatMoney(r.received, cur)}
                    </dd>
                  </div>
                )}
              </dl>
              <button
                type="button"
                onClick={() => setOpen(open === m.uid ? null : m.uid)}
                aria-expanded={open === m.uid}
                className="mt-4 text-label font-medium text-accent underline-offset-4 hover:underline"
              >
                {open === m.uid
                  ? "Hide details"
                  : whyLabel(m.uid === me.uid, formatMoney(r.net, cur, { sign: true }))}
              </button>
              {open === m.uid && (
                <ul className="mt-3 space-y-2 border-t border-line pt-3 text-caption">
                  {lines.length === 0 && <li className="text-muted">Nothing yet.</li>}
                  {lines.map((l) => (
                    <li key={`${l.kind}-${l.id}`} className="flex justify-between gap-2">
                      <span className="min-w-0">
                        <span className="block truncate text-ink">{l.title}</span>
                        <span className="text-muted">
                          {l.kind === "expense"
                            ? `paid ${formatMoney(l.paid, cur)} · share ${formatMoney(l.share, cur)}`
                            : "payment"}
                        </span>
                      </span>
                      <span className={`shrink-0 tabular-nums ${l.delta >= 0 ? "text-good" : "text-bad"}`}>
                        {formatMoney(l.delta, cur, { sign: true })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function asOfLabel(day: number, days: readonly string[]): string {
  if (day >= days.length) return "now";
  const date = formatDate(Date.parse(days[day] + "T12:00:00Z"));
  return `end of Day ${day + 1} (${date})`;
}

function whyLabel(mine: boolean, amount: string): string {
  return `Why ${mine ? "is my" : "is this"} balance ${amount}?`;
}
