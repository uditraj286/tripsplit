"use client";

import { useTripCtx } from "@/components/trip/TripContext";
import { AiNote } from "@/components/ui/Kpi";
import { budgetUse, settledPercent } from "@/lib/dashboard";
import { useRecommendations } from "@/components/ai/useRecommendations";
import { cardCls, Title } from "@/components/overview/cardParts";

/** A column of 12 bars, filled from the bottom (the reference's comparison meters). */
function Meter({ percent, tone, label }: { percent: number; tone: "good" | "bad"; label: string }) {
  const n = 12;
  const on = Math.round((Math.max(0, Math.min(100, percent)) / 100) * n);
  const fill = tone === "good" ? "bg-[#a3e635]" : "bg-[#ef4444]";
  return (
    <div role="img" aria-label={label} className="flex flex-col-reverse gap-1">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className={`h-1.5 rounded-full ${i < on ? fill : "bg-ink/[0.07]"}`} />
      ))}
    </div>
  );
}

/** The reference's "AI-derived comparison": budget left vs. money still owed, with a code-written note. */
export function ComparisonCard() {
  const { bundle, analysis } = useTripCtx();
  const use = budgetUse(analysis);
  const settled = settledPercent(bundle, analysis);
  const left = use ? Math.max(0, 100 - use.percent) : 100;
  const recs = useRecommendations(6);
  const warn = recs.find((r) => r.tone === "bad") ?? recs[0];
  return (
    <section aria-labelledby="cmp-t" className={cardCls}>
      <Title id="cmp-t">Trip health</Title>
      <div className="mt-5 grid grid-cols-2 gap-5">
        <div>
          <p className="text-[2rem] font-medium leading-none tabular-nums">{use ? `${left}%` : "–"}</p>
          <p className="mb-4 mt-1 text-label text-muted">Budget left</p>
          <Meter percent={left} tone="good" label={use ? `${left}% of the budget left` : "No budget set"} />
        </div>
        <div>
          <p className="text-[2rem] font-medium leading-none tabular-nums">{100 - settled}%</p>
          <p className="mb-4 mt-1 text-label text-muted">Still to settle</p>
          <Meter
            percent={100 - settled}
            tone="bad"
            label={`${100 - settled}% of what's owed is still unpaid`}
          />
        </div>
      </div>
      {warn && <AiNote kind={warn.tone === "bad" ? "warning" : "note"}>{warn.text}</AiNote>}
    </section>
  );
}
