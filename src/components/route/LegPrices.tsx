"use client";

import { useId } from "react";
import { ChevronDown, ExternalLink, Ticket } from "lucide-react";
import type { Currency, Member, Stop } from "@/lib/domain/types";
import type { Leg } from "@/lib/engine/route";
import { travellersOn } from "@/lib/engine/transport";
import { formatMoney } from "@/lib/engine/money";
import { dayKey } from "@/lib/engine/time";
import { compareAndBook, MODE_NOUN, travellerIds } from "@/lib/engine/fares";
import { bookingLinks } from "@/lib/booking";
import { CompareBook, type BookClick } from "@/components/route/CompareBook";
import { rememberBooking } from "@/components/route/useBookedPrompt";
import { PriceTracker } from "@/components/route/PriceTracker";
import { legDeals, VERDICT } from "@/components/route/tracker/legDeals";
import { usePrices } from "@/components/route/usePrices";
import { legKeyOf } from "@/lib/engine/deals";
import { useNow } from "@/lib/useNow";
import { SiteLogo } from "@/components/ui/SiteLogo";
import { toggleLeg, useLegOpen } from "@/components/route/legPanel";

/**
 * Under a leg: our estimated fare for the planned way of travel, "check prices" links that open the booking site
 * with the route filled in (live fares need paid partner access), and "Compare all ways" with every option.
 */
export function LegPrices({
  tripId,
  leg,
  members,
  currency,
  timeZone,
  editable = false,
  onMode,
}: {
  tripId: string;
  leg: Leg;
  members: readonly Member[];
  currency: Currency;
  timeZone: string;
  editable?: boolean;
  onMode?: (mode: Stop["modeIn"]) => void;
}) {
  const panel = useId();
  const people = travellersOn(leg, members);
  const when = leg.from.departAt ?? leg.to.arriveAt;
  const date = when ? dayKey(when, timeZone) : null;
  const planned = compareAndBook(leg, people, currency, date).rows.find((o) => o.mode === leg.mode);
  const links = bookingLinks(leg.mode, leg.from.name, leg.to.name, date);
  const who = people === 1 ? "1 person" : `${people} people`;
  const route = `${leg.from.name} → ${leg.to.name}`;
  const legKey = legKeyOf(leg.from.id, leg.to.id);
  const open = useLegOpen(legKey);
  const { prices, targets, deviceOnly } = usePrices(tripId);
  const now = useNow();
  const deals = legDeals(prices, targets, legKey, planned?.perPerson ?? null, now);

  const onBook = ({ mode, source, amount }: BookClick) => {
    const noun = MODE_NOUN[mode];
    rememberBooking({
      tripId,
      legKey,
      title: `${noun} ${route} (${source})`.slice(0, 120),
      what: `the ${noun.toLowerCase()} ${route}`.slice(0, 120),
      amount,
      stopId: leg.to.id,
      participants: travellerIds(leg, members),
      source: source.slice(0, 40),
      mode,
      people: Math.max(1, Math.min(50, people)),
    });
  };

  return (
    <div className="mt-2 px-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-label">
        <Ticket size={16} aria-hidden="true" className="shrink-0 text-muted" />
        {planned?.cost != null && planned.cost > 0 && (
          <span className="text-ink">
            About <b className="tabular-nums">{formatMoney(planned.cost, currency, { whole: true })}</b>{" "}
            <span className="text-muted">for {who}</span>
          </span>
        )}
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-muted">Check prices:</span>
          {links.map((l) => (
            <a
              key={l.label}
              href={l.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onBook({ mode: leg.mode, source: l.label, amount: planned?.cost ?? null })}
              className="inline-flex min-h-9 items-center gap-1.5 font-medium text-accent underline-offset-4 hover:underline"
              aria-label={`${l.label}: ${leg.from.name} to ${leg.to.name} (opens in a new tab)`}
            >
              <SiteLogo name={l.label} size="sm" />
              {l.label} <ExternalLink size={13} aria-hidden="true" />
            </a>
          ))}
        </span>
        {deals.best && deals.verdict && (
          <span className="inline-flex items-center gap-1.5 text-ink">
            Best{" "}
            <b className="tabular-nums">{formatMoney(deals.best.perPerson, currency, { whole: true })}</b>
            <span className="text-muted">each on {deals.best.source}</span>
            <span
              className={`rounded-full px-2 py-0.5 text-caption font-semibold ${
                deals.hit ? "bg-good/15 text-good" : VERDICT[deals.verdict.verdict].cls
              }`}
            >
              {deals.hit ? "Under your alert" : VERDICT[deals.verdict.verdict].text}
            </span>
          </span>
        )}
        <button
          type="button"
          onClick={() => toggleLeg(legKey)}
          aria-expanded={open}
          aria-controls={panel}
          className="ml-auto inline-flex min-h-9 items-center gap-1 rounded-full glass-chip px-3 font-medium text-ink hover:bg-ink/10"
        >
          Compare all ways
          <ChevronDown size={15} aria-hidden="true" className={`transition ${open ? "rotate-180" : ""}`} />
        </button>
      </div>
      <div id={panel} data-leg={legKey} hidden={!open} className="scroll-mt-28">
        {open && (
          <PriceTracker
            tripId={tripId}
            leg={leg}
            legKey={legKey}
            currency={currency}
            people={people}
            date={date}
            timeZone={timeZone}
            estimate={planned?.perPerson ?? null}
            prices={prices}
            targets={targets}
            deviceOnly={deviceOnly ?? false}
            onBook={(source, perPerson) =>
              onBook({ mode: leg.mode, source, amount: perPerson === null ? null : perPerson * people })
            }
          />
        )}
        {open && (
          <CompareBook
            leg={leg}
            people={people}
            currency={currency}
            date={date}
            editable={editable && Boolean(onMode)}
            onMode={(m) => onMode?.(m)}
            onBook={onBook}
          />
        )}
      </div>
    </div>
  );
}
