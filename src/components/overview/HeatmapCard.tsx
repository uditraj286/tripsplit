"use client";

import { useMemo } from "react";
import { useTripCtx } from "@/components/trip/TripContext";
import { formatMoney } from "@/lib/engine/money";
import { CATEGORY_LABEL } from "@/lib/labels";
import { DAY_PARTS, spendByDayPart, spendHeatmap } from "@/lib/dashboard";
import { useNow } from "@/lib/useNow";
import { dayKey } from "@/lib/engine/time";
import { DayLabel } from "@/components/overview/chartParts";
import { cardCls, Title } from "@/components/overview/cardParts";

const LEVEL = ["hatch [--hatch:var(--muted)] opacity-40", "bg-accent/35", "bg-accent/65", "bg-accent"];
/** A day after today: nothing could have been spent yet, so it is outlined instead of hatched as "nothing". */
const UPCOMING = "border border-dashed border-ink/25";

/** The reference's activity heatmap: spending per category per day, plus a time-of-day split bar. */
export function HeatmapCard() {
  const { bundle, analysis } = useTripCtx();
  const cur = bundle.trip.currency;
  const h = useMemo(() => spendHeatmap(bundle, analysis), [bundle, analysis]);
  const parts = useMemo(() => spendByDayPart(bundle), [bundle]);
  const today = dayKey(useNow(), bundle.trip.timeZone);
  const third = Math.round(h.max / 3);
  const hasUpcoming = h.dates.some((d) => d > today);
  const PART_BG = { morning: "bg-[#a3e635]", afternoon: "bg-accent", evening: "bg-ink/25" } as const;
  return (
    <section aria-labelledby="heat-t" className={`${cardCls} flex flex-col lg:row-span-2`}>
      <Title id="heat-t">Spending heatmap</Title>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted" aria-label="Legend">
        <li className="flex items-center gap-1.5">
          <span className={`h-3 w-4 rounded ${LEVEL[0]}`} /> Nothing
        </li>
        <li className="flex items-center gap-1.5">
          <span className={`h-3 w-4 rounded ${LEVEL[1]}`} /> Under {formatMoney(third, cur, { whole: true })}
        </li>
        <li className="flex items-center gap-1.5">
          <span className={`h-3 w-4 rounded ${LEVEL[3]}`} /> Over{" "}
          {formatMoney(third * 2, cur, { whole: true })}
        </li>
        {hasUpcoming && (
          <li className="flex items-center gap-1.5">
            <span className={`h-3 w-4 rounded ${UPCOMING}`} /> Still to come
          </li>
        )}
      </ul>
      {h.rows.length === 0 ? (
        <p className="mt-6 text-label text-muted">Add expenses to see when and where the money goes.</p>
      ) : (
        <div className="mt-5">
          <table className="w-full table-fixed border-separate border-spacing-1 text-caption">
            <caption className="sr-only">Spending per category on each day of the trip</caption>
            <colgroup>
              <col className="w-[4.5rem]" />
            </colgroup>
            <thead>
              <tr>
                <th scope="col" className="sr-only">
                  Category
                </th>
                {h.days.map((d, i) => (
                  <th key={d} scope="col" className="pt-1 font-normal text-muted">
                    <DayLabel label={h.labels[i] ?? ""} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {h.rows.map((cat, r) => (
                <tr key={cat}>
                  <th scope="row" className="truncate pr-1 text-left font-normal text-muted">
                    {CATEGORY_LABEL[cat]}
                  </th>
                  {h.cells
                    .filter((c) => c.category === cat)
                    .map((c, k) => {
                      const upcoming = c.total === 0 && (h.dates[k] ?? "") > today;
                      const said = upcoming ? "still to come" : formatMoney(c.total, cur);
                      return (
                        <td key={c.day} className="p-0">
                          <span
                            title={`${CATEGORY_LABEL[cat]}, ${h.labels[k]}: ${said}`}
                            className={`pop-in block h-9 rounded-lg ${upcoming ? UPCOMING : LEVEL[c.level]}`}
                            style={{ animationDelay: `${(r * h.days.length + k) * 22}ms` }}
                          >
                            <span className="sr-only">{c.total || upcoming ? said : "nothing"}</span>
                          </span>
                        </td>
                      );
                    })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-auto pt-6">
        <div className="flex h-2 gap-1 overflow-hidden rounded-full" aria-hidden="true">
          {DAY_PARTS.map((p) => (
            <span
              key={p.key}
              className={`${PART_BG[p.key]} rounded-full`}
              style={{ flexGrow: parts[p.key] || 0.001 }}
            />
          ))}
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-2">
          {DAY_PARTS.map((p) => (
            <div key={p.key}>
              <dt className="sr-only">{p.label}</dt>
              <dd className="text-[1.35rem] font-medium tabular-nums text-ink">{parts[p.key]}%</dd>
              <dd className="text-caption text-muted">{p.label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
