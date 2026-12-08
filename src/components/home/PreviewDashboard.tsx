"use client";

import { useMemo } from "react";
import { Lightbulb, Receipt, TrendingUp, Users, Wallet } from "lucide-react";
import { seedDemo } from "@/lib/data/demoSeed";
import { analyse } from "@/lib/engine/analysis";
import { formatCompact } from "@/lib/engine/money";
import { budgetUse, spendByDayPart } from "@/lib/dashboard";

/** A fixed date so the preview is the same on the server and in the browser. */
const PREVIEW_NOW = Date.parse("2026-12-07T12:00:00Z");

/**
 * The home page's live preview: the demo trip's real dashboard numbers (computed by the same engine as the app),
 * drawn as the app's own glass tiles. Decorative for screen readers except for one summary sentence.
 */
export function PreviewDashboard() {
  const p = useMemo(() => {
    let n = 0;
    const b = seedDemo({
      now: PREVIEW_NOW,
      ownerUid: "me",
      ownerName: "Aman",
      newId: () => `p${n++}`,
      joinCode: "DEMO42",
      extras: true,
    });
    const a = analyse(b);
    return { a, use: budgetUse(a), parts: spendByDayPart(b), people: b.members.length };
  }, []);
  const total = formatCompact(p.a.total, "INR");
  const bars = p.a.byDay.map((d) => d.total);
  const max = Math.max(1, ...bars);
  return (
    <figure className="relative">
      <figcaption className="sr-only">
        Preview of a trip dashboard: {total} spent by {p.people} friends, settled in {p.a.settlement.length}{" "}
        payments instead of {p.a.naiveTransfers}.
      </figcaption>
      <div aria-hidden="true" className="stagger grid grid-cols-2 gap-3 sm:gap-4">
        <div className="glass-card rounded-card p-4 sm:p-5">
          <p className="flex items-center gap-2 text-label text-muted">
            <Wallet size={16} /> Total spent
          </p>
          <p className="mt-5 flex flex-wrap items-center gap-2">
            <span className="text-[clamp(1.6rem,3vw,2.4rem)] font-medium leading-none tracking-[-0.04em]">
              {total}
            </span>
            {p.use && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#a3e635] px-2 py-0.5 text-caption font-semibold text-[#1a2e05]">
                <TrendingUp size={12} /> {p.use.percent}%
              </span>
            )}
          </p>
        </div>
        <div className="glass-card rounded-card p-4 sm:p-5">
          <p className="flex items-center gap-2 text-label text-muted">
            <Receipt size={16} /> Payments to settle
          </p>
          <p className="mt-5 text-[clamp(1.6rem,3vw,2.4rem)] font-medium leading-none tracking-[-0.04em]">
            {p.a.naiveTransfers} → {p.a.settlement.length}
          </p>
        </div>
        <div className="glass-card col-span-2 rounded-card p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <p className="text-label text-ink">Daily spend</p>
            <p className="flex items-center gap-1.5 text-caption text-muted">
              <Users size={14} /> {p.people} friends
            </p>
          </div>
          <div className="mt-4 flex h-28 items-end gap-2">
            {bars.map((v, i) => (
              <span
                key={i}
                className={`grow-up flex-1 rounded-t-lg ${v === max ? "bg-accent" : "hatch"}`}
                style={{ height: `${Math.max(6, (v / max) * 100)}%`, animationDelay: `${300 + i * 70}ms` }}
              />
            ))}
          </div>
          <div className="mt-2 flex gap-2 text-center text-caption text-muted">
            {bars.map((_, i) => (
              <span key={i} className="flex-1">
                D{i + 1}
              </span>
            ))}
          </div>
        </div>
        <div className="insight-gradient col-span-2 rounded-card p-5 sm:col-span-1">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-2.5 py-1 text-caption">
            <Lightbulb size={13} /> Insights
          </span>
          <p className="mt-6 text-[1.15rem] leading-snug">
            <span className="mr-1 rounded-full border-2 border-white px-2">{p.parts.evening}%</span>
            of the money was spent in the evening.
          </p>
          <div className="mt-4 flex gap-1">
            {Array.from({ length: 8 }, (_, i) => (
              <span key={i} className={`h-4 flex-1 rounded ${i < 5 ? "bg-white" : "bg-white/25"}`} />
            ))}
          </div>
        </div>
        <div className="glass-card col-span-2 hidden rounded-card p-5 sm:col-span-1 sm:block">
          <p className="text-label text-ink">Who paid</p>
          <ul className="mt-3 space-y-2 text-caption">
            {[...p.a.people]
              .sort((x, y) => y.paid - x.paid)
              .slice(0, 4)
              .map((x, i) => (
                <li key={x.uid} className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: ["#fb923c", "#ea580c", "#fdba74", "#c2410c"][i] }}
                  />
                  <span className="h-px flex-1 border-t border-dashed border-ink/20" />
                  <span className="tabular-nums text-ink">{formatCompact(x.paid, "INR")}</span>
                </li>
              ))}
          </ul>
        </div>
      </div>
    </figure>
  );
}
