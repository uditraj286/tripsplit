"use client";

import Link from "next/link";
import { PartyPopper } from "lucide-react";
import { useTripCtx } from "@/components/trip/TripContext";
import { formatMoney } from "@/lib/engine/money";
import { plural } from "@/lib/labels";
import { btn } from "@/components/ui/buttons";

/** After the admin closes the trip: the headline result and where to see it. */
export function ClosedBanner() {
  const { bundle, analysis } = useTripCtx();
  if (bundle.trip.status !== "closed") return null;
  const n = analysis.settlement.length;
  return (
    <div className="mb-5 flex flex-wrap items-center gap-4 rounded-card bg-ink p-5 text-surface sm:p-6">
      <PartyPopper size={28} aria-hidden="true" />
      <p className="min-w-0 flex-1">
        <b>Trip closed.</b> {formatMoney(analysis.total, bundle.trip.currency)} spent in total.{" "}
        {n === 0 ? "Everyone is square." : `${plural(n, "payment settles", "payments settle")} everyone.`}
      </p>
      <Link
        href={`/t/${bundle.trip.id}/settle`}
        className="inline-flex min-h-11 items-center rounded-full bg-surface px-5 text-label font-medium text-ink"
      >
        See settlement
      </Link>
      <Link
        href={`/t/${bundle.trip.id}/insights`}
        className={`${btn.ghost} text-surface/80 hover:bg-surface/10 hover:text-surface`}
      >
        Full report
      </Link>
    </div>
  );
}
