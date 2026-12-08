"use client";

import { Lightbulb } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTripCtx } from "@/components/trip/TripContext";
import { buildInsights } from "@/lib/insights";

/**
 * The reference's gradient "Insights" card. The facts and numbers come from code; when the AI model is available it
 * may re-phrase the supporting sentence (and must keep the same numbers), otherwise the code's wording is used.
 */
export function InsightCard() {
  const { bundle, analysis } = useTripCtx();
  const insights = useMemo(() => buildInsights(bundle, analysis), [bundle, analysis]);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = insights.length;
  useEffect(() => {
    if (paused || count < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % count), 6000);
    return () => clearInterval(t);
  }, [paused, count]);
  const cur = insights[i % Math.max(count, 1)];
  if (!cur) return null;
  return (
    <section
      aria-roledescription="carousel"
      aria-label="Trip insights"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      className="insight-gradient relative isolate flex min-h-[20rem] flex-col overflow-hidden rounded-card p-6 sm:p-7"
    >
      <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-3 py-1.5 text-label backdrop-blur">
        <Lightbulb size={15} aria-hidden="true" /> Insights
      </span>
      <div key={cur.id} className="mt-auto animate-rise pt-8" aria-live="polite">
        <p className="text-[clamp(1.4rem,2.2vw,1.75rem)] font-normal leading-snug tracking-[-0.01em]">
          <span className="mr-1.5 inline-block rounded-full border-2 border-white px-2.5 leading-tight">
            {cur.big}
          </span>
          {cur.headline}
        </p>
        <p className="mt-3 text-label text-white/90">{cur.body}</p>
      </div>
      <div className="mt-6 flex gap-1.5" role="group" aria-label="Choose an insight">
        {insights.map((x, k) => (
          <button
            key={x.id}
            type="button"
            onClick={() => setI(k)}
            aria-label={`Insight ${k + 1} of ${count}`}
            aria-current={k === i ? "true" : undefined}
            className="flex-1 py-1"
          >
            <span className={`block h-6 rounded-md ${k <= i ? "bg-white" : "bg-white/25"}`} />
          </button>
        ))}
      </div>
    </section>
  );
}
