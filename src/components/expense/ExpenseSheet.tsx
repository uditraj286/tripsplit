"use client";

import { Lock, Trash2 } from "lucide-react";
import { useState } from "react";
import { CATEGORIES, CURRENCIES, type Currency, type Expense, type SplitType } from "@/lib/domain/types";
import { deleteExpense, isAdmin, saveExpense } from "@/lib/data/actions";
import { ConflictError } from "@/lib/data/repo";
import { formatMoney } from "@/lib/engine/money";
import { orderStops } from "@/lib/engine/route";
import { fromLocalInput, toLocalInput } from "@/lib/datetime";
import { useTripCtx } from "@/components/trip/TripContext";
import { useExpenseForm } from "@/components/expense/useExpenseForm";
import { CATEGORY_META } from "@/components/expense/categories";
import type { ExpenseDraftSeed } from "@/components/expense/draft";
import { Avatar } from "@/components/ui/Avatar";
import { Segmented } from "@/components/ui/Segmented";
import { ErrorNote } from "@/components/ui/States";
import { btn, input } from "@/components/ui/buttons";
import { messageOf, useToast } from "@/components/ui/Toast";
import { FxRate } from "@/components/expense/FxRate";

const SPLIT_OPTIONS: ReadonlyArray<{ value: SplitType; label: string }> = [
  { value: "equal", label: "Equally" },
  { value: "exact", label: "Exact" },
  { value: "shares", label: "Shares" },
  { value: "percent", label: "%" },
];

const PER_PERSON_HINT: Record<Exclude<SplitType, "equal">, string> = {
  exact: "Amount each person owes",
  shares: "Shares (e.g. 2 nights vs 1)",
  percent: "Percent of the total",
};

