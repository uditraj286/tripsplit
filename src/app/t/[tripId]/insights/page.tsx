"use client";

import { Printer } from "lucide-react";
import { useTripCtx } from "@/components/trip/TripContext";
import { PageHeader } from "@/components/layout/PageHeader";
import type { Currency } from "@/lib/domain/types";
import { TipStrip } from "@/components/ai/TipStrip";
import { Card } from "@/components/ui/Card";
import { StepLine } from "@/components/charts/StepLine";
import { StripedBar } from "@/components/charts/StripedBar";
import { CATEGORY_META } from "@/components/expense/categories";
import { ClosedBanner } from "@/components/settle/ClosedBanner";
import { CATEGORIES } from "@/lib/domain/types";
import { formatMoney } from "@/lib/engine/money";
import { nameOf } from "@/lib/data/actions";
import { btn } from "@/components/ui/buttons";
import { netTone } from "@/lib/labels";

/** End-of-trip analysis: totals, per person, categories, days, stops, paid vs consumed. Prints as a report. */
export default function InsightsPage() {
  const { bundle, analysis: a } = useTripCtx();
  const cur = bundle.trip.currency;
  const maxPerson = Math.max(1, ...a.people.map((p) => Math.max(p.paid, p.consumed)));
  const catTotal = Math.max(1, a.total);
  const maxStop = Math.max(1, ...a.byStop.map((s) => s.total));
  const used = CATEGORIES.filter((c) => a.byCategory.some((x) => x.category === c && x.total > 0));

  return (
    <>
      <PageHeader title="Insights" hint="Where the money went: by category, day, stop and person.">
        <button type="button" onClick={() => window.print()} className={`${btn.soft} no-print rounded-2xl`}>
          <Printer size={16} aria-hidden="true" /> Print / PDF
        </button>
      </PageHeader>
      <ClosedBanner />
      <TipStrip page="insights" title="Ways to save" className="mb-5" />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card id="sum" title="Trip total">
          <p className="text-[clamp(2.5rem,5vw,4rem)] font-semibold leading-none tracking-[-0.04em] tabular-nums">
            {formatMoney(a.total, cur)}
          </p>
          <dl className="mt-5 grid grid-cols-2 gap-4 text-label">
            <div>
              <dt className="text-muted">Bills</dt>
              <dd className="text-title tabular-nums">{a.expenseCount}</dd>
            </div>
            <div>
              <dt className="text-muted">People</dt>
              <dd className="text-title tabular-nums">{bundle.members.length}</dd>
            </div>
            <div>
              <dt className="text-muted">Average per person</dt>
              <dd className="text-title tabular-nums">
                {formatMoney(a.total / Math.max(1, bundle.members.length), cur, { whole: true })}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Payments to settle up</dt>
              <dd className="text-title tabular-nums">{a.settlement.length}</dd>
            </div>
          </dl>
        </Card>

        <Card id="cats" title="By category" className="lg:col-span-2">
          <div
            className="mb-5 flex h-5 w-full overflow-hidden rounded-full"
            role="img"
            aria-label={`Share of spend: ${a.byCategory
              .filter((c) => c.total > 0)
              .map((c) => `${CATEGORY_META[c.category].label} ${Math.round((c.total / catTotal) * 100)}%`)
              .join(", ")}`}
          >
            {a.byCategory
              .filter((c) => c.total > 0)
              .map((c) => (
                <div
                  key={c.category}
                  className="stripes h-full"
                  style={{
                    width: `${(c.total / catTotal) * 100}%`,
                    ["--hatch" as string]: `var(${CATEGORY_META[c.category].color})`,
                  }}
                />
              ))}
          </div>
          <ul className="grid gap-4 sm:grid-cols-2">
            {a.byCategory.map((c) => {
              const M = CATEGORY_META[c.category];
              return (
                <li key={c.category}>
                  <div className="mb-1.5 flex items-baseline justify-between text-label">
                    <span className="flex items-center gap-2">
                      <M.icon size={15} aria-hidden="true" style={{ color: `rgb(var(${M.color}))` }} />{" "}
                      {M.label}
                    </span>
                    <span className="tabular-nums">
                      <b>{formatMoney(c.total, cur)}</b>{" "}
                      <span className="text-muted">· {Math.round((c.total / catTotal) * 100)}% of all</span>
                    </span>
                  </div>
                  <StripedBar
                    fraction={c.total / catTotal}
                    color={M.color}
                    label={`${M.label} ${formatMoney(c.total, cur)}`}
                    over={c.budget !== null && c.total > c.budget}
                  />
                  {c.budget !== null && (
                    <p className={`mt-1 text-caption ${c.total > c.budget ? "text-bad" : "text-muted"}`}>
                      {c.total > c.budget
                        ? `${formatMoney(c.total - c.budget, cur, { whole: true })} over the ${formatMoney(c.budget, cur, { whole: true })} budget`
                        : `${formatMoney(c.budget - c.total, cur, { whole: true })} left of the ${formatMoney(c.budget, cur, { whole: true })} budget`}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>

        <Card id="paid-vs" title="Paid vs. used" className="lg:col-span-2">
          <p className="-mt-2 mb-4 text-label text-muted">
            What each person paid for the group, against their part of the bills.
          </p>
          <div className="mb-3 flex gap-4 text-caption text-muted">
            <span className="flex items-center gap-1.5">
              <span className="hatch inline-block h-3 w-5 rounded" aria-hidden="true" /> Paid for the group
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-5 rounded bg-pink" aria-hidden="true" /> Their part
            </span>
          </div>
          <table className="w-full text-label">
            <caption className="sr-only">Paid and share for each person</caption>
            <thead className="sr-only">
              <tr>
                <th>Person</th>
                <th>Paid and share</th>
                <th>Balance</th>
              </tr>
            </thead>
            <tbody>
              {a.people.map((p) => (
                <tr key={p.uid} className="border-b border-line last:border-0">
                  <th scope="row" className="w-28 py-3 text-left font-medium">
                    {nameOf(bundle, p.uid)}
                  </th>
                  <td className="py-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <div
                          className="hatch h-3 rounded"
                          style={{ width: `${(p.paid / maxPerson) * 100}%`, minWidth: 2 }}
                        />
                        <span className="shrink-0 tabular-nums text-muted">
                          {formatMoney(p.paid, cur, { whole: true })}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div
                          className="h-3 rounded bg-pink"
                          style={{ width: `${(p.consumed / maxPerson) * 100}%`, minWidth: 2 }}
                        />
                        <span className="shrink-0 tabular-nums text-muted">
                          {formatMoney(p.consumed, cur, { whole: true })}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className={`w-28 py-3 text-right font-semibold tabular-nums ${netTone(p.net)}`}>
                    {netShort(p.net, cur)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card id="days" title="Day by day">
          <StepLine
            points={a.byDay.map((d) => ({ label: d.label, value: d.total }))}
            format={(v) => formatMoney(v, cur, { whole: true })}
            caption="Spending on each day of the trip"
          />
        </Card>

        <Card id="stops" title="By stop">
          <ul className="space-y-3">
            {a.byStop.map((s) => (
              <li key={s.stopId ?? "none"}>
                <div className="mb-1 flex justify-between text-label">
                  <span>{s.name}</span>
                  <span className="tabular-nums">{formatMoney(s.total, cur, { whole: true })}</span>
                </div>
                <div className="h-2.5 rounded-full bg-subtle">
                  <div
                    className="hatch h-2.5 rounded-full"
                    style={{ width: `${(s.total / maxStop) * 100}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card id="matrix" title="What each person used" className="lg:col-span-2">
          <div
            className="overflow-x-auto rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
            tabIndex={0}
            role="region"
            aria-label="What each person used, scrolls sideways"
          >
            <table className="w-full min-w-[520px] text-label">
              <caption className="sr-only">Each person’s share by category</caption>
              <thead>
                <tr className="text-caption text-muted">
                  <th scope="col" className="py-2 text-left font-normal">
                    Person
                  </th>
                  {used.map((c) => (
                    <th key={c} scope="col" className="py-2 text-right font-normal">
                      {CATEGORY_META[c].label}
                    </th>
                  ))}
                  <th scope="col" className="py-2 text-right font-normal">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {a.people.map((p) => {
                  const row = a.byPersonCategory.get(p.uid);
                  return (
                    <tr key={p.uid} className="border-t border-line">
                      <th scope="row" className="py-2.5 text-left font-medium">
                        {nameOf(bundle, p.uid)}
                      </th>
                      {used.map((c) => (
                        <td key={c} className="py-2.5 text-right tabular-nums">
                          {formatMoney(row?.get(c) ?? 0, cur, { whole: true })}
                        </td>
                      ))}
                      <td className="py-2.5 text-right font-semibold tabular-nums">
                        {formatMoney(p.consumed, cur, { whole: true })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
      <InShort />
    </>
  );
}

/** "Gets ₹5,630" / "Pays ₹3,920" / "Square", in whole rupees. */
function netShort(net: number, cur: Currency): string {
  if (Math.round(net / 100) === 0) return "Square";
  const amount = formatMoney(Math.abs(net), cur, { whole: true });
  return net > 0 ? `Gets ${amount}` : `Pays ${amount}`;
}

/** The three facts most people want, in plain sentences, before any chart. */
function InShort() {
  const { bundle, analysis: a } = useTripCtx();
  const cur = bundle.trip.currency;
  const money = (m: number) => formatMoney(m, cur, { whole: true });
  if (!a.total) return null;
  const top = [...a.byCategory].sort((x, y) => y.total - x.total)[0];
  const day = a.peakDay;
  const stop = [...a.byStop].filter((s) => s.stopId).sort((x, y) => y.total - x.total)[0];
  const facts = [
    top &&
      `Most money went on ${CATEGORY_META[top.category].label.toLowerCase()}: ${money(top.total)} (${Math.round((top.total / a.total) * 100)}% of all).`,
    day && `${day.name} cost the most: ${money(day.total)}.`,
    stop && `${stop.name} was the costliest stop: ${money(stop.total)}.`,
  ].filter(Boolean) as string[];
  return (
    <Card id="in-short" title="In short" className="mt-5">
      <ul className="-mt-1 grid gap-2 text-[1rem] text-ink">
        {facts.map((f) => (
          <li key={f} className="flex gap-2">
            <span aria-hidden="true" className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
            {f}
          </li>
        ))}
      </ul>
    </Card>
  );
}
