import type { Stop, TripBundle } from "@/lib/domain/types";
import type { TripAnalysis } from "@/lib/engine/analysis";
import { formatMoney } from "@/lib/engine/money";
import { legsOf, orderStops, type Leg } from "@/lib/engine/route";
import { CATEGORY_LABEL, MODE_LABEL } from "@/lib/labels";
import { formatWhen } from "@/lib/datetime";

/** Facts sent to the assistant are capped so a big trip can't exceed the request body limit. */
export const FACTS_MAX = 6000;

export interface ChatFacts {
  /** Plain-text facts about the trip. Members appear only as "Traveler 1…n". */
  text: string;
  /** Alias → real name, kept in the browser to put names back into the reply. */
  aliases: Array<[alias: string, name: string]>;
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const listOr = (items: string[], empty: string) => (items.length ? items.join("; ") : empty);

function legLine(leg: Leg): string {
  const km = leg.km === null ? "" : ", about " + Math.round(leg.km) + " km";
  const time = leg.minutes === null ? "" : ", about " + Math.round(leg.minutes) + " min";
  return `${leg.from.name} to ${leg.to.name} by ${MODE_LABEL[leg.mode].toLowerCase()}${km}${time}`;
}

function stopLine(stop: Stop, index: number, when: (at: number | null) => string): string {
  return `${index + 1}. ${stop.name} (arrive ${when(stop.arriveAt)}, leave ${when(stop.departAt)})`;
}

/** Replace every member's name (also inside trip or stop names, questions and earlier replies) with their alias. */
export function hideNames(text: string, bundle: Pick<TripBundle, "members">): string {
  return bundle.members.reduce((out, member, i) => {
    if (member.name.trim().length < 2) return out;
    return out.replace(new RegExp(`\\b${escapeRegExp(member.name.trim())}\\b`, "gi"), "Traveler " + (i + 1));
  }, text);
}

/**
 * A compact, live summary of the trip for the AI assistant. Every number comes from the trip's own analysis;
 * people's names, emails and ids never leave the browser: they become "Traveler 1", "Traveler 2"…
 */
export function chatFacts(
  bundle: TripBundle,
  analysis: TripAnalysis,
  meUid: string,
  now = Date.now(),
): ChatFacts {
  const { trip } = bundle;
  const money = (amount: number) => formatMoney(amount, trip.currency);
  const aliasOf = new Map(bundle.members.map((m, i) => [m.uid, "Traveler " + (i + 1)]));
  const alias = (uid: string) => aliasOf.get(uid) ?? "A traveler";
  const when = (at: number | null) => (at === null ? "time not set" : formatWhen(at, trip.timeZone));
  const stops = orderStops(bundle.stops);
  const next = stops.find((s) => s.arriveAt !== null && s.arriveAt > now);
  const budget = (value: number | null) => (value === null ? "" : " of " + money(value) + " budget");

  const lines = [
    `Trip: ${trip.name}, ${trip.origin} to ${trip.destination}, ${trip.startDate} to ${trip.endDate}.`,
    `Currency: ${trip.currency}. Status: ${trip.status}. Time zone: ${trip.timeZone}. Now: ${when(now)}.`,
    `Group: ${bundle.members.length} travelers. The person asking is ${alias(meUid)}.`,
    `Stops in order: ${listOr(
      stops.map((s, i) => stopLine(s, i, when)),
      "none yet",
    )}.`,
    next ? `Next stop: ${next.name}, arriving ${when(next.arriveAt)}.` : "No upcoming arrivals.",
    `Legs: ${listOr(legsOf(stops).map(legLine), "none")}.`,
    `Total spent: ${money(analysis.total)} across ${analysis.expenseCount} expenses.`,
    `By category: ${listOr(
      analysis.byCategory
        .filter((c) => c.total > 0 || c.budget !== null)
        .map((c) => CATEGORY_LABEL[c.category] + " " + money(c.total) + budget(c.budget)),
      "nothing yet",
    )}.`,
    `By stop: ${listOr(
      analysis.byStop.map((s) => s.name + " " + money(s.total)),
      "nothing yet",
    )}.`,
    `Per traveler: ${listOr(
      analysis.people.map((p) => `${alias(p.uid)} paid ${money(p.paid)}, share ${money(p.consumed)}`),
      "no one",
    )}.`,
    `To settle up: ${listOr(
      analysis.settlement.map((t) => `${alias(t.from)} pays ${alias(t.to)} ${money(t.amount)}`),
      "everyone is settled",
    )}.`,
  ];
  return {
    text: hideNames(lines.join("\n"), bundle).slice(0, FACTS_MAX),
    aliases: bundle.members.map((m, i) => ["Traveler " + (i + 1), m.name]),
  };
}

/** Put real names back into the assistant's reply. Longest alias first, so "Traveler 1" never eats "Traveler 12". */
export function restoreNames(text: string, aliases: ChatFacts["aliases"]): string {
  return [...aliases]
    .sort((a, b) => b[0].length - a[0].length || b[0].localeCompare(a[0]))
    .reduce((out, [alias, name]) => out.replaceAll(alias, name), text);
}
