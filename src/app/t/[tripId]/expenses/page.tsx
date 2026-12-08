"use client";

import { AlertTriangle, Download, Lock, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTripCtx } from "@/components/trip/TripContext";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Empty } from "@/components/ui/States";
import { CATEGORY_META } from "@/components/expense/categories";
import { CATEGORIES, type Category } from "@/lib/domain/types";
import { eligibilityIssues } from "@/lib/engine/eligibility";
import { formatMoney } from "@/lib/engine/money";
import { sharesOf } from "@/lib/engine/split";
import { plural } from "@/lib/labels";
import { dayKey, tripDayTitle } from "@/lib/engine/time";
import { nameOf } from "@/lib/data/actions";
import { expensesCsv } from "@/lib/share";
import { btn, input } from "@/components/ui/buttons";
import { Avatar } from "@/components/ui/Avatar";
import { ExpenseQuickAdd } from "@/components/expense/ExpenseQuickAdd";
import { TipStrip } from "@/components/ai/TipStrip";

const SPLIT_LABEL = {
  equal: "equally",
  exact: "by exact amounts",
  shares: "by shares",
  percent: "by percent",
} as const;

/** "5:00 pm": the day is already in the group heading. */
const timeOf = (ms: number, timeZone: string) =>
  new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone }).format(ms);

