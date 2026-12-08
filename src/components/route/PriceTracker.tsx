"use client";

import { useId, useState, type FormEvent } from "react";
import { BellRing, CircleAlert, Radar, Tag } from "lucide-react";
import type { Currency, PriceObs, PriceTarget } from "@/lib/domain/types";
import type { Leg } from "@/lib/engine/route";
import { formatMoney, parseAmount } from "@/lib/engine/money";
import { dayKey } from "@/lib/engine/time";
import { useNow } from "@/lib/useNow";
import {
  bandFor,
  bestNow,
  bookingAdvice,
  dealVerdict,
  saneObs,
  targetHit,
  trend,
  type Change,
  type Range,
  type Verdict,
} from "@/lib/engine/deals";
import { sourcesFor } from "@/lib/booking";
import { MODE_NOUN } from "@/lib/engine/fares";
import { input } from "@/components/ui/buttons";
import { messageOf, useToast } from "@/components/ui/Toast";
import { logPrice, setPriceTarget } from "@/components/route/usePrices";
import { runInBackground } from "@/lib/async";
import { card } from "./tracker/parts";
import { StatCards, type Stat } from "./tracker/StatCards";
import { EstimateRows, SiteRows, type Guess } from "./tracker/SiteRows";
import { FareDetail, type Tab } from "./tracker/FareDetail";
import { AmountForm } from "./tracker/AmountForm";

export const VERDICT: Record<Verdict, { text: string; cls: string }> = {
  good: { text: "Good deal", cls: "bg-good/15 text-good" },
  fair: { text: "Fair price", cls: "bg-ink/10 text-ink" },
  high: { text: "High price", cls: "bg-bad/10 text-bad" },
};

/** Live fare search is off (ADR-0022): the tracker shows our estimates and fares the group saw. */
const NOTE =
  "Our estimates from usual fares on these sites, not live prices. Log a fare you see and everyone on the trip sees it.";

/** Change of a value against a base; under half a percent reads as no change, so rounding never shows a rise. */
function versus(value: number, base: number | null): Change | null {
  if (!base || base <= 0) return null;
  const pct = Math.round(((value - base) / base) * 1000) / 10;
  return Math.abs(pct) < 0.5 ? { delta: 0, pct: 0 } : { delta: value - base, pct };
}

/** What the tracker knows about one leg: fresh best fares, verdict, trend and alert. Pure, so the leg row can use it. */
export function legDeals(
  prices: readonly PriceObs[],
  targets: readonly PriceTarget[],
  legKey: string,
  estimate: number | null,
  now: number,
) {
  const band = estimate && estimate > 0 ? bandFor(estimate) : null;
  const mine = saneObs(
    prices.filter((p) => p.legKey === legKey),
    band,
  ).kept;
  const ranked = bestNow(mine, now);
  const best = ranked[0] ?? null;
  const target = targets.find((t) => t.legKey === legKey) ?? null;
  return {
    band,
    history: mine,
    ranked,
    best,
    verdict: best ? dealVerdict(best.perPerson, mine, band, now) : null,
    target,
    hit: targetHit(mine, target, now),
  };
}

type Deals = ReturnType<typeof legDeals>;

/** The three headline numbers: best fare against the usual, the usual against our estimate, and the group total. */
function buildStats(
  d: Deals,
  usual: number | null,
  estimate: number | null,
  people: number,
  lows: readonly number[],
  money: (v: number) => string,
): Stat[] {
  const sites = d.ranked.length;
  return [
    {
      label: "Best now",
      value: d.best ? money(d.best.perPerson) : "No fares yet",
      change: d.best ? versus(d.best.perPerson, usual) : null,
      changeSuffix: "against the usual price",
      spark: lows,
      note: d.verdict ? VERDICT[d.verdict.verdict].text : undefined,
    },
    {
      label: "Usual price",
      value: usual !== null ? money(usual) : "Not known yet",
      change: usual !== null ? versus(usual, estimate) : null,
      changeSuffix: "against our estimate",
      spark: [...d.history].sort((a, b) => a.at - b.at).map((o) => o.perPerson),
      note: "vs estimate",
    },
    {
      label: `For ${people} ${people === 1 ? "person" : "people"}`,
      value: d.best ? money(d.best.perPerson * people) : "—",
      change: null,
      spark: [],
      note: `${sites} ${sites === 1 ? "site" : "sites"} · ${d.history.length} fares`,
    },
  ];
}