export function ExpenseSheet({
  seed,
  existing,
  onDone,
}: {
  seed?: ExpenseDraftSeed;
  existing?: Expense;
  onDone: () => void;
}) {
  const { bundle: b, me } = useTripCtx();
  const toast = useToast();
  const form = useExpenseForm(b, me.uid, seed, existing);
  const { f, set } = form;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const admin = isAdmin(b, me.uid);
  const cur = b.trip.currency;
  const stops = orderStops(b.stops);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = form.draft();
    if (typeof d === "string") return setError(d);
    setBusy(true);
    setError(null);
    try {
      await saveExpense(b, me, d, existing);
      toast(existing ? "Expense updated" : "Expense added");
      onDone();
    } catch (err) {
      if (err instanceof ConflictError)
        setError(`${err.message} Close this and open it again to see their version.`);
      else setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!existing || !window.confirm(`Delete “${existing.title}”? Balances will update for everyone.`))
      return;
    try {
      await deleteExpense(b, me, existing);
      toast("Expense deleted");
      onDone();
    } catch (err) {
      setError(messageOf(err));
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="rounded-3xl glass-card p-4">
        <label htmlFor="exp-amount" className="text-caption text-muted">
          Amount
        </label>
        <div className="mt-1 flex items-center gap-2">
          <input
            id="exp-amount"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={f.amountText}
            onChange={(e) => set({ amountText: e.target.value })}
            className="min-w-0 flex-1 bg-transparent text-stat tabular-nums text-ink placeholder:text-muted/50 focus:outline-none"
            aria-describedby="exp-amount-hint"
            required
          />
          <label className="sr-only" htmlFor="exp-currency">
            Currency
          </label>
          <select
            id="exp-currency"
            value={f.currency}
            onChange={(e) => set({ currency: e.target.value as typeof f.currency })}
            className="min-h-11 rounded-full bg-subtle px-3 text-label font-medium"
          >
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <p id="exp-amount-hint" className="text-caption text-muted">
          {form.baseAmount && f.currency !== cur
            ? `≈ ${formatMoney(form.baseAmount, cur)} in the trip currency`
            : "Type the total on the bill"}
        </p>
        {f.currency !== cur && (
          <FxRate from={f.currency} to={cur} value={f.rateText} onChange={(v) => set({ rateText: v })} />
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="exp-title" className="mb-1 block text-label font-medium">
            What was it for?
          </label>
          <input
            id="exp-title"
            className={input}
            value={f.title}
            maxLength={80}
            placeholder="Dinner, hotel, cab…"
            onChange={(e) => set({ title: e.target.value })}
            required
          />
        </div>
        <div>
          <label htmlFor="exp-when" className="mb-1 block text-label font-medium">
            When
          </label>
          <input
            id="exp-when"
            type="datetime-local"
            className={input}
            value={toLocalInput(f.occurredAt)}
            onChange={(e) => form.setOccurredAt(fromLocalInput(e.target.value) ?? f.occurredAt)}
          />
        </div>
      </div>

      <fieldset>
        <legend className="mb-2 text-label font-medium">Category</legend>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => {
            const M = CATEGORY_META[c];
            return (
              <label
                key={c}
                className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-label transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent ${f.category === c ? "bg-grad" : "glass-chip text-ink hover:bg-subtle"}`}
              >
                <input
                  type="radio"
                  name="category"
                  value={c}
                  checked={f.category === c}
                  onChange={() => set({ category: c })}
                  className="sr-only"
                />
                <M.icon size={15} aria-hidden="true" />
                {M.label}
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-label font-medium">Who paid?</legend>
        <div className="flex flex-wrap gap-2">
          {b.members.map((m) => (
            <label
              key={m.uid}
              className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full py-1 pl-1 pr-4 text-label has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent ${f.paidBy === m.uid ? "bg-grad" : "glass-chip"}`}
            >
              <input
                type="radio"
                name="paidBy"
                value={m.uid}
                checked={f.paidBy === m.uid}
                onChange={() => set({ paidBy: m.uid })}
                className="sr-only"
              />
              <Avatar name={m.name} color={m.color} size={30} label={false} />
              {m.uid === me.uid ? "You" : m.name}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="flex cursor-pointer items-start gap-3 rounded-3xl glass-card p-4">
        <input
          type="checkbox"
          checked={f.fixed}
          onChange={(e) => set({ fixed: e.target.checked })}
          className="mt-1 h-5 w-5 accent-[rgb(var(--accent))]"
        />
        <span>
          <span className="flex items-center gap-1.5 font-medium">
            <Lock size={14} aria-hidden="true" /> Booked in advance (fixed cost)
          </span>
          <span className="block text-caption text-muted">
            Hotel, cab, rental or tickets: charge exactly the people you tick, whatever day they join.
          </span>
        </span>
      </label>

      <fieldset>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <legend className="text-label font-medium">Split between</legend>
          <Segmented
            label="How to split"
            size="sm"
            value={f.splitType}
            options={SPLIT_OPTIONS}
            onChange={(v) => set({ splitType: v })}
          />
        </div>
        <ul className="space-y-2">
          {b.members.map((m) => {
            const on = f.participants.includes(m.uid);
            const away = form.inactive.has(m.uid) && !f.fixed;
            const locked = away && !admin && !on;
            const share = form.preview.get(m.uid);
            return (
              <li
                key={m.uid}
                className={`flex items-center gap-3 rounded-2xl glass-card px-3 py-2 ${locked ? "opacity-60" : ""}`}
              >
                <input
                  id={`p-${m.uid}`}
                  type="checkbox"
                  checked={on}
                  disabled={locked}
                  onChange={() => form.toggle(m.uid)}
                  className="h-5 w-5 accent-[rgb(var(--accent))]"
                />
                <label htmlFor={`p-${m.uid}`} className="flex min-w-0 flex-1 items-center gap-2">
                  <Avatar name={m.name} color={m.color} size={28} label={false} />
                  <span className="min-w-0">
                    <span className="block truncate text-label font-medium">
                      {m.uid === me.uid ? `${m.name} (you)` : m.name}
                    </span>
                    {away && (
                      <span className="block text-caption text-warn">
                        {on ? "Included by admin: not on the trip then" : "Not on the trip at this time"}
                      </span>
                    )}
                  </span>
                </label>
                {on && f.splitType !== "equal" && (
                  <input
                    aria-label={`${PER_PERSON_HINT[f.splitType]} for ${m.name}`}
                    inputMode="decimal"
                    className="h-10 w-24 rounded-xl border border-line bg-subtle px-2 text-right tabular-nums"
                    value={f.perPerson[m.uid] ?? ""}
                    placeholder={f.splitType === "shares" ? "1" : "0"}
                    onChange={(e) => set({ perPerson: { ...f.perPerson, [m.uid]: e.target.value } })}
                  />
                )}
                <span className="w-20 text-right text-label tabular-nums text-muted" aria-live="polite">
                  {on && share !== undefined ? formatMoney(share, cur) : ""}
                </span>
              </li>
            );
          })}
        </ul>
        {!form.check.ok && form.amount ? (
          <p className="mt-2 text-caption text-warn">
            {form.check.reason}
            {f.splitType === "exact" ? gapText(form.check.gap, f.currency) : ""}
          </p>
        ) : null}
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="exp-stop" className="mb-1 block text-label font-medium">
            Where (optional)
          </label>
          <select
            id="exp-stop"
            className={input}
            value={f.stopId ?? ""}
            onChange={(e) => set({ stopId: e.target.value || null })}
          >
            <option value="">No particular stop</option>
            {stops.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="exp-note" className="mb-1 block text-label font-medium">
            Note (optional)
          </label>
          <input
            id="exp-note"
            className={input}
            value={f.note}
            maxLength={300}
            onChange={(e) => set({ note: e.target.value })}
          />
        </div>
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}

      <div className="sticky bottom-0 -mx-5 flex items-center gap-2 glass-sheet rounded-b-card border-x-0 border-b-0 px-5 py-3 sm:-mx-7 sm:px-7">
        {existing && (
          <button type="button" onClick={remove} className={btn.danger}>
            <Trash2 size={16} aria-hidden="true" /> Delete
          </button>
        )}
        <button type="submit" disabled={busy} className={`${btn.primary} ml-auto flex-1 sm:flex-none`}>
          {busy ? "Saving…" : submitLabel(Boolean(existing), form.baseAmount, cur)}
        </button>
      </div>
    </form>
  );
}

function gapText(gap: number | undefined, currency: Currency): string {
  if (!gap) return "";
  return ` (${formatMoney(Math.abs(gap), currency)} ${gap > 0 ? "left" : "too much"})`;
}

function submitLabel(editing: boolean, baseAmount: number | null, cur: Currency): string {
  if (editing) return "Save changes";
  return baseAmount ? "Add expense · " + formatMoney(baseAmount, cur) : "Add expense";
}
