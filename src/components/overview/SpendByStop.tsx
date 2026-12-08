"use client";

import Link from "next/link";
import { MoreHorizontal } from "lucide-react";
import { useTripCtx } from "@/components/trip/TripContext";
import { Card } from "@/components/ui/Card";
import { HatchedBars } from "@/components/charts/HatchedBars";
import { formatCompact, formatMoney } from "@/lib/engine/money";
import { sharesOf } from "@/lib/engine/split";
import { CATEGORY_LABEL } from "@/lib/labels";
import { btn } from "@/components/ui/buttons";
import { Empty } from "@/components/ui/States";

/** Reference "Payments" card: spend at each stop in route order, in route order. */
export function SpendByStop() {
  const { bundle, analysis } = useTripCtx();
  const cur = bundle.trip.currency;
  const data = analysis.byStop.map((s) => {
    const exps = bundle.expenses.filter(
      (e) =>
        (e.stopId ?? null) === s.stopId ||
        (s.stopId === null && !bundle.stops.some((x) => x.id === e.stopId)),
    );
    const people = new Set(exps.flatMap((e) => [...sharesOf(e).keys()])).size;
    const top = Object.entries(
      exps.reduce<Record<string, number>>(
        (acc, e) => ({ ...acc, [e.category]: (acc[e.category] ?? 0) + e.baseAmount }),
        {},
      ),
    ).sort((x, y) => y[1] - x[1])[0];
    const topLabel =
      top && s.total > 0
        ? ` · ${CATEGORY_LABEL[top[0] as keyof typeof CATEGORY_LABEL]} ${Math.round((top[1] / s.total) * 100)}%`
        : "";
    return {
      key: s.stopId ?? "none",
      label: s.name,
      value: s.total,
      valueLabel: formatCompact(s.total, cur),
      detail: `${s.count} ${s.count === 1 ? "expense" : "expenses"} · ${people} ${people === 1 ? "person" : "people"}${topLabel}`,
    };
  });
  return (
    <Card
      id="spend-by-stop"
      title="Spend by stop"
      className="flex flex-col overflow-hidden md:col-span-2 lg:col-span-3"
      action={
        <Link
          href={`/t/${bundle.trip.id}/insights`}
          className={btn.corner}
          aria-label="Open the full analysis"
        >
          <MoreHorizontal size={18} aria-hidden="true" />
        </Link>
      }
    >
      {analysis.total === 0 ? (
        <Empty title="No spending yet">
          Add an expense and pick where it happened. Each stop gets its own column here.
        </Empty>
      ) : (
        <HatchedBars data={data} axisLabel={(v) => formatCompact(v, cur)} />
      )}
      <p className="sr-only">Total {formatMoney(analysis.total, cur)}</p>
    </Card>
  );
}
