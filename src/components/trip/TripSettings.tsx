"use client";

import { useState } from "react";
import { useTripCtx } from "@/components/trip/TripContext";
import { Card } from "@/components/ui/Card";
import { CATEGORY_META } from "@/components/expense/categories";
import { CATEGORIES, type Category } from "@/lib/domain/types";
import { updateTripSettings } from "@/lib/data/actions";
import { parseAmount, toInput } from "@/lib/engine/money";
import { btn, input } from "@/components/ui/buttons";
import { messageOf, useToast } from "@/components/ui/Toast";

/** Admin-only: rename the trip, change dates, set category budgets. */
export function TripSettings() {
  const { bundle, me } = useTripCtx();
  const toast = useToast();
  const t = bundle.trip;
  const [name, setName] = useState(t.name);
  const [start, setStart] = useState(t.startDate);
  const [end, setEnd] = useState(t.endDate);
  const [budgets, setBudgets] = useState<Record<string, string>>(
    Object.fromEntries(CATEGORIES.map((c) => [c, t.budgets[c] ? toInput(t.budgets[c] ?? 0) : ""])),
  );

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (end < start) return toast("The trip can’t end before it starts.", "error");
    const b: Partial<Record<Category, number>> = {};
    for (const c of CATEGORIES) {
      const v = parseAmount(budgets[c] ?? "");
      if (v) b[c] = v;
    }
    try {
      await updateTripSettings(bundle, me, {
        name: name.trim() || t.name,
        startDate: start,
        endDate: end,
        budgets: b,
      });
      toast("Trip settings saved");
    } catch (err) {
      toast(messageOf(err), "error");
    }
  };

  return (
    <Card id="settings" title="Trip settings">
      <form onSubmit={save} className="space-y-3">
        <div>
          <label htmlFor="t-name" className="mb-1 block text-label font-medium">
            Trip name
          </label>
          <input
            id="t-name"
            className={input}
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="t-start" className="mb-1 block text-label font-medium">
              Starts
            </label>
            <input
              id="t-start"
              type="date"
              className={input}
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="t-end" className="mb-1 block text-label font-medium">
              Ends
            </label>
            <input
              id="t-end"
              type="date"
              className={input}
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </div>
        </div>
        <fieldset>
          <legend className="mb-2 text-label font-medium">Budgets ({t.currency}, optional)</legend>
          <div className="grid grid-cols-2 gap-2">
            {CATEGORIES.map((c) => (
              <div key={c}>
                <label htmlFor={`b-${c}`} className="block text-caption text-muted">
                  {CATEGORY_META[c].label}
                </label>
                <input
                  id={`b-${c}`}
                  inputMode="decimal"
                  className={input}
                  value={budgets[c] ?? ""}
                  onChange={(e) => setBudgets({ ...budgets, [c]: e.target.value })}
                />
              </div>
            ))}
          </div>
        </fieldset>
        <button type="submit" className={`${btn.primary} w-full`}>
          Save settings
        </button>
      </form>
    </Card>
  );
}
