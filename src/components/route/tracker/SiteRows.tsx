import { ExternalLink } from "lucide-react";
import type { PriceObs } from "@/lib/domain/types";
import { changeOf } from "@/lib/engine/deals";
import { timeAgo } from "@/lib/datetime";
import { ChangeChip, SiteAvatar, type Money } from "./parts";

/** One row per booking site, like a market list: badge, site, who found it, price and how it moved. */
export function SiteRows({
  ranked,
  history,
  selected,
  onSelect,
  noun,
  now,
  money,
}: {
  ranked: readonly PriceObs[];
  history: readonly PriceObs[];
  selected: string | null;
  onSelect: (source: string) => void;
  noun: string;
  now: number;
  money: Money;
}) {
  return (
    <ul className="divide-y divide-line" aria-label="Fares by site, last 48 hours">
      {ranked.map((o, i) => {
        const on = selected?.toLowerCase() === o.source.toLowerCase();
        const values = history
          .filter((h) => h.source.toLowerCase() === o.source.toLowerCase())
          .sort((a, b) => a.at - b.at)
          .map((h) => h.perPerson);
        return (
          <li key={o.id}>
            <button
              type="button"
              aria-pressed={on}
              onClick={() => onSelect(o.source)}
              className={`flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left transition hover:bg-ink/[0.04] ${on ? "bg-accent/[0.07]" : ""}`}
            >
              <SiteAvatar name={o.source} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-1.5">
                  <b className="truncate font-semibold">{o.source}</b>
                  <span className="hidden truncate text-caption text-muted sm:inline">{noun}</span>
                  {i === 0 && (
                    <span className="shrink-0 rounded-full bg-good px-1.5 py-px text-[0.65rem] font-semibold text-surface">
                      Cheapest
                    </span>
                  )}
                </span>
                <span className="block truncate text-caption text-muted">
                  {o.by === "scan" ? "Live search" : "Seen by the group"} · {timeAgo(o.at, now)}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <b className="tabular-nums">{money(o.perPerson)}</b>
                <ChangeChip change={changeOf(values)} money={money} suffix="since the fare before" />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Our rate-card range for one booking site, shown until a real fare comes in. */
export interface Guess {
  source: string;
  href: string | null;
  low: number;
  high: number;
  mid: number;
}

/**
 * Before any real fare: one row per booking site with our own expected range, clearly marked as an estimate,
 * and a link to check the live price there. Real fares replace these rows as soon as one arrives.
 */
export function EstimateRows({
  guesses,
  selected,
  onSelect,
  onBook,
  money,
}: {
  guesses: readonly Guess[];
  selected: string | null;
  onSelect: (source: string) => void;
  onBook: (source: string) => void;
  money: Money;
}) {
  return (
    <ul className="divide-y divide-line" aria-label="Booking sites with our estimate">
      {guesses.map((g) => {
        const on = selected?.toLowerCase() === g.source.toLowerCase();
        return (
          <li
            key={g.source}
            className={`flex items-center gap-2 rounded-xl pr-2 ${on ? "bg-accent/[0.07]" : ""}`}
          >
            <button
              type="button"
              aria-pressed={on}
              onClick={() => onSelect(g.source)}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-3 text-left transition hover:bg-ink/[0.04]"
            >
              <SiteAvatar name={g.source} />
              <span className="min-w-0 flex-1">
                <b className="block truncate font-semibold">{g.source}</b>
                <span className="block truncate text-caption text-muted">Our estimate · not a live fare</span>
                <b className="block whitespace-nowrap text-label tabular-nums sm:hidden">
                  {money(g.low)}–{money(g.high)} <span className="font-normal text-muted">each</span>
                </b>
              </span>
              <span className="hidden shrink-0 text-right sm:block">
                <b className="block tabular-nums">
                  {money(g.low)}–{money(g.high)}
                </b>
                <span className="text-caption text-muted">expected each</span>
              </span>
            </button>
            {g.href && (
              <a
                href={g.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onBook(g.source)}
                className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border border-line px-3 text-caption font-semibold text-ink transition hover:bg-ink/10"
                aria-label={`Book on ${g.source}: check the live fare (opens in a new tab)`}
              >
                Book <ExternalLink size={13} aria-hidden="true" />
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}
