import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import type { PriceObs } from "@/lib/domain/types";
import { changeOf, siteSeries, spread, type Advice, type Range } from "@/lib/engine/deals";
import { timeAgo } from "@/lib/datetime";
import { Segmented } from "@/components/ui/Segmented";
import { FareChart } from "./FareChart";
import { ChangeChip, SiteAvatar, card, type Money } from "./parts";
import type { Guess } from "./SiteRows";

export type Tab = "overview" | "alert" | "log";

const RANGES: { value: Range; label: string }[] = [
  { value: "1d", label: "1D" },
  { value: "1w", label: "1W" },
  { value: "1m", label: "1M" },
  { value: "all", label: "All" },
];
const RANGE_WORD: Record<Range, string> = {
  "1d": "today",
  "1w": "this week",
  "1m": "this month",
  all: "so far",
};
const TABS: { value: Tab; label: string }[] = [
  { value: "overview", label: "Overview" },
  { value: "alert", label: "Alert" },
  { value: "log", label: "Log fare" },
];
const ACT: Record<Advice["act"], string> = { now: "Book now", wait: "Can wait", day: "On the day" };

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <dt className="text-label text-muted">{term}</dt>
      <dd className="text-right text-label font-semibold tabular-nums">{children}</dd>
    </div>
  );
}

function BookLink({
  href,
  source,
  onBook,
  live,
}: {
  href: string;
  source: string;
  onBook: () => void;
  live: boolean;
}) {
  const what = live ? "" : ": check the live fare";
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onBook}
      className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-grad px-4 text-label font-semibold"
      aria-label={`Book on ${source}${what} (opens in a new tab)`}
    >
      Book <ExternalLink size={14} aria-hidden="true" />
    </a>
  );
}

function Head({
  source,
  sub,
  href,
  onBook,
  live,
}: {
  source: string;
  sub: string;
  href: string | null;
  onBook: () => void;
  live: boolean;
}) {
  return (
    <div className="flex items-center gap-3">
      <SiteAvatar name={source} size="lg" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{source}</p>
        <p className="truncate text-caption text-muted">{sub}</p>
      </div>
      {href && <BookLink href={href} source={source} onBook={onBook} live={live} />}
    </div>
  );
}

const big = "text-[2.1rem] font-semibold leading-none tracking-tight tabular-nums";

function AdviceFact({ advice }: { advice: Advice | null }) {
  if (!advice) return null;
  return (
    <Fact term="When to book">
      <span className="block">{ACT[advice.act]}</span>
      <span className="block max-w-[16rem] text-caption font-normal text-muted">{advice.text}</span>
    </Fact>
  );
}

/** The selected site in detail: its price, how it moved over a range, and the overview, alert and log tabs. */
export function FareDetail({
  site,
  history,
  usual,
  estimate,
  advice,
  people,
  range,
  onRange,
  tab,
  onTab,
  href,
  onBook,
  now,
  money,
  alertPane,
  logPane,
  guess = null,
}: {
  site: PriceObs | null;
  history: readonly PriceObs[];
  usual: number | null;
  estimate: number | null;
  advice: Advice | null;
  people: number;
  range: Range;
  onRange: (r: Range) => void;
  tab: Tab;
  onTab: (t: Tab) => void;
  href: string | null;
  onBook: () => void;
  now: number;
  money: Money;
  alertPane: ReactNode;
  logPane: ReactNode;
  guess?: Guess | null;
}) {
  const points = site ? siteSeries(history, site.source, range, now) : [];
  const all = site ? siteSeries(history, site.source, "all", now).map((p) => p.v) : [];
  const s = spread(points.map((p) => p.v));
  const seen = s ? money(s.low) + " to " + money(s.high) + ", " + s.count + " seen" : "none in this range";
  const summary = site
    ? `${site.source} fares ${RANGE_WORD[range]}: ${seen}.`
    : "The fare history appears here once anyone logs a fare or the live search finds one.";
  return (
    <div className={`${card} p-4`}>
      {site && (
        <>
          <Head
            source={site.source}
            sub={`${site.by === "scan" ? "Live search" : "Seen by the group"} · ${timeAgo(site.at, now)}`}
            href={href}
            onBook={onBook}
            live
          />
          <p className="mt-4 flex flex-wrap items-center gap-2">
            <span className={big}>{money(site.perPerson)}</span>
            <span className="text-label text-muted">per person</span>
            <ChangeChip change={changeOf(all)} money={money} suffix="since the fare before" />
          </p>
        </>
      )}
      {!site && guess && (
        <>
          <Head
            source={guess.source}
            sub="Our estimate · not a live fare"
            href={guess.href}
            onBook={onBook}
            live={false}
          />
          <p className="mt-4 flex flex-wrap items-baseline gap-2">
            <span className={big}>
              {money(guess.low)}–{money(guess.high)}
            </span>
            <span className="text-label text-muted">expected per person</span>
          </p>
        </>
      )}
      <div className="mt-4 flex justify-start">
        <Segmented label="Time range" size="sm" value={range} options={RANGES} onChange={onRange} />
      </div>
      <div className="mt-3">
        <FareChart
          points={points}
          summary={summary}
          low={s ? money(s.low) : ""}
          high={s ? money(s.high) : ""}
        />
      </div>
      <div className="mt-4">
        <Segmented label="Details" size="sm" value={tab} options={TABS} onChange={onTab} />
      </div>
      <div className="mt-2">
        {tab === "overview" && (
          <dl className="divide-y divide-line">
            {site ? (
              <LiveFacts
                site={site}
                s={s}
                usual={usual}
                estimate={estimate}
                people={people}
                range={range}
                money={money}
              />
            ) : (
              guess && <GuessFacts guess={guess} people={people} money={money} />
            )}
            <AdviceFact advice={advice} />
            <Fact term="Fares tracked">{history.length}</Fact>
          </dl>
        )}
        {tab === "alert" && <div className="pt-2">{alertPane}</div>}
        {tab === "log" && <div className="pt-2">{logPane}</div>}
      </div>
    </div>
  );
}

function LiveFacts({
  site,
  s,
  usual,
  estimate,
  people,
  range,
  money,
}: {
  site: PriceObs;
  s: ReturnType<typeof spread>;
  usual: number | null;
  estimate: number | null;
  people: number;
  range: Range;
  money: Money;
}) {
  return (
    <>
      {usual !== null && <Fact term="Usual price">{money(usual)}</Fact>}
      {s && <Fact term={`Lowest ${RANGE_WORD[range]}`}>{money(s.low)}</Fact>}
      {s && <Fact term={`Highest ${RANGE_WORD[range]}`}>{money(s.high)}</Fact>}
      {estimate !== null && estimate > 0 && <Fact term="Our estimate">{money(estimate)}</Fact>}
      {people > 1 && <Fact term={`For ${people} people`}>{money(site.perPerson * people)}</Fact>}
    </>
  );
}

function GuessFacts({ guess, people, money }: { guess: Guess; people: number; money: Money }) {
  return (
    <>
      <Fact term="Expected fare each">
        {money(guess.low)}–{money(guess.high)}
      </Fact>
      <Fact term="Our estimate">{money(guess.mid)}</Fact>
      {people > 1 && (
        <Fact term={`For ${people} people`}>
          {money(guess.low * people)}–{money(guess.high * people)}
        </Fact>
      )}
    </>
  );
}
