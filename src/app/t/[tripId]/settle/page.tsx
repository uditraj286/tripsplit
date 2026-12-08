"use client";

import { Lock, MessageCircle, RotateCcw, Unlock } from "lucide-react";
import { useState } from "react";
import { useTripCtx } from "@/components/trip/TripContext";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Empty, ErrorNote } from "@/components/ui/States";
import { btn } from "@/components/ui/buttons";
import { TransferRow } from "@/components/settle/TransferRow";
import { ClosedBanner } from "@/components/settle/ClosedBanner";
import { closeTrip, nameOf, reopenTrip, undoPayment } from "@/lib/data/actions";
import { eligibilityIssues } from "@/lib/engine/eligibility";
import { formatMoney } from "@/lib/engine/money";
import { formatWhen } from "@/lib/datetime";
import { plural } from "@/lib/labels";
import { settlementText } from "@/lib/share";
import { messageOf, useToast } from "@/components/ui/Toast";

const CLOSE_CONFIRM =
  "Close the trip? Expenses will be locked and the final settlement shown to everyone. You can reopen it later.";

export default function SettlePage() {
  return (
    <>
      <PageHeader
        title="Settle up"
        hint="The fewest payments that clear every debt. Pay, then tap Mark as paid."
      />
      <ClosedBanner />
      <div className="grid gap-5 lg:grid-cols-3">
        <SettlementCard />
        <div className="grid content-start gap-5">
          <CloseCard />
          <PaymentsCard />
        </div>
      </div>
    </>
  );
}

function SettlementCard() {
  const { bundle, analysis } = useTripCtx();
  const toast = useToast();
  const closed = bundle.trip.status === "closed";
  const text = settlementText(bundle, analysis.settlement, analysis.total);
  const count = analysis.settlement.length;
  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: bundle.trip.name, text });
        return;
      }
      await navigator.clipboard.writeText(text);
      toast("Settlement copied. Paste it in your group chat.");
    } catch {
      /* the share sheet was closed */
    }
  };
  const intro = settleIntro(count, analysis.naiveTransfers);

  return (
    <Card
      id="plan"
      title={count ? `${plural(count, "payment")} settle everyone` : "Settlement"}
      className="lg:col-span-2"
      action={
        <div className="flex gap-2">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(text)}`}
            target="_blank"
            rel="noopener noreferrer"
            className={btn.soft}
          >
            <MessageCircle size={16} aria-hidden="true" /> WhatsApp
          </a>
          <button type="button" onClick={share} className={btn.soft}>
            Share
          </button>
        </div>
      }
    >
      <p className="mb-4 text-label text-muted">
        {intro}
        {closed ? "" : " The list updates by itself when a new bill is added."}
      </p>
      {count > 0 && <HowTo />}
      {count === 0 ? (
        <Empty title="Everyone is square">No one owes anything right now.</Empty>
      ) : (
        <ul className="space-y-3">
          {analysis.settlement.map((t, i) => (
            <TransferRow key={`${t.from}-${t.to}`} t={t} step={i + 1} of={count} />
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Three plain steps, so anyone knows what to do on this page. */
function HowTo() {
  const steps = [
    "Pay the person shown, by UPI or cash.",
    "Tap “Mark as paid” so everyone sees it.",
    "When all payments are done, the admin closes the trip.",
  ];
  return (
    <ol aria-label="How to settle" className="mb-5 grid gap-2 sm:grid-cols-3">
      {steps.map((text, i) => (
        <li key={text} className="flex items-start gap-2.5 rounded-2xl bg-ink/[0.04] p-3 text-label text-ink">
          <span className="bg-grad grid h-6 w-6 shrink-0 place-items-center rounded-full text-caption font-semibold">
            {i + 1}
          </span>
          {text}
        </li>
      ))}
    </ol>
  );
}

function CloseCard() {
  const { bundle, me, admin } = useTripCtx();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const closed = bundle.trip.status === "closed";
  const warnings = closed ? [] : bundle.expenses.flatMap((e) => eligibilityIssues(e, bundle.members));

  const toggle = async () => {
    setError(null);
    if (!closed && !window.confirm(CLOSE_CONFIRM)) return;
    try {
      await (closed ? reopenTrip(bundle, me) : closeTrip(bundle, me));
      toast(closed ? "Trip reopened" : "Trip closed. Settlement ready.");
    } catch (err) {
      setError(messageOf(err));
    }
  };

  const when = bundle.trip.closedAt ? formatWhen(bundle.trip.closedAt, bundle.trip.timeZone) : "";
  return (
    <Card id="close" title={closed ? "Trip is closed" : "Close the trip"}>
      <p className="text-label text-muted">
        {closed
          ? `Closed ${when}. Expenses are locked; settle-up payments can still be recorded.`
          : "When the trip is over, the admin closes it. Expenses lock and everyone sees the final report and settlement."}
      </p>
      {warnings.length > 0 && (
        <p className="mt-3 rounded-2xl bg-warn/10 p-3 text-caption text-warn">
          {warnings.length === 1 ? "1 expense charges" : `${warnings.length} expenses charge`} someone who
          wasn’t on the trip at the time. Check the Expenses page before closing.
        </p>
      )}
      {error && (
        <div className="mt-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
      {admin ? (
        <button type="button" onClick={toggle} className={`${closed ? btn.soft : btn.primary} mt-4 w-full`}>
          {closed ? <Unlock size={16} aria-hidden="true" /> : <Lock size={16} aria-hidden="true" />}
          {closed ? "Reopen trip" : "Close trip and settle"}
        </button>
      ) : (
        <p className="mt-4 text-caption text-muted">Only a trip admin can close or reopen the trip.</p>
      )}
    </Card>
  );
}

function PaymentsCard() {
  const { bundle, me } = useTripCtx();
  const toast = useToast();
  const cur = bundle.trip.currency;
  const payments = [...bundle.payments].sort((a, b) => b.at - a.at);
  return (
    <Card id="payments" title="Payments made">
      {payments.length === 0 ? (
        <p className="text-label text-muted">
          When someone pays, tap “Mark as paid” and balances update for everyone.
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {payments.map((p) => (
            <li key={p.id} className="flex items-center gap-2 py-3 text-label">
              <span className="min-w-0 flex-1">
                {nameOf(bundle, p.from)} paid {nameOf(bundle, p.to)}{" "}
                <b className="tabular-nums">{formatMoney(p.amount, cur)}</b>
                <span className="block text-caption text-muted">
                  {p.method.toUpperCase()} · {formatWhen(p.at, bundle.trip.timeZone)}
                </span>
              </span>
              <button
                type="button"
                onClick={() =>
                  undoPayment(bundle, me, p.id).catch((e: unknown) => toast(messageOf(e), "error"))
                }
                className="grid h-10 w-10 place-items-center rounded-full hover:bg-subtle"
                aria-label={`Undo payment from ${nameOf(bundle, p.from)} to ${nameOf(bundle, p.to)}`}
              >
                <RotateCcw size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** The line above the payment list: how many payments clear the debts, or that nothing is owed. */
function settleIntro(count: number, naive: number): string {
  if (count === 0) return "Nothing is owed right now. Every bill has been paid back.";
  if (naive > count)
    return `Only ${plural(count, "payment")} needed, instead of ${naive} if everyone paid each other back one by one.`;
  return "This is already the smallest possible number of payments.";
}
