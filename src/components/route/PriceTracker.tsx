"use client";

import { useId, useState } from "react";
import { BellRing, Radar, Smartphone, Tag } from "lucide-react";
import type { Currency, PriceObs, PriceTarget } from "@/lib/domain/types";
import type { Leg } from "@/lib/engine/route";
import { formatMoney } from "@/lib/engine/money";
import { dayKey } from "@/lib/engine/time";
import { useNow } from "@/lib/useNow";
import { bookingAdvice, trend, type Range } from "@/lib/engine/deals";
import { sourcesFor } from "@/lib/booking";
import { MODE_NOUN } from "@/lib/engine/fares";
import { input } from "@/components/ui/buttons";
import { card } from "./tracker/parts";
import { StatCards } from "./tracker/StatCards";
import { EstimateRows, SiteRows } from "./tracker/SiteRows";
import { FareDetail, type Tab } from "./tracker/FareDetail";
import { AmountForm } from "./tracker/AmountForm";
import {
  legDeals,
  buildStats,
  estimateStats,
  siteNamesFor,
  estimateGuesses,
  bySource,
  type Deals,
} from "./tracker/legDeals";
import { useFareForms } from "./tracker/useFareForms";

/** Live fare search is off (ADR-0022): the tracker shows our estimates and fares the group saw. */
const NOTE =
  "Our estimates from usual fares on these sites, not live prices. Log a fare you see and everyone on the trip sees it.";

function NoFares() {
  return (
    <div className="flex items-start gap-3 px-2 py-4">
      <Tag size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
      <div>
        <p className="font-medium">No fares tracked yet</p>
        <p className="mt-0.5 text-label text-muted">
          Log the fare you see on a booking site. Everyone on the trip sees it here at once.
        </p>
      </div>
    </div>
  );
}

function TrackerHeader({
  headingId,
  from,
  to,
  noun,
}: {
  headingId: string;
  from: string;
  to: string;
  noun: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-grad shadow-float">
          <Radar size={19} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h4 id={headingId} className="font-semibold leading-tight">
            Price tracker
          </h4>
          <p className="truncate text-caption text-muted">
            {from} → {to} · {noun}
          </p>
        </div>
      </div>
    </div>
  );
}

/** The device-only note, our estimate disclaimer, and the price alert when a fare drops under the target. */
function TrackerNotices({
  deviceOnly,
  deals: d,
  money,
}: {
  deviceOnly: boolean;
  deals: Deals;
  money: (v: number) => string;
}) {
  return (
    <>
      {deviceOnly && (
        <p role="status" className="flex items-start gap-2 rounded-xl bg-accent/10 px-3 py-2 text-label">
          <Smartphone size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          Fares and alerts you log are saved on this device for now, so only you see them here.
        </p>
      )}
      <p className="px-1 text-caption text-muted">{NOTE}</p>
      {d.hit && d.target && (
        <p className="flex items-center gap-2 rounded-xl bg-good/15 px-3 py-2.5 text-label font-medium text-good">
          <BellRing size={16} aria-hidden="true" className="shrink-0" />
          Price alert: {money(d.hit.perPerson)} on {d.hit.source} is under your {money(d.target.perPerson)}{" "}
          target.
        </p>
      )}
    </>
  );
}

/**
 * "Price tracker" for one leg (ADR-0018), laid out like a live market app: three headline numbers, every booking
 * site's fare with how it moved, and the chosen site in detail with its chart, overview, alert and fare log.
 * Fares anyone on the trip adds appear at once. Nothing is searched live: the rest are our estimates.
 */