/** Headline numbers before any real fare: our expected range, its middle and the group total, all marked as ours. */
function estimateStats(g: Guess, people: number, money: (v: number) => string): Stat[] {
  return [
    {
      label: "Expected fare",
      value: `${money(g.low)}–${money(g.high)}`,
      change: null,
      spark: [],
      note: "Our estimate, each",
    },
    { label: "Usual price", value: money(g.mid), change: null, spark: [], note: "Our estimate, not live" },
    {
      label: `For ${people} ${people === 1 ? "person" : "people"}`,
      value: `${money(g.low * people)}–${money(g.high * people)}`,
      change: null,
      spark: [],
      note: "No fares logged yet",
    },
  ];
}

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
  blocked,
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
  blocked: boolean;
  onBook: (source: string, perPerson: number | null) => void;
}) {
  const toast = useToast();
  const now = useNow();
  const ids = useId();
  const d = legDeals(prices, targets, legKey, estimate, now);
  const [busy, setBusy] = useState<"seen" | "target" | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [range, setRange] = useState<Range>("1w");
  const [tab, setTab] = useState<Tab>(d.best || estimate ? "overview" : "log");
  const sites = sourcesFor(leg.mode, leg.from.name, leg.to.name, date);
  // Road legs are priced on the cab apps, not on the map link.
  const siteNames =
    leg.mode === "car" || leg.mode === "bike"
      ? ["Uber", "Ola", "Rapido", "Other"]
      : [...sites.map((s) => s.label).filter((l) => !/maps/i.test(l)), "Other"];
  const [site, setSite] = useState(siteNames[0] ?? "Other");
  const [seen, setSeen] = useState("");
  const [targetText, setTargetText] = useState("");
  const money = (v: number) => formatMoney(v, currency, { whole: true });
  const symbol = formatMoney(0, currency, { whole: true }).replace(/[\d\s.,]/g, "") || currency;
  const advice = bookingAdvice(leg.mode, dayKey(now, timeZone), date);
  const t = trend(
    d.history,
    (ms) => dayKey(ms, timeZone),
    (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
  );
  const noun = MODE_NOUN[leg.mode];
  const selected = d.ranked.find((o) => o.source.toLowerCase() === picked?.toLowerCase()) ?? d.best ?? null;
  const bookHref = (o: PriceObs) =>
    sites.find((s) => s.label.toLowerCase() === o.source.toLowerCase())?.href ?? o.url ?? null;
  const usual = d.verdict?.usual ?? null;
  // Until a real fare arrives, every booking site shows our own range, clearly marked as an estimate.
  const guesses: Guess[] =
    d.ranked.length === 0 && d.band && estimate
      ? sites
          .filter((x) => !/maps/i.test(x.label))
          .map((x) => ({
            source: x.label,
            href: x.href,
            low: d.band?.low ?? 0,
            high: d.band?.high ?? 0,
            mid: estimate,
          }))
      : [];
  const guess = guesses.find((g) => g.source.toLowerCase() === picked?.toLowerCase()) ?? guesses[0] ?? null;

  const run = async (kind: "seen" | "target", work: () => Promise<void>) => {
    setBusy(kind);
    try {
      await work();
    } catch (e) {
      toast(messageOf(e), "error");
    } finally {
      setBusy(null);
    }
  };

  const saveSeen = (e: FormEvent) => {
    e.preventDefault();
    const perPerson = parseAmount(seen);
    if (!perPerson) return toast("Enter the fare for one person, like 650.", "error");
    runInBackground(
      run("seen", async () => {
        await logPrice(tripId, { legKey, source: site, mode: leg.mode, perPerson, by: "seen" });
        setSeen("");
        setPicked(site);
        toast(`Saved ${money(perPerson)} on ${site} for everyone on the trip.`);
      }),
    );
  };

  const saveTarget = (e: FormEvent) => {
    e.preventDefault();
    const perPerson = parseAmount(targetText);
    if (!perPerson) return toast("Enter a fare for one person, like 600.", "error");
    runInBackground(
      run("target", async () => {
        await setPriceTarget(tripId, legKey, perPerson);
        setTargetText("");
        toast(`We’ll flag any fare under ${money(perPerson)} for this ${noun.toLowerCase()}.`);
      }),
    );
  };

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

  return (
    <section
      aria-labelledby={`${ids}-h`}
      className="mt-3 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 rounded-[26px] border border-accent/20 bg-gradient-to-b from-accent-soft/70 via-transparent to-transparent p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-grad shadow-float">
            <Radar size={19} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h4 id={`${ids}-h`} className="font-semibold leading-tight">
              Price tracker
            </h4>
            <p className="truncate text-caption text-muted">
              {leg.from.name} → {leg.to.name} · {noun}
            </p>
          </div>
        </div>
      </div>

      {blocked && (
        <p
          role="status"
          className="flex items-start gap-2 rounded-xl bg-bad/10 px-3 py-2 text-label text-bad"
        >
          <CircleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          Prices can’t be shared yet: the trip’s database hasn’t been updated to allow them. Ask whoever runs
          TripSplit to deploy the latest Firestore rules.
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
          onBook={() =>
            selected ? onBook(selected.source, selected.perPerson) : onBook(guess?.source ?? "", estimate)
          }
          now={now}
          money={money}
          alertPane={
            <AmountForm
              id={`${ids}-target`}
              title={d.target ? `Alert set under ${money(d.target.perPerson)}` : "Price alert"}
              hint="We flag it here for the whole group when any fare drops under this."
              value={targetText}
              onChange={setTargetText}
              onSubmit={saveTarget}
              action={d.target ? "Change alert" : "Set alert"}
              symbol={symbol}
              disabled={busy !== null}
            />
          }
          logPane={
            <AmountForm
              id={`${ids}-seen`}
              title="Log a fare you saw"
              hint="Shared with everyone on the trip, so the group tracks one price."
              value={seen}
              onChange={setSeen}
              onSubmit={saveSeen}
              action="Save fare"
              symbol={symbol}
              disabled={busy !== null}
            >
              <label className="sr-only" htmlFor={`${ids}-site`}>
                Site
              </label>
              <select
                id={`${ids}-site`}
                className={`${input} w-auto min-w-[8.5rem] flex-none pr-8`}
                value={site}
                onChange={(e) => setSite(e.target.value)}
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
