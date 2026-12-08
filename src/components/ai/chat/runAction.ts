import type { ChatAction } from "@/lib/ai/chatActions";
import type { Me } from "@/lib/data/repo";
import type { Expense, TripBundle } from "@/lib/domain/types";
import { addGuest, deleteExpense, recordPayment, saveExpense, type ExpenseDraft } from "@/lib/data/actions";
import { withPeople } from "@/lib/engine/fairness";

const draftOf = (e: Expense): ExpenseDraft => ({
  title: e.title,
  amount: e.amount,
  currency: e.currency,
  fxRate: e.fxRate,
  category: e.category,
  occurredAt: e.occurredAt,
  paidBy: e.paidBy,
  split: e.split,
  fixed: e.fixed,
  stopId: e.stopId,
  note: e.note,
});

function expenseOf(b: TripBundle, id: string): Expense {
  const e = b.expenses.find((x) => x.id === id);
  if (!e) throw new Error("That expense was removed in the meantime.");
  return e;
}

/**
 * Carry out a change the person confirmed in the chat, through the same checked actions as the rest of the app
 * (split checks, join dates, admin rules, conflict-safe edits). Returns what happened, in a sentence.
 */
export async function runAction(b: TripBundle, me: Me, a: ChatAction, now = Date.now()): Promise<string> {
  switch (a.kind) {
    case "add-expense": {
      const x = a.expense;
      await saveExpense(b, me, {
        title: x.title,
        amount: x.amount,
        currency: b.trip.currency,
        fxRate: 1,
        category: x.category,
        occurredAt: now,
        paidBy: x.paidBy,
        split: { type: "equal", participants: x.participants },
        fixed: false,
        stopId: x.stopId,
        note: "Added from the chat",
      });
      return `Added “${x.title}”.`;
    }
    case "payment":
      await recordPayment(b, me, a.transfer, "other");
      return "Payment recorded.";
    case "include": {
      const e = expenseOf(b, a.expenseId);
      await saveExpense(b, me, draftOf(withPeople(e, a.uids)), e);
      return `Updated “${e.title}”.`;
    }
    case "add-person":
      await addGuest(b, me, a.name, now);
      return `Added ${a.name} to the trip.`;
    case "delete-expense": {
      const e = expenseOf(b, a.expenseId);
      await deleteExpense(b, me, e);
      return `Deleted “${e.title}”.`;
    }
  }
}