export function PriceTracker({
  tripId,
  leg,
  legKey,
  currency,
  people,
  date,
  timeZone,
  estimate,
  prices,
  targets,
  deviceOnly,
  onBook,
}: {
  tripId: string;
  leg: Leg;
  legKey: string;
  currency: Currency;
  people: number;
  date: string | null;
  timeZone: string;
  estimate: number | null;
  prices: readonly PriceObs[];
  targets: readonly PriceTarget[];
  deviceOnly: boolean;
  onBook: (source: string, perPerson: number | null) => void;
}) {
  const now = useNow();
  const ids = useId();
  const d = legDeals(prices, targets, legKey, estimate, now);
  const [picked, setPicked] = useState<string | null>(null);
  const [range, setRange] = useState<Range>("1w");
  const [tab, setTab] = useState<Tab>(d.best || estimate ? "overview" : "log");
  const sites = sourcesFor(leg.mode, leg.from.name, leg.to.name, date);
  const siteNames = siteNamesFor(leg.mode, sites);
  const money = (v: number) => formatMoney(v, currency, { whole: true });
  const symbol = formatMoney(0, currency, { whole: true }).replace(/[\d\s.,]/g, "") || currency;
  const advice = bookingAdvice(leg.mode, dayKey(now, timeZone), date);
  const t = trend(
    d.history,
    (ms) => dayKey(ms, timeZone),
    (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
  );
  const noun = MODE_NOUN[leg.mode];
  const forms = useFareForms({ tripId, legKey, mode: leg.mode, noun, siteNames, money, onLogged: setPicked });
  const selected = bySource(d.ranked, picked) ?? d.best ?? null;
  const bookHref = (o: PriceObs) =>
    bySource(
      sites.map((x) => ({ ...x, source: x.label })),
      o.source,
    )?.href ??
    o.url ??
    null;
  const usual = d.verdict?.usual ?? null;
  const guesses = estimateGuesses(d, sites, estimate);
  const guess = bySource(guesses, picked) ?? guesses[0] ?? null;
  const stats = guess
    ? estimateStats(guess, people, money)
    : buildStats(
        d,
        usual,
        estimate,
        people,
        t.points.map((p) => p.low),
        money,
      );
  const book = () =>
    selected ? onBook(selected.source, selected.perPerson) : onBook(guess?.source ?? "", estimate);

  return (
    <section
      aria-labelledby={`${ids}-h`}
      className="mt-3 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 rounded-[26px] border border-accent/20 bg-gradient-to-b from-accent-soft/70 via-transparent to-transparent p-3 sm:p-4"
    >
      <TrackerHeader headingId={`${ids}-h`} from={leg.from.name} to={leg.to.name} noun={noun} />
      <TrackerNotices deviceOnly={deviceOnly} deals={d} money={money} />

      <StatCards stats={stats} money={money} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <div className={`${card} p-2`}>
          <p className="px-2 pb-1 pt-1.5 text-caption font-semibold text-muted">
            {guesses.length > 0
              ? "Booking sites · our estimate until a fare comes in"
              : "Fares by site · last 48 hours"}
          </p>
          {guesses.length > 0 && (
            <EstimateRows
              guesses={guesses}
              selected={guess?.source ?? null}
              onSelect={setPicked}
              onBook={(source) => onBook(source, estimate)}
              money={money}
            />
          )}
          {d.ranked.length > 0 && (
            <SiteRows
              ranked={d.ranked}
              history={d.history}
              selected={selected?.source ?? null}
              onSelect={setPicked}
              noun={noun}
              now={now}
              money={money}
            />
          )}
          {d.ranked.length === 0 && guesses.length === 0 && <NoFares />}
        </div>

        <FareDetail
          site={selected}
          history={d.history}
          usual={usual}
          estimate={estimate}
          advice={advice}
          people={people}
          range={range}
          onRange={setRange}
          tab={tab}
          onTab={setTab}
          guess={guess}
          href={selected ? bookHref(selected) : null}
          onBook={book}
          now={now}
          money={money}
          alertPane={
            <AmountForm
              id={`${ids}-target`}
              title={d.target ? `Alert set under ${money(d.target.perPerson)}` : "Price alert"}
              hint="We flag it here for the whole group when any fare drops under this."
              value={forms.targetText}
              onChange={forms.setTargetText}
              onSubmit={forms.saveTarget}
              action={d.target ? "Change alert" : "Set alert"}
              symbol={symbol}
              disabled={forms.busy !== null}
            />
          }
          logPane={
            <AmountForm
              id={`${ids}-seen`}
              title="Log a fare you saw"
              hint="Shared with everyone on the trip, so the group tracks one price."
              value={forms.seen}
              onChange={forms.setSeen}
              onSubmit={forms.saveSeen}
              action="Save fare"
              symbol={symbol}
              disabled={forms.busy !== null}
            >
              <label className="sr-only" htmlFor={`${ids}-site`}>
                Site
              </label>
              <select
                id={`${ids}-site`}
                className={`${input} w-auto min-w-[8.5rem] flex-none pr-8`}
                value={forms.site}
                onChange={(e) => forms.setSite(e.target.value)}
              >
                {siteNames.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </AmountForm>
          }
        />
      </div>

      <p className="px-1 text-caption text-muted">
        Fares here are ones people on this trip saw, and our estimates until then. Fares far from our estimate
        are left out. Check the final price on the site before you pay.
      </p>
    </section>
  );
}
