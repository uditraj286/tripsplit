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
import { netTone } from "@/lib/labels";
import type { Currency } from "@/lib/domain/types";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { btn } from "@/components/ui/buttons";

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
      <PageHeader title="Balances" hint="Who paid more than their part, and who paid less." />
      <BalanceSummary rows={rows} />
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
              <p className={`mt-4 text-[1.6rem] font-semibold leading-tight tabular-nums ${tone}`}>
                {plainNet(r.net, cur)}
              </p>
              <p className="text-label text-muted">{netHint(r.net, m.uid === me.uid)}</p>
              <dl className="mt-4 space-y-3 text-label">
                <div className="grid grid-cols-[1fr_auto]">
                  <dt className="text-muted">Paid for the group</dt>
                  <dd className="tabular-nums">{formatMoney(r.paid, cur, { whole: true })}</dd>
                  <dd aria-hidden="true" className="col-span-2 mt-1 h-2 rounded-full bg-subtle">
                    <div className="hatch h-2 rounded-full" style={{ width: `${(r.paid / max) * 100}%` }} />
                  </dd>
                </div>
                <div className="grid grid-cols-[1fr_auto]">
                  <dt className="text-muted">{m.uid === me.uid ? "Your part" : "Their part"} of the bills</dt>
                  <dd className="tabular-nums">{formatMoney(r.consumed, cur, { whole: true })}</dd>
                  <dd aria-hidden="true" className="col-span-2 mt-1 h-2 rounded-full bg-subtle">
                    <div
                      className="h-2 rounded-full bg-pink"
                      style={{ width: `${(r.consumed / max) * 100}%` }}
                    />
                  </dd>
                </div>
                {(r.sent > 0 || r.received > 0) && (
                  <div className="flex justify-between">
                    <dt className="text-muted">Paid back / received</dt>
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
                {open === m.uid ? "Hide details" : "How was this worked out?"}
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
                            ? `paid ${formatMoney(l.paid, cur)} · part ${formatMoney(l.share, cur)}`
                            : "money paid back"}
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
      <Card id="as-of" className="mt-5">
        <label
          htmlFor="as-of-day"
          className="flex flex-wrap items-baseline justify-between gap-2 text-label font-medium"
        >
          Look back at an earlier day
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
          Move the slider to see who owed what at the end of any day. Right end = today.
        </p>
      </Card>
    </>
  );
}

function asOfLabel(day: number, days: readonly string[]): string {
  if (day >= days.length) return "now";
  const date = formatDate(Date.parse(days[day] + "T12:00:00Z"));
  return `end of Day ${day + 1} (${date})`;
}

/** "Gets back ₹5,630" / "Has to pay ₹3,920" / "All square", in whole rupees. */
function plainNet(net: number, cur: Currency): string {
  const amount = formatMoney(Math.abs(net), cur, { whole: true });
  if (Math.round(net / 100) === 0) return "All square";
  return net > 0 ? `Gets back ${amount}` : `Has to pay ${amount}`;
}

function netHint(net: number, mine: boolean): string {
  if (Math.round(net / 100) === 0) return "Nothing to pay or get back.";
  if (net > 0) return mine ? "You paid more than your part." : "Paid more than their part.";
  return mine ? "You paid less than your part." : "Paid less than their part.";
}

/** One sentence on top: who still has to pay and who gets money back. */
function BalanceSummary({ rows }: { rows: Map<string, { net: number }> }) {
  const { bundle } = useTripCtx();
  const name = (uid: string) => bundle.members.find((m) => m.uid === uid)?.name ?? "Someone";
  const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0]);
  const entries = [...rows.entries()];
  const payers = entries.filter(([, r]) => Math.round(r.net / 100) < 0).map(([uid]) => name(uid));
  const getters = entries.filter(([, r]) => Math.round(r.net / 100) > 0).map(([uid]) => name(uid));
  const verb = (xs: string[], one: string, many: string) => (xs.length === 1 ? one : many);
  let headline = "Everyone is square. Nobody owes anything.";
  if (payers.length)
    headline = `${list(payers)} still ${verb(payers, "has", "have")} to pay. ${list(getters)} ${verb(getters, "gets", "get")} money back.`;
  return (
    <Card id="summary" className="mb-5">
      <p className="text-[1.15rem] font-medium leading-snug text-ink">{headline}</p>
      <p className="mt-2 text-label text-muted">
        A balance is what someone paid for the group minus their part of the bills.
      </p>
      {payers.length > 0 && (
        <Link href={`/t/${bundle.trip.id}/settle`} className={`${btn.primary} mt-4`}>
          See who pays whom <ArrowRight size={16} aria-hidden="true" />
        </Link>
      )}
    </Card>
  );
}
