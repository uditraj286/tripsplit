"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useTripCtx } from "@/components/trip/TripContext";
import { btn } from "@/components/ui/buttons";
import { settledPercent } from "@/lib/dashboard";
import { cardCls, Title } from "@/components/overview/cardParts";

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
