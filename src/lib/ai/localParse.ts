import type { Category } from "@/lib/domain/types";

export interface ParseContext {
  members: Array<{ uid: string; name: string }>;
  stops: Array<{ id: string; name: string }>;
  meUid: string;
}

export interface ParsedExpense {
  title: string | null;
  amount: number | null;
  paidBy: string | null;
  participants: string[] | null;
  category: Category | null;
  stopId: string | null;
}

const CATEGORY_WORDS: Array<[Category, RegExp]> = [
  ["stay", /\b(hotel|hostel|stay|room|airbnb|homestay|resort|booking)\b/i],
  ["food", /\b(dinner|lunch|breakfast|food|snacks?|chai|tea|coffee|meal|restaurant|drinks?|thali)\b/i],
  [
    "transport",
    /\b(cab|taxi|uber|ola|auto|bus|train|flight|fuel|petrol|diesel|scooter|bike|rental|toll|parking|metro|ticket to)\b/i,
  ],
  ["activities", /\b(tickets?|entry|safari|ride|tour|museum|fort|boat|show|guide|activity)\b/i],
  ["shopping", /\b(shopping|bought|souvenirs?|clothes|bangles|gifts?)\b/i],
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const mentions = (text: string, name: string) =>
  new RegExp(`(^|[^\\p{L}])/?${escape(name)}([^\\p{L}]|$)`, "iu").test(text);

const TITLE_STOP = new Set(["in", "at", "on", "split", "between", "among", "with"]);
const EVERYONE = /\b(split|between|among|for)\s+(all|everyone|everybody|the group)\b/i;

/** First number in the text, in paise. "2,400", "2400.50" and "2.4k" all work. */
export function amountIn(text: string): number | null {
  const m = /(\d[\d,]*)(?:\.(\d{1,2}))?(\s?k\b)?/i.exec(text);
  if (!m) return null;
  const units = Number((m[1] ?? "").replace(/,/g, ""));
  if (!Number.isFinite(units)) return null;
  const paise = Number((m[2] ?? "").padEnd(2, "0"));
  return m[3] ? Math.round((units * 100 + paise) * 1000) : units * 100 + paise;
}

function payerIn(text: string, ctx: ParseContext): string | null {
  const name = /\b(\p{L}+)\s(?:paid|spent|covered|bought)\b/iu.exec(text)?.[1];
  if (!name) return null;
  if (/^(i|me)$/i.test(name)) return ctx.meUid;
  return ctx.members.find((m) => m.name.toLowerCase() === name.toLowerCase())?.uid ?? null;
}

function participantsIn(text: string, ctx: ParseContext, payer: string | null): string[] | null {
  if (EVERYONE.test(text)) return ctx.members.map((m) => m.uid);
  const m = /\b(between|among|with)\b(.+)$/i.exec(text);
  const between = m?.[2];
  if (!between) return null;
  const list = ctx.members.filter((x) => mentions(between, x.name)).map((x) => x.uid);
  if (/\b(me|us|myself)\b/i.test(between)) list.push(ctx.meUid);
  // "A paid, split with B" means A and B share it; "between B and C" names everyone.
  if (payer && /^with$/i.test(m?.[1] ?? "") && list.length) list.unshift(payer);
  return list.length ? [...new Set(list)] : null;
}

/** "… for dinner in Jaipur" → "Dinner". Stops at the first linking word. */
function titleIn(text: string): string | null {
  const m = /\bfor\s(\p{L}[\p{L} ]{1,39})/iu.exec(text);
  if (!m?.[1]) return null;
  const words: string[] = [];
  for (const w of m[1].split(" ").filter(Boolean)) {
    if (TITLE_STOP.has(w.toLowerCase())) break;
    words.push(w);
  }
  const first = words[0]?.toLowerCase();
  if (!first || first === "all" || first === "everyone") return null;
  const title = words.join(" ");
  return title[0]!.toUpperCase() + title.slice(1);
}

/**
 * Offline, deterministic reading of "Riya paid 2400 for dinner in Jaipur, split all".
 * Used when the AI model is unavailable, and to double-check names the model returns.
 * It only fills in a draft; the person confirms it in the normal form.
 */
export function localParse(text: string, ctx: ParseContext): ParsedExpense {
  const paidBy = payerIn(text, ctx);
  return {
    title: titleIn(text),
    amount: amountIn(text),
    paidBy,
    participants: participantsIn(text, ctx, paidBy),
    category: CATEGORY_WORDS.find(([, re]) => re.test(text))?.[0] ?? null,
    stopId: ctx.stops.find((s) => mentions(text, s.name))?.id ?? null,
  };
}
