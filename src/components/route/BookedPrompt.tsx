"use client";

import { useState } from "react";
import { ReceiptText, X } from "lucide-react";
import { useTripCtx } from "@/components/trip/TripContext";
import { btn, input } from "@/components/ui/buttons";
import { messageOf, useToast } from "@/components/ui/Toast";
import { bookingSeed, useBookedPrompt, type Booked } from "@/components/route/useBookedPrompt";
import { logPrice } from "@/components/route/usePrices";
import { formatMoney, parseAmount } from "@/lib/engine/money";
import { runInBackground } from "@/lib/async";

/**
 * Back from a booking site: ask what the fare was (it goes into the group's price tracker, ADR-0018), then offer
 * to add the booking as an expense, already filled in with that price.
 */
export function BookedPrompt() {
  const { bundle, addExpense } = useTripCtx();
  const { pending, dismiss } = useBookedPrompt(bundle.trip.id);
  if (!pending || bundle.trip.status !== "open") return null;
  return (
    <Card
      key={`${pending.legKey}|${pending.title}`}
      booked={pending}
      dismiss={dismiss}
      addExpense={addExpense}
    />
  );
}

function Card({
  booked,
  dismiss,
  addExpense,
}: {
  booked: Booked;
  dismiss: () => void;
  addExpense: ReturnType<typeof useTripCtx>["addExpense"];
}) {
  const { bundle } = useTripCtx();
  const toast = useToast();
  const [each, setEach] = useState("");
  const people = booked.people ?? Math.max(1, booked.participants.length);
  const perPerson = parseAmount(each);
  const cur = bundle.trip.currency;

  /** Save the fare for the whole group, if one was entered and we know where it came from. */
  const savePrice = () => {
    if (!perPerson || !booked.source || !booked.mode) return;
    runInBackground(
      logPrice(bundle.trip.id, {
        legKey: booked.legKey,
        source: booked.source,
        mode: booked.mode,
        perPerson,
        by: "seen",
      }).catch((e: unknown) => toast(messageOf(e), "error")),
    );
  };

  const addAsExpense = () => {
    savePrice();
    const amount = perPerson ? perPerson * people : booked.amount;
    addExpense(bookingSeed({ ...booked, amount }, Date.now()));
    dismiss();
  };

  const onlyPrice = () => {
    savePrice();
    if (perPerson)
      toast(`Saved ${formatMoney(perPerson, cur, { whole: true })} on ${booked.source} for the group.`);
    dismiss();
  };

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby="booked-t"
      className="animate-rise fixed inset-x-4 bottom-24 z-40 mx-auto max-w-md rounded-card glass-card p-4 shadow-float sm:bottom-8"
    >
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent/15 text-accent">
          <ReceiptText size={18} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="booked-t" className="font-semibold">
            Booked {booked.what}?
          </h2>
          {booked.source && booked.mode ? (
            <>
              <label htmlFor="booked-price" className="mt-1 block text-label text-muted">
                What price did you see on {booked.source}, for one person? It helps everyone track the best
                deal.
              </label>
              <input
                id="booked-price"
                className={`${input} mt-2`}
                inputMode="decimal"
                placeholder="₹ each (optional)"
                value={each}
                onChange={(e) => setEach(e.target.value)}
              />
            </>
          ) : (
            <p className="mt-0.5 text-label text-muted">
              Add it as an expense so everyone’s share is right. You can change the amount to what you paid.
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={`${btn.primary} min-h-10`} onClick={addAsExpense}>
              Add it as an expense
            </button>
            {perPerson ? (
              <button type="button" className={`${btn.soft} min-h-10`} onClick={onlyPrice}>
                Only save the price
              </button>
            ) : (
              <button type="button" className={`${btn.ghost} min-h-10`} onClick={dismiss}>
                Not now
              </button>
            )}
          </div>
        </div>
        <button type="button" onClick={dismiss} className={btn.ghost} aria-label="Close">
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
