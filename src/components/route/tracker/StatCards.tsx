import type { Change } from "@/lib/engine/deals";
import { ChangeChip, Sparkline, card, kicker, type Money } from "./parts";

export interface Stat {
  label: string;
  value: string;
  change: Change | null;
  changeSuffix?: string;
  spark: readonly number[];
  note?: string;
}

/** The three numbers at the top of the tracker, each with its small trend line. */
export function StatCards({ stats, money }: { stats: readonly Stat[]; money: Money }) {
  return (
    <ul
      className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1 sm:grid sm:grid-cols-3 sm:overflow-visible"
      aria-label="Price summary"
    >
      {stats.map((s) => (
        <li key={s.label} className={`${card} min-w-[9.5rem] flex-1 snap-start px-3 py-2.5`}>
          <p className={kicker}>{s.label}</p>
          <p className="mt-0.5 text-[1.05rem] font-semibold tabular-nums">{s.value}</p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1">
              <ChangeChip change={s.change} money={money} suffix={s.changeSuffix} />
              {s.note && <span className="truncate text-[0.7rem] text-muted">{s.note}</span>}
            </span>
            <Sparkline values={s.spark} tone={s.change && s.change.delta > 0 ? "bad" : "good"} />
          </div>
        </li>
      ))}
    </ul>
  );
}
