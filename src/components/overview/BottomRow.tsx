"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useTripCtx } from "@/components/trip/TripContext";
import { Card } from "@/components/ui/Card";
import { formatMoney } from "@/lib/engine/money";
import { legsOf, orderStops } from "@/lib/engine/route";
import { MODE_LABEL, netTone } from "@/lib/labels";
import { MODE_ICON } from "@/components/route/ModeIcon";
import { nameOf } from "@/lib/data/actions";
import { formatWhen } from "@/lib/datetime";
import { Avatar } from "@/components/ui/Avatar";
import { CATEGORY_META } from "@/components/expense/categories";
import { btn } from "@/components/ui/buttons";

/** Where you stand right now, in one sentence. */
export function MyBalance() {
  const { bundle, me, analysis } = useTripCtx();
  const cur = bundle.trip.currency;
  const mine = analysis.people.find((p) => p.uid === me.uid);
  const net = mine?.net ?? 0;
  const pays = analysis.settlement.filter((t) => t.from === me.uid);
  const gets = analysis.settlement.filter((t) => t.to === me.uid);
  let headline = "You’re all square.";
  if (net > 0) headline = `You’re owed ${formatMoney(net, cur)}`;
  if (net < 0) headline = `You owe ${formatMoney(-net, cur)}`;
  return (
    <Card id="mine" title="Your balance">
      <p className={`text-stat tabular-nums ${netTone(net)}`}>{headline}</p>
      <p className="mt-2 text-label text-muted">
        You paid {formatMoney(mine?.paid ?? 0, cur)} · your share {formatMoney(mine?.consumed ?? 0, cur)}
      </p>
      <ul className="mt-4 space-y-2 text-label">
        {pays.map((t) => (
          <li key={`${t.from}-${t.to}`}>
            Pay {nameOf(bundle, t.to)} <b className="tabular-nums">{formatMoney(t.amount, cur)}</b>
          </li>
        ))}
        {gets.map((t) => (
          <li key={`${t.from}-${t.to}`}>
            {nameOf(bundle, t.from)} pays you <b className="tabular-nums">{formatMoney(t.amount, cur)}</b>
          </li>
        ))}
      </ul>
      <Link href={`/t/${bundle.trip.id}/settle`} className={`${btn.soft} mt-5`}>
        Settle up <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </Card>
  );
}

export function RouteStrip() {
  const { bundle } = useTripCtx();
  const ordered = orderStops(bundle.stops);
  const legs = legsOf(ordered);
  return (
    <Card
      id="route-strip"
      title="Route"
      action={
        <Link href={`/t/${bundle.trip.id}/route`} className={btn.soft}>
          Edit route
        </Link>
      }
    >
      <ol className="space-y-0">
        {ordered.map((s, i) => {
          const leg = legs[i];
          const Icon = leg ? MODE_ICON[leg.mode] : null;
          return (
            <li key={s.id}>
              <p className="flex items-center gap-3 font-medium">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-ink text-caption text-surface">
                  {i + 1}
                </span>
                {s.name}
              </p>
              {leg && Icon && (
                <p className="my-1 ml-3 flex items-center gap-2 border-l-2 border-dashed border-line py-2 pl-6 text-caption text-muted">
                  <Icon size={14} aria-hidden="true" /> {MODE_LABEL[leg.mode]}
                  {leg.km !== null && ` · ~${leg.km} km`}
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

export function RecentExpenses() {
  const { bundle, editExpense } = useTripCtx();
  const cur = bundle.trip.currency;
  const recent = [...bundle.expenses].sort((a, b) => b.occurredAt - a.occurredAt).slice(0, 5);
  return (
    <Card
      id="recent"
      title="Latest expenses"
      action={
        <Link href={`/t/${bundle.trip.id}/expenses`} className={btn.soft}>
          See all
        </Link>
      }
    >
      {recent.length === 0 ? (
        <p className="text-label text-muted">Nothing yet. Tap “Expense” to add the first one.</p>
      ) : (
        <ul className="divide-y divide-line">
          {recent.map((e) => {
            const M = CATEGORY_META[e.category];
            const payer = bundle.members.find((m) => m.uid === e.paidBy);
            return (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => editExpense(e.id)}
                  className="flex w-full items-center gap-3 py-3 text-left"
                >
                  <span
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-subtle"
                    aria-hidden="true"
                  >
                    <M.icon size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{e.title}</span>
                    <span className="block truncate text-caption text-muted">
                      {nameOf(bundle, e.paidBy)} paid · {formatWhen(e.occurredAt, bundle.trip.timeZone)}
                    </span>
                  </span>
                  {payer && <Avatar name={payer.name} color={payer.color} size={26} label={false} />}
                  <span className="font-medium tabular-nums">{formatMoney(e.baseAmount, cur)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
