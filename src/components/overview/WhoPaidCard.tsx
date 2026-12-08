"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useTripCtx } from "@/components/trip/TripContext";
import { AiNote } from "@/components/ui/Kpi";
import { btn } from "@/components/ui/buttons";
import { formatCompact, formatMoney } from "@/lib/engine/money";
import { nameOf } from "@/lib/data/actions";
import { cardCls, Title } from "@/components/overview/cardParts";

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
