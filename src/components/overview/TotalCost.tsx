"use client";

import Link from "next/link";
import { MoreHorizontal, TrendingUp } from "lucide-react";
import { useTripCtx } from "@/components/trip/TripContext";
import { Card } from "@/components/ui/Card";
import { StripedBar } from "@/components/charts/StripedBar";
import { CATEGORY_META } from "@/components/expense/categories";
import { formatMoney } from "@/lib/engine/money";
import { btn } from "@/components/ui/buttons";
import { CountUp } from "@/components/ui/CountUp";

/** Reference "Gross Volume" card: the trip total, then one striped bar per category. */
export function TotalCost() {
  const { bundle, analysis } = useTripCtx();
  const cur = bundle.trip.currency;
  const rows = analysis.byCategory.filter((c) => c.total > 0 || (c.budget ?? 0) > 0).slice(0, 4);
  const max = Math.max(1, ...rows.map((r) => Math.max(r.total, r.budget ?? 0)));
  const budget = analysis.byCategory.reduce((s, c) => s + (c.budget ?? 0), 0);
  const perHead = bundle.members.length ? Math.round(analysis.total / bundle.members.length) : 0;
  return (
    <Card
      id="total-cost"
      title="Total trip cost"
      action={
        <Link
          href={`/t/${bundle.trip.id}/insights`}
          className={btn.icon}
          aria-label="See the category breakdown"
        >
          <MoreHorizontal size={18} aria-hidden="true" />
        </Link>
      }
    >
      <div className="flex flex-wrap items-center gap-3 border-b border-line pb-5">
        <p className="text-[clamp(2.5rem,5vw,4rem)] font-semibold leading-none tracking-[-0.04em] tabular-nums">
          <CountUp value={analysis.total} format={(v) => formatMoney(v, cur)} />
        </p>
        {budget > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full glass-card px-3 py-1.5 text-label font-medium">
            <TrendingUp size={14} className="text-good" aria-hidden="true" />
            {Math.round((analysis.total / budget) * 100)}% of budget
          </span>
        )}
      </div>
      <p className="mt-3 text-label text-muted">
        About {formatMoney(perHead, cur)} per person · {analysis.expenseCount}{" "}
        {analysis.expenseCount === 1 ? "expense" : "expenses"}
      </p>
      <ul className="mt-5 space-y-5">
        {rows.map((r) => {
          const M = CATEGORY_META[r.category];
          const over = r.budget !== null && r.total > r.budget;
          return (
            <li key={r.category}>
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <span className="text-[1.05rem] text-muted">{M.label}</span>
                <span className="text-[1.05rem] font-medium tabular-nums">
                  {formatMoney(r.total, cur)}
                  {r.budget ? (
                    <span className="text-caption font-normal text-muted">
                      {" "}
                      / {formatMoney(r.budget, cur)}
                    </span>
                  ) : null}
                </span>
              </div>
              <StripedBar
                fraction={r.total / max}
                color={M.color}
                over={over}
                label={`${M.label}: ${formatMoney(r.total, cur)}${over ? ", over budget" : ""}`}
              />
              {over && <p className="mt-1 text-caption text-bad">Over budget</p>}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
