"use client";

import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { MODES, type Stop } from "@/lib/domain/types";
import { formatDuration, type Leg } from "@/lib/engine/route";
import { formatDate } from "@/lib/datetime";
import { MODE_LABEL } from "@/lib/labels";
import { MODE_PHOTO } from "@/lib/imagery";
import { MODE_ICON } from "@/components/route/ModeIcon";
import { TravelImage } from "@/components/ui/TravelImage";

/** "Jaipur" → "JAI", the boarding-pass style code from the reference (HND → ICN). */
export const placeCode = (name: string): string =>
  name
    .replace(/[^\p{L}]/gu, "")
    .slice(0, 3)
    .toUpperCase() || "—";

function timeOf(ms: number | null, timeZone: string): string | null {
  if (ms === null) return null;
  return new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone }).format(ms);
}

/**
 * One leg of the route as a ticket: date and travel-mode chips, FROM ···mode··· TO with the duration,
 * and a photo of the travel mode. Changing the mode is a select, so it works with keyboard and screen readers.
 */
export function LegTicket({
  leg,
  to,
  timeZone,
  editable,
  onMode,
  footer,
  active = false,
}: {
  leg: Leg;
  to: Stop;
  timeZone: string;
  editable: boolean;
  onMode: (mode: Stop["modeIn"]) => void;
  footer?: ReactNode;
  /** True while "Play route" is travelling this leg on the map. */
  active?: boolean;
}) {
  const Icon = MODE_ICON[leg.mode];
  const leaves = leg.from.departAt;
  const arrives = to.arriveAt;
  const day = leaves ?? arrives;
  const selectId = `mode-${to.id}`;
  return (
    <article
      aria-label={`${leg.from.name} to ${to.name} by ${MODE_LABEL[leg.mode].toLowerCase()}`}
      aria-current={active ? "step" : undefined}
      className={`glass-card relative overflow-hidden rounded-[20px] transition sm:flex ${active ? "ring-2 ring-accent" : ""}`}
    >
      <div className="relative h-28 shrink-0 sm:h-auto sm:w-40 lg:w-48">
        <TravelImage photo={MODE_PHOTO[leg.mode]} sizes="(max-width: 640px) 100vw, 200px" />
      </div>
      {/* Boarding-pass notches where the stub meets the ticket */}
      <span
        aria-hidden="true"
        className="absolute left-[calc(10rem-10px)] top-[-10px] hidden h-5 w-5 rounded-full border border-line bg-canvas sm:block lg:left-[calc(12rem-10px)]"
      />
      <span
        aria-hidden="true"
        className="absolute bottom-[-10px] left-[calc(10rem-10px)] hidden h-5 w-5 rounded-full border border-line bg-canvas sm:block lg:left-[calc(12rem-10px)]"
      />
      <div className="min-w-0 flex-1 p-4 sm:border-l-2 sm:border-dashed sm:border-line sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="glass-chip inline-flex min-h-8 items-center rounded-full px-3 text-caption font-medium">
            {day ? formatDate(day, timeZone) : "Date not set"}
          </span>
          <label htmlFor={selectId} className="sr-only">
            How to get from {leg.from.name} to {to.name}
          </label>
          <span className="glass-chip relative inline-flex min-h-9 items-center rounded-full">
            <Icon size={15} aria-hidden="true" className="pointer-events-none absolute left-3 text-accent" />
            <select
              id={selectId}
              disabled={!editable}
              value={to.modeIn}
              onChange={(e) => onMode(e.target.value as Stop["modeIn"])}
              className="min-h-9 cursor-pointer appearance-none rounded-full bg-transparent pl-8 pr-8 [field-sizing:content] text-caption font-medium text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-default disabled:opacity-100"
            >
              {MODES.map((m) => (
                <option key={m} value={m}>
                  {MODE_LABEL[m]}
                </option>
              ))}
            </select>
            {editable && (
              <ChevronDown
                size={15}
                aria-hidden="true"
                className="pointer-events-none absolute right-3 text-muted"
              />
            )}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2 sm:gap-3">
          <End
            align="left"
            code={placeCode(leg.from.name)}
            name={leg.from.name}
            time={timeOf(leaves, timeZone)}
          />
          <div className="flex min-w-[5rem] flex-col items-center pb-5 text-muted sm:min-w-[6.5rem] xl:min-w-[9rem]">
            <Icon size={20} className="text-ink" aria-hidden="true" />
            <span aria-hidden="true" className="mt-1 flex w-full items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-ink" />
              <span className="h-0 flex-1 border-t-2 border-dashed border-muted/50" />
              <span className="h-1.5 w-1.5 rounded-full bg-ink" />
            </span>
            {leg.minutes !== null && (
              <span className="mt-1 whitespace-nowrap text-caption">{formatDuration(leg.minutes)}</span>
            )}
          </div>
          <End align="right" code={placeCode(to.name)} name={to.name} time={timeOf(arrives, timeZone)} />
        </div>

        <p className="mt-3 text-caption text-muted">
          {leg.km === null
            ? "Add both places on the map to see the distance."
            : `~${leg.km} km · ${leg.co2Kg} kg CO₂ per person`}
        </p>
        {footer}
      </div>
    </article>
  );
}

function End({
  align,
  code,
  name,
  time,
}: {
  align: "left" | "right";
  code: string;
  name: string;
  time: string | null;
}) {
  return (
    <div className={`min-w-0 ${align === "right" ? "text-right" : ""}`}>
      <p className="text-caption text-muted">{time ?? " "}</p>
      <p
        aria-hidden="true"
        className="font-display text-[1.75rem] font-semibold leading-none tracking-tight xl:text-[2.4rem]"
      >
        {code}
      </p>
      <p className="truncate text-caption text-muted">{name}</p>
    </div>
  );
}
