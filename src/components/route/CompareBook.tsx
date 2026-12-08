"use client";

import { Car, ExternalLink } from "lucide-react";
import type { Currency, Stop } from "@/lib/domain/types";
import type { Leg } from "@/lib/engine/route";
import { formatDuration } from "@/lib/engine/route";
import { formatMoney } from "@/lib/engine/money";
import { compareAndBook, MODE_NOUN, type Badge, type CabFare, type CompareRow } from "@/lib/engine/fares";
import type { BookingSource } from "@/lib/booking";
import { MODE_LABEL } from "@/lib/labels";
import { SiteLogo } from "@/components/ui/SiteLogo";

const BADGE: Record<Badge, { text: string; cls: string }> = {
  planned: { text: "Planned", cls: "bg-ink/10 text-ink" },
  cheapest: { text: "Cheapest", cls: "bg-good/15 text-good" },
  fastest: { text: "Fastest", cls: "bg-accent-soft text-accent" },
};

export interface BookClick {
  mode: Stop["modeIn"];
  source: string;
  amount: number | null;
}

const linkCls =
  "inline-flex min-h-9 items-center gap-1.5 rounded-full glass-chip pl-1.5 pr-3 text-label font-medium text-ink hover:bg-ink/10";

function SourceLinks({
  sources,
  what,
  onBook,
}: {
  sources: BookingSource[];
  what: string;
  onBook: (source: string) => void;
}) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {sources.map((s) =>
        s.href ? (
          <a
            key={s.label}
            href={s.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onBook(s.label)}
            className={linkCls}
            aria-label={`Book on ${s.label}: ${what} (opens in a new tab)`}
          >
            <SiteLogo name={s.label} size="sm" />
            {s.label} <ExternalLink size={12} aria-hidden="true" />
          </a>
        ) : (
          <span key={s.label} className="inline-flex min-h-9 items-center gap-1.5 px-2 text-label text-muted">
            <SiteLogo name={s.label} size="sm" />
            {s.label} {s.note}
          </span>
        ),
      )}
    </span>
  );
}

function price(row: CompareRow, currency: Currency, people: number) {
  if (row.cost === null) return <span className="text-muted">No price estimate</span>;
  if (row.cost === 0) return <b>Free</b>;
  return (
    <>
      <b className="tabular-nums">{formatMoney(row.cost, currency, { whole: true })}</b>
      {people > 1 && row.perPerson !== null && (
        <span className="text-muted"> · {formatMoney(row.perPerson, currency, { whole: true })} each</span>
      )}
    </>
  );
}

function ModeRow({
  row,
  leg,
  currency,
  people,
  editable,
  onMode,
  onBook,
}: {
  row: CompareRow;
  leg: Leg;
  currency: Currency;
  people: number;
  editable: boolean;
  onMode: (mode: Stop["modeIn"]) => void;
  onBook: (click: BookClick) => void;
}) {
  const what = `${MODE_NOUN[row.mode].toLowerCase()} ${leg.from.name} to ${leg.to.name}`;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-2xl border border-line bg-surface p-3">
      <div className="min-w-[12rem] flex-1">
        <p className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{MODE_LABEL[row.mode]}</span>
          {row.badges.map((b) => (
            <span key={b} className={`rounded-full px-2 py-0.5 text-caption font-medium ${BADGE[b].cls}`}>
              {BADGE[b].text}
            </span>
          ))}
        </p>
        <p className="mt-0.5 text-label text-ink">
          {price(row, currency, people)}
          <span className="text-muted">
            {" "}
            · {formatDuration(row.minutes)} · {row.co2Kg} kg CO₂ each
          </span>
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <SourceLinks
          sources={row.sources}
          what={what}
          onBook={(source) => onBook({ mode: row.mode, source, amount: row.cost })}
        />
        {editable && row.mode !== leg.mode && (
          <button
            type="button"
            onClick={() => onMode(row.mode)}
            className="inline-flex min-h-9 items-center rounded-full px-3 text-label font-medium text-accent hover:bg-accent/10"
            aria-label={`Switch ${leg.from.name} to ${leg.to.name} to ${MODE_LABEL[row.mode].toLowerCase()}`}
          >
            Switch
          </button>
        )}
      </div>
    </li>
  );
}

function CabRow({ cab, currency, people }: { cab: CabFare; currency: Currency; people: number }) {
  const range = (lo: number, hi: number) =>
    `${formatMoney(lo, currency, { whole: true })} to ${formatMoney(hi, currency, { whole: true })}`;
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5">
      <span>
        {cab.label}
        {cab.vehicles > 1 && <span className="text-muted"> × {cab.vehicles}</span>}
      </span>
      <span className="tabular-nums">
        <b>{range(cab.low, cab.high)}</b>
        {people > 1 && (
          <span className="text-muted"> · {range(cab.perPersonLow, cab.perPersonHigh)} each</span>
        )}
      </span>
    </li>
  );
}

/** Every way to travel one leg, priced and with the sites to book it; cab apps for road legs. */
export function CompareBook({
  leg,
  people,
  currency,
  date,
  editable,
  onMode,
  onBook,
}: {
  leg: Leg;
  people: number;
  currency: Currency;
  date: string | null;
  editable: boolean;
  onMode: (mode: Stop["modeIn"]) => void;
  onBook: (click: BookClick) => void;
}) {
  const { rows, cabs, cabLinks } = compareAndBook(leg, people, currency, date);
  const who = people === 1 ? "1 person" : `${people} people`;
  if (rows.length === 0)
    return (
      <p className="mt-3 text-label text-muted">Add both places on the map to compare ways to travel.</p>
    );
  return (
    <div className="mt-3 grid gap-3">
      <p className="text-caption text-muted">
        Estimates for {who}, from typical fares. Tap a site to see the real price with your route filled in.
      </p>
      <ul className="grid gap-2" aria-label={`Ways to travel ${leg.from.name} to ${leg.to.name}`}>
        {rows.map((row) => (
          <ModeRow
            key={row.mode}
            row={row}
            leg={leg}
            currency={currency}
            people={people}
            editable={editable}
            onMode={onMode}
            onBook={onBook}
          />
        ))}
      </ul>
      {cabs.length > 0 && (
        <section
          aria-label={`Cab fares ${leg.from.name} to ${leg.to.name}`}
          className="rounded-2xl border border-line bg-surface p-3"
        >
          <h4 className="flex items-center gap-2 font-semibold">
            <Car size={16} aria-hidden="true" className="text-accent" /> Cab apps
          </h4>
          <ul className="mt-1 divide-y divide-dashed divide-line text-label">
            {cabs.map((c) => (
              <CabRow key={c.kind} cab={c} currency={currency} people={people} />
            ))}
          </ul>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-caption text-muted">Ranges allow for surge and traffic. Book on:</span>
            <SourceLinks
              sources={cabLinks}
              what={`cab ${leg.from.name} to ${leg.to.name}`}
              onBook={(source) => onBook({ mode: "car", source, amount: cabs[0]?.high ?? null })}
            />
          </div>
        </section>
      )}
    </div>
  );
}