export default function ExpensesPage() {
  const { bundle, editExpense, addExpense, me, analysis } = useTripCtx();
  const cur = bundle.trip.currency;
  const params = useSearchParams();
  const [q, setQ] = useState(() => params.get("q") ?? "");
  const [cat, setCat] = useState<Category | "all">("all");
  const [who, setWho] = useState<string>("all");

  const groups = useMemo(() => {
    const list = [...bundle.expenses]
      .filter(
        (e) =>
          (cat === "all" || e.category === cat) &&
          (who === "all" || e.paidBy === who || e.split.participants.includes(who)) &&
          e.title.toLowerCase().includes(q.toLowerCase()),
      )
      .sort((a, b) => b.occurredAt - a.occurredAt);
    const map = new Map<string, typeof list>();
    for (const e of list) {
      const k = dayKey(e.occurredAt, bundle.trip.timeZone);
      map.set(k, [...(map.get(k) ?? []), e]);
    }
    return [...map.entries()];
  }, [bundle, q, cat, who]);

  const download = () => {
    const blob = new Blob([expensesCsv(bundle)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${bundle.trip.name.replace(/[^\w-]+/g, "-")}-expenses.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <PageHeader title="Expenses" hint="Every bill: who paid, how much, and who shares it.">
        <button type="button" onClick={download} className={`${btn.soft} rounded-2xl`}>
          <Download size={16} aria-hidden="true" /> CSV
        </button>
      </PageHeader>
      {bundle.trip.status === "open" && <ExpenseQuickAdd />}
      <TipStrip page="expenses" className="mb-5" />
      <Card id="filters" className="mb-5">
        <div className="grid gap-3 md:grid-cols-[1fr_auto]">
          <div className="relative">
            <Search
              size={16}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <label htmlFor="exp-search" className="sr-only">
              Search expenses
            </label>
            <input
              id="exp-search"
              className={`${input} pl-10`}
              placeholder="Search expenses"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <label className="sr-only" htmlFor="exp-who">
            Person
          </label>
          <select id="exp-who" className={input} value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="all">Everyone</option>
            {bundle.members.map((m) => (
              <option key={m.uid} value={m.uid}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
        <div
          role="radiogroup"
          aria-label="Category"
          className="no-scrollbar -mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-0.5"
        >
          {(["all", ...CATEGORIES] as const).map((c) => {
            const on = cat === c;
            const meta = c === "all" ? null : CATEGORY_META[c];
            return (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setCat(c)}
                className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[10px] border px-3 text-label font-medium transition ${
                  on
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-line bg-surface text-ink hover:border-ink/25"
                }`}
              >
                {meta && <meta.icon size={15} aria-hidden="true" />}
                {meta ? meta.label : "All"}
              </button>
            );
          })}
        </div>
      </Card>

      {groups.length === 0 ? (
        <Empty
          title={bundle.expenses.length ? "No expenses match" : "No expenses yet"}
          action={
            bundle.trip.status === "open" ? (
              <button type="button" className={btn.primary} onClick={() => addExpense()}>
                Add the first expense
              </button>
            ) : undefined
          }
        >
          {bundle.expenses.length
            ? "Try a different search or filter."
            : "Add what someone paid, and who it was for. Balances update for everyone."}
        </Empty>
      ) : (
        <div className="space-y-6">
          <p className="px-2 text-label text-muted">
            <b className="text-ink">{plural(analysis.expenseCount, "bill")}</b> ·{" "}
            {formatMoney(analysis.total, cur, { whole: true })} in total · your part{" "}
            <b className="text-ink">
              {formatMoney(analysis.people.find((p) => p.uid === me.uid)?.consumed ?? 0, cur, {
                whole: true,
              })}
            </b>
            . Tap a bill to change it.
          </p>
          {groups.map(([date, list]) => (
            <section key={date} aria-labelledby={`d-${date}`}>
              <h2
                id={`d-${date}`}
                className="mb-2 flex items-baseline justify-between px-2 text-label text-muted"
              >
                <span>
                  <b className="text-ink">{tripDayTitle(bundle.trip.startDate, bundle.trip.endDate, date)}</b>{" "}
                  ·{" "}
                  {new Intl.DateTimeFormat("en-IN", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    timeZone: "UTC",
                  }).format(Date.parse(`${date}T00:00:00Z`))}
                </span>
                <span className="tabular-nums">
                  {formatMoney(
                    list.reduce((s, e) => s + e.baseAmount, 0),
                    cur,
                  )}
                </span>
              </h2>
              <ul className="space-y-2">
                {list.map((e) => {
                  const M = CATEGORY_META[e.category];
                  const issues = eligibilityIssues(e, bundle.members);
                  const shares = sharesOf(e);
                  const payer = bundle.members.find((m) => m.uid === e.paidBy);
                  return (
                    <li key={e.id}>
                      <button
                        type="button"
                        onClick={() => editExpense(e.id)}
                        className="flex w-full items-center gap-3 rounded-3xl glass-card p-4 text-left transition hover:-translate-y-0.5"
                      >
                        <span
                          className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl"
                          style={{ background: `rgb(var(${M.color}) / 0.12)`, color: `rgb(var(${M.color}))` }}
                          aria-hidden="true"
                        >
                          <M.icon size={20} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5 font-medium">
                            <span className="truncate">
                              <span className="sr-only">{M.label}: </span>
                              {e.title}
                            </span>
                            {e.fixed && (
                              <Lock size={13} className="shrink-0 text-muted" aria-label="Fixed cost" />
                            )}
                          </span>
                          <span className="block truncate text-caption text-muted">
                            {e.paidBy === me.uid ? "You" : nameOf(bundle, e.paidBy)} paid · shared by{" "}
                            {shares.size === 1 ? "1 person" : `${shares.size} people`}{" "}
                            {SPLIT_LABEL[e.split.type]} · {timeOf(e.occurredAt, bundle.trip.timeZone)}
                          </span>
                          {shares.has(me.uid) && (
                            <span className="block text-caption font-medium text-accent">
                              Your part: {formatMoney(shares.get(me.uid) ?? 0, cur, { whole: true })}
                            </span>
                          )}
                          {e.adminIncluded.length > 0 && (
                            <span className="block text-caption text-warn">
                              Admin included {e.adminIncluded.map((u) => nameOf(bundle, u)).join(", ")}
                            </span>
                          )}
                          {issues.length > 0 && (
                            <span className="mt-1 flex items-center gap-1 text-caption text-bad">
                              <AlertTriangle size={12} aria-hidden="true" /> Charges{" "}
                              {issues.map((i) => nameOf(bundle, i.uid)).join(", ")} outside their time on the
                              trip. Tap to fix.
                            </span>
                          )}
                        </span>
                        {payer && (
                          <span className="hidden sm:block">
                            <Avatar name={payer.name} color={payer.color} size={28} label={false} />
                          </span>
                        )}
                        <span className="text-right">
                          <span className="block font-semibold tabular-nums">
                            {formatMoney(e.baseAmount, cur)}
                          </span>
                          {e.currency !== cur && (
                            <span className="block text-caption text-muted tabular-nums">
                              {formatMoney(e.amount, e.currency)}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
