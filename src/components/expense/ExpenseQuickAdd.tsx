"use client";

import { useState } from "react";
import { ReceiptButton } from "@/components/ai/ReceiptButton";
import { useTripCtx } from "@/components/trip/TripContext";
import { btn, input } from "@/components/ui/buttons";
import { localParse } from "@/lib/ai/localParse";

/** Convert a short expense description into a draft using the same review form as manual entry. */
export function ExpenseQuickAdd() {
  const { bundle, me, addExpense } = useTripCtx();
  const [text, setText] = useState("");
  const [error, setError] = useState(false);

  return (
    <section aria-labelledby="quick-expense-title" className="glass-card mb-5 rounded-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="quick-expense-title" className="text-title text-ink">
          Quick add
        </h2>
        <ReceiptButton />
      </div>
      <p className="mt-1 text-label text-muted">
        Type it the way you would say it, or take a photo of the bill. You check everything before it is
        saved.
      </p>
      <form
        className="mt-3 flex flex-wrap items-start gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!text.trim()) return;
          const draft = localParse(text, { members: bundle.members, stops: bundle.stops, meUid: me.uid });
          if (draft.amount === null || draft.amount <= 0 || !Number.isSafeInteger(draft.amount)) {
            setError(true);
            return;
          }
          addExpense({
            title: draft.title ?? undefined,
            amount: draft.amount,
            paidBy: draft.paidBy ?? undefined,
            participants: draft.participants ?? undefined,
            category: draft.category ?? undefined,
            stopId: draft.stopId,
          });
          setText("");
          setError(false);
        }}
      >
        <label className="sr-only" htmlFor="quick-expense">
          Describe the expense
        </label>
        <input
          id="quick-expense"
          maxLength={400}
          value={text}
          placeholder="I paid 800 for dinner, split all"
          aria-invalid={error}
          aria-describedby={error ? "quick-expense-error" : undefined}
          className={`${input} min-w-[min(100%,14rem)] flex-1`}
          onChange={(event) => {
            setText(event.target.value);
            setError(false);
          }}
        />
        <button type="submit" disabled={!text.trim()} className={btn.soft}>
          Check and add
        </button>
      </form>
      {error && (
        <p id="quick-expense-error" role="alert" className="mt-2 text-label text-bad">
          Include a valid amount for the expense.
        </p>
      )}
    </section>
  );
}
