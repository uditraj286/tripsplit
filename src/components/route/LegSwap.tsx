"use client";

import { ArrowLeftRight } from "lucide-react";
import type { Currency, Member, Stop } from "@/lib/domain/types";
import { formatMoney } from "@/lib/engine/money";
import { formatDuration, type Leg } from "@/lib/engine/route";
import { bestSwaps, travellersOn, type Swap } from "@/lib/engine/transport";
import { MODE_LABEL } from "@/lib/labels";

function describe(swap: Swap, currency: Currency): string[] {
  const parts: string[] = [];
  if (swap.saves !== null && swap.saves !== 0)
    parts.push(`${formatMoney(Math.abs(swap.saves), currency)} ${swap.saves > 0 ? "less" : "more"}`);
  if (Math.abs(swap.savesMinutes) >= 15)
    parts.push(
      `${formatDuration(Math.abs(swap.savesMinutes))} ${swap.savesMinutes > 0 ? "faster" : "longer"}`,
    );
  return parts.length ? parts : ["about the same"];
}

/**
 * Under a leg ticket: a cheaper (or else faster) way to travel it, with an estimate and a Switch button.
 * Fares and times are typical estimates from `engine/transport.ts`.
 */
export function LegSwap({
  leg,
  members,
  currency,
  editable,
  onMode,
}: {
  leg: Leg;
  members: readonly Member[];
  currency: Currency;
  editable: boolean;
  onMode: (mode: Stop["modeIn"]) => void;
}) {
  const people = travellersOn(leg, members);
  const { cheaper, faster } = bestSwaps(leg, people, currency);
  const swap = cheaper ?? faster;
  if (!swap) return null;
  const label = MODE_LABEL[swap.option.mode];
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl bg-accent/[0.08] px-3.5 py-2 text-label text-ink">
      <ArrowLeftRight size={16} aria-hidden="true" className="shrink-0 text-accent" />
      <span className="min-w-0 flex-1">
        <b className="font-semibold">{cheaper ? "Save" : "Faster"}:</b> {label.toLowerCase()},{" "}
        {describe(swap, currency).map((part, i) => (
          <span key={part} className="whitespace-nowrap">
            {i > 0 && " · "}
            {part}
          </span>
        ))}
        <span className="text-muted"> (est. for {people === 1 ? "1 person" : `${people} people`})</span>
      </span>
      {editable && (
        <button
          type="button"
          className="min-h-9 shrink-0 rounded-full px-3 font-medium text-accent transition hover:bg-accent/10"
          aria-label={`Switch ${leg.from.name} to ${leg.to.name} to ${label.toLowerCase()}`}
          onClick={() => onMode(swap.option.mode)}
        >
          Switch
        </button>
      )}
    </p>
  );
}
