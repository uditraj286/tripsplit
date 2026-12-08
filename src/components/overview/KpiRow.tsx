"use client";

import { Receipt, Wallet, WalletCards } from "lucide-react";
import { useTripCtx } from "@/components/trip/TripContext";
import { DeltaChip, KpiCard } from "@/components/ui/Kpi";
import { CountUp } from "@/components/ui/CountUp";
import { formatCompact, formatMoney } from "@/lib/engine/money";
import { budgetUse, lastDayVsAverage } from "@/lib/dashboard";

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
