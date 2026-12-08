"use client";

import Link from "next/link";
import { MoreHorizontal } from "lucide-react";
import { useTripCtx } from "@/components/trip/TripContext";
import { Card } from "@/components/ui/Card";
import { StepLine } from "@/components/charts/StepLine";
import { DotMatrix } from "@/components/charts/DotMatrix";
import { formatCompact, formatMoney } from "@/lib/engine/money";
import { btn } from "@/components/ui/buttons";
import { nameOf } from "@/lib/data/actions";

const More = ({ href, label }: { href: string; label: string }) => (
  <Link href={href} className={btn.icon} aria-label={label}>
    <MoreHorizontal size={18} aria-hidden="true" />
  </Link>
);

/** Reference "Retention" card: spend per trip day as a stepped line. */
export function DailyTrend() {
  const { bundle, analysis } = useTripCtx();
  const cur = bundle.trip.currency;
  return (
    <Card
      id="daily"
      title="Daily spend"
      action={<More href={`/t/${bundle.trip.id}/insights`} label="See spending by day" />}
    >
      <StepLine
        points={analysis.byDay.map((d) => ({ label: d.label, value: d.total }))}
        format={(v) => formatCompact(v, cur)}
        caption="Money spent on each day of the trip"
      />
    </Card>
  );
}

/** Reference "Transactions" card: number of expenses per day. */
export function ExpenseCount() {
  const { bundle, analysis } = useTripCtx();
  const byCount = [...analysis.byDay].sort((a, b) => b.count - a.count)[0];
  const today = analysis.byDay.at(-1)?.count ?? 0;
  return (
    <Card
      id="count"
      title="Expenses"
      action={<More href={`/t/${bundle.trip.id}/expenses`} label="See all expenses" />}
      className="flex flex-col"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <p className="text-stat tabular-nums">{analysis.expenseCount}</p>
        <div className="relative pt-9">
          {byCount && byCount.count > 0 && (
            <span className="absolute left-1/2 top-0 -translate-x-1/2 whitespace-nowrap rounded-full glass-card px-3 py-1 text-caption">
              Busiest: <b>{byCount.name}</b>
            </span>
          )}
          <DotMatrix
            items={analysis.byDay.map((d) => ({ label: d.name, value: d.count }))}
            color="--green"
            caption="Expenses per day"
          />
        </div>
        <p className="text-right text-label text-muted">
          last day
          <span className="block text-title font-medium text-ink tabular-nums">+{today}</span>
        </p>
      </div>
    </Card>
  );
}

/** Reference "Customers" card: what each person has paid so far. */
export function PeopleSpend() {
  const { bundle, analysis } = useTripCtx();
  const cur = bundle.trip.currency;
  const top = analysis.topSpender;
  return (
    <Card
      id="people"
      title="Paid by people"
      action={<More href={`/t/${bundle.trip.id}/balances`} label="See balances" />}
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <p className="text-stat tabular-nums">{bundle.members.length}</p>
        <div className="relative pt-9">
          {top && top.paid > 0 && (
            <span className="absolute left-1/2 top-0 -translate-x-1/2 whitespace-nowrap rounded-full glass-card px-3 py-1 text-caption">
              Paid most: <b>{nameOf(bundle, top.uid)}</b>
            </span>
          )}
          <DotMatrix
            items={analysis.people.map((p) => ({
              label: nameOf(bundle, p.uid),
              value: Math.round(p.paid / 100),
            }))}
            color="--accent"
            caption="Amount paid by each person"
          />
        </div>
        <p className="text-right text-label text-muted">
          top payer
          <span className="block text-title font-medium text-ink tabular-nums">
            {top ? formatMoney(top.paid, cur) : "–"}
          </span>
        </p>
      </div>
    </Card>
  );
}
