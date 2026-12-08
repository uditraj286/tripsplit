"use client";

import { X } from "lucide-react";
import type { Stop } from "@/lib/domain/types";
import type { Leg } from "@/lib/engine/route";
import { formatDuration } from "@/lib/engine/route";
import { formatMoney } from "@/lib/engine/money";
import { MODE_LABEL } from "@/lib/labels";
import { STATUS_LABEL, formatKm, type StopSpend, type StopStatus } from "@/lib/map3d";
import { MODE_ICON } from "@/components/route/ModeIcon";
import { StopIdeas } from "@/components/route/StopIdeas";

const STATUS_DOT: Record<StopStatus, string> = {
  visited: "bg-muted",
  here: "bg-emerald-500",
  next: "bg-amber-400",
  later: "bg-sky-400",
};

/** A small squiggle of the leg into this stop, ending in a dot: the card's "how you get here" picture. */
function Squiggle() {
  return (
    <svg viewBox="0 0 96 32" className="h-8 w-24 shrink-0" aria-hidden="true">
      <path
        d="M2 26 C 18 30, 22 8, 40 16 S 60 30, 70 14 S 86 2, 94 8"
        fill="none"
        stroke="rgb(251 146 60)"
        strokeWidth="2.5"
        strokeLinecap="round"
        className="ts-squiggle"
      />
      <circle cx="58" cy="22" r="4" fill="#fff" stroke="rgb(249 115 22)" strokeWidth="2.5" />
    </svg>
  );
}

/**
 * The floating card for the selected stop, in the style of modern map apps: name, where the group is on
 * the route, what was spent there, how you get there from the previous stop, and ideas for the place.
 */
export function StopCard({
  stop,
  index,
  status,
  legIn,
  spend,
  currency,
  onClose,
}: {
  stop: Stop;
  index: number;
  status: StopStatus;
  legIn: Leg | null;
  spend: StopSpend | undefined;
  currency: string;
  onClose: () => void;
}) {
  const Mode = legIn ? MODE_ICON[legIn.mode] : null;
  const days =
    stop.arriveAt && stop.departAt
      ? Math.max(1, Math.round((stop.departAt - stop.arriveAt) / 86_400_000))
      : 1;
  return (
    <section
      aria-label={`Stop ${index + 1}: ${stop.name}`}
      className="ts-card-in absolute inset-x-3 bottom-24 z-20 mx-auto max-w-[23rem] rounded-[28px] bg-white p-4 pr-5 text-[#141414] shadow-[0_24px_60px_-20px_rgb(0_0_0/0.55)]"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 text-[1.35rem] font-semibold leading-tight tracking-tight">
          <span className="text-[#6b6b6b]">#{index + 1} </span>
          {stop.name}
        </h3>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#f1f1f1] px-3 py-1 text-[0.8rem] font-medium">
          <span className={`h-2 w-2 rounded-full ${STATUS_DOT[status]}`} aria-hidden="true" />
          {STATUS_LABEL[status]}
        </span>
      </div>
      <div className="mt-4 flex items-end justify-between gap-3">
        <dl className="flex gap-5">
          <div>
            <dt className="text-[0.8rem] text-[#6b6b6b]">Spent here</dt>
            <dd className="mt-1.5">
              <span className="inline-flex h-8 items-center rounded-full bg-amber-400 px-3 text-[0.85rem] font-semibold text-[#1c0a00]">
                {spend ? formatMoney(spend.minor, currency) : "Nothing yet"}
              </span>
            </dd>
          </div>
          {spend && (
            <div>
              <dt className="text-[0.8rem] text-[#6b6b6b]">Expenses</dt>
              <dd className="mt-1.5">
                <span className="inline-flex h-8 items-center rounded-full bg-[#f1f1f1] px-3 text-[0.85rem] font-semibold">
                  {spend.count}
                </span>
              </dd>
            </div>
          )}
        </dl>
        {legIn && Mode && (
          <div className="text-right">
            <p className="flex items-center justify-end gap-1 whitespace-nowrap text-[0.85rem] font-medium">
              <Mode size={14} aria-hidden="true" />
              <span className="sr-only">{MODE_LABEL[legIn.mode]}, </span>
              {legIn.km !== null ? formatKm(legIn.km) : "—"}
              {legIn.minutes !== null && (
                <span className="text-[#6b6b6b]"> · {formatDuration(legIn.minutes)}</span>
              )}
            </p>
            <Squiggle />
          </div>
        )}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <p className="text-[0.8rem] text-[#6b6b6b]">
          {legIn ? `From ${legIn.from.name}` : "Where the trip starts"}
        </p>
        <StopIdeas place={stop.name} days={days} />
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close stop details"
        className="ts-glass absolute -bottom-5 left-1/2 grid h-10 w-10 -translate-x-1/2 place-items-center rounded-full"
      >
        <X size={18} aria-hidden="true" />
      </button>
    </section>
  );
}
