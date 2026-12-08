import type { Currency, Member } from "@/lib/domain/types";
import type { Leg } from "@/lib/engine/route";
import { travellersOn } from "@/lib/engine/transport";
import { compareAndBook } from "@/lib/engine/fares";
import { dayKey } from "@/lib/engine/time";
import { legKeyOf } from "@/lib/engine/deals";

export interface LegFare {
  legKey: string;
  from: string;
  to: string;
  mode: Leg["mode"];
  date: string | null;
  estimate: number | null;
}

/** One leg in plain terms: places, way of travel, date and our per-person estimate (paise). */
export function legFareOf(
  leg: Leg,
  members: readonly Member[],
  currency: Currency,
  timeZone: string,
): LegFare {
  const when = leg.from.departAt ?? leg.to.arriveAt;
  const date = when ? dayKey(when, timeZone) : null;
  const people = travellersOn(leg, members);
  const planned = compareAndBook(leg, people, currency, date).rows.find((o) => o.mode === leg.mode);
  return {
    legKey: legKeyOf(leg.from.id, leg.to.id),
    from: leg.from.name,
    to: leg.to.name,
    mode: leg.mode,
    date,
    estimate: planned?.perPerson ?? null,
  };
}
