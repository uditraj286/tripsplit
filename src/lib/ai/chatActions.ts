import type { Category, Transfer, TripBundle } from "@/lib/domain/types";
import type { TripAnalysis } from "@/lib/engine/analysis";
import { explainShares, suggestFixes, type Fix, type Reason } from "@/lib/engine/fairness";
import { defaultParticipants } from "@/lib/engine/eligibility";
import { formatMoney } from "@/lib/engine/money";
import { CATEGORY_LABEL } from "@/lib/labels";
import { amountIn, localParse, mentions } from "@/lib/ai/localParse";
import { legsOf, orderStops } from "@/lib/engine/route";
import { dayKey } from "@/lib/engine/time";
import { legFareOf } from "@/lib/engine/legFare";
import { sourcesFor } from "@/lib/booking";
import { MODE_NOUN } from "@/lib/engine/fares";

/**
 * Managing the trip from the chat (ADR-0019). Commands are read on the device with plain rules, never by a model,
 * and nothing is saved until the person taps the button on the reply: the chat proposes, the person confirms, and
 * the same checked actions as the rest of the app do the writing.
 */
export type ChatAction =
  | {
      kind: "add-expense";
      label: string;
      expense: {
        title: string;
        amount: number;
        paidBy: string;
        participants: string[];
        category: Category;
        stopId: string | null;
      };
    }
  | { kind: "payment"; label: string; transfer: Transfer }
  | { kind: "include"; label: string; expenseId: string; uids: string[] }
  | { kind: "add-person"; label: string; name: string }
  | { kind: "delete-expense"; label: string; expenseId: string };
/** Search live fares for this one leg only (ADR-0018): the same cached, rate-guarded search as the tracker. */

export interface ActionReply {
  text: string;
  link?: "balances" | "expenses" | "route" | "settle";
  actions: ChatAction[];
}

type Ctx = { b: TripBundle; analysis: TripAnalysis; meUid: string; now: number };

const nameOf = (b: TripBundle, uid: string) => b.members.find((m) => m.uid === uid)?.name ?? "Traveler";
const listNames = (b: TripBundle, uids: readonly string[]) => {
  const names = uids.map((u) => nameOf(b, u));
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
};
const moneyIn = (b: TripBundle) => (v: number) => formatMoney(v, b.trip.currency);
const pct = (bp: number) => `${Math.round(bp / 100)}%`;

/** "Aman", "me", "I" → a member id. */
function who(b: TripBundle, word: string, meUid: string): string | null {
  if (/^(i|me|myself)$/i.test(word)) return meUid;
  return b.members.find((m) => m.name.toLowerCase() === word.toLowerCase())?.uid ?? null;
}

/* ---------- Commands ---------- */

const PAY_VERBS = new Set(["paid", "sent", "gave", "transferred", "returned", "upid", "upi'd"]);
const SETTLE_ALL = /^(?:settle(?: up| everything| all)?|mark (?:everyone|everything|all) (?:as )?settled)\b/i;
const ADD_PERSON = /^add (\p{L}[\p{L} ]{0,38}?) to (?:the )?(?:trip|group)\b/iu;
const INCLUDE = /^(?:include|add) (\p{L}[\p{L} ,]{0,60}?) (?:in|to|into) (?:the )?(.{2,80}?)(?: expense)?$/iu;
const DELETE_LAST = /^(?:delete|remove|undo)\b.*\b(?:last|latest|previous)\b.*\bexpense\b/i;
const ADD_VERB = /^(?:add|log|record|new expense)\b/i;
const SOMEONE_PAID = /^\p{L}+ (?:paid|spent|covered|bought) \D{0,4}\d/iu;
const wordsOf = (q: string) =>
  new Set(
    q
      .toLowerCase()
      .split(/[^\p{L}%]+/u)
      .filter(Boolean),
  );

/** "Aman paid Udit 2220", "record I sent Riya ₹500". */
function paymentCommand(q: string, { b, meUid }: Ctx): ActionReply | null {
  const tokens = q.split(/\s+/);
  if (/^(record|log|mark)$/i.test(tokens[0] ?? "")) tokens.shift();
  const [payer = "", verb = "", payee = "", ...rest] = tokens;
  if (!PAY_VERBS.has(verb.toLowerCase())) return null;
  const from = who(b, payer, meUid);
  const to = who(b, payee, meUid);
  const amount = amountIn(rest.join(" "));
  if (!from || !to || from === to || !amount) return null;
  const money = moneyIn(b);
  const label = `Record ${nameOf(b, from)} paying ${nameOf(b, to)} ${money(amount)}`;
  return {
    text: `Ready to record a settle-up payment: ${nameOf(b, from)} paid ${nameOf(b, to)} ${money(amount)}. Balances update for everyone once you confirm.`,
    link: "settle",
    actions: [{ kind: "payment", label, transfer: { from, to, amount } }],
  };
}

function settleAllCommand(q: string, { b, analysis }: Ctx): ActionReply | null {
  if (!SETTLE_ALL.test(q)) return null;
  const money = moneyIn(b);
  if (analysis.settlement.length === 0)
    return { text: "Everyone is already settled up. Nothing to record.", link: "settle", actions: [] };
  const actions: ChatAction[] = analysis.settlement.map((t) => ({
    kind: "payment",
    label: `${nameOf(b, t.from)} paid ${nameOf(b, t.to)} ${money(t.amount)}`,
    transfer: t,
  }));
  const lines = analysis.settlement.map(
    (t) => `- ${nameOf(b, t.from)} pays ${nameOf(b, t.to)}: ${money(t.amount)}`,
  );
  return {
    text: [
      "The fewest payments that settle everyone:",
      ...lines,
      "",
      "Tap each payment once it has really been made.",
    ].join("\n"),
    link: "settle",
    actions,
  };
}

function addPersonCommand(q: string, { b }: Ctx): ActionReply | null {
  const name = ADD_PERSON.exec(q)?.[1]?.trim();
  if (!name || /\d/.test(q)) return null;
  if (b.members.some((m) => m.name.toLowerCase() === name.toLowerCase()))
    return { text: `${name} is already on this trip.`, link: "balances", actions: [] };
  const clean = name.charAt(0).toUpperCase() + name.slice(1);
  return {
    text: `Ready to add ${clean} to the trip from now. They share only the expenses from now on, unless you add them to earlier ones.`,
    link: "balances",
    actions: [{ kind: "add-person", label: `Add ${clean} to the trip`, name: clean }],
  };
}

function includeCommand(q: string, { b, meUid }: Ctx): ActionReply | null {
  const m = INCLUDE.exec(q);
  if (!m) return null;
  const uids = (m[1] ?? "")
    .split(/,| and /)
    .map((w) => who(b, w.trim(), meUid))
    .filter((u): u is string => u !== null);
  const target = (m[2] ?? "").toLowerCase();
  const e = [...b.expenses].reverse().find((x) => x.title.toLowerCase() === target);
  if (!e || uids.length === 0) return null;
  const add = uids.filter((u) => !e.split.participants.includes(u));
  if (e.split.type !== "equal")
    return {
      text: `“${e.title}” isn’t split evenly. Open it under Expenses to change who pays what.`,
      link: "expenses",
      actions: [],
    };
  if (add.length === 0)
    return { text: `${listNames(b, uids)} already share “${e.title}”.`, link: "expenses", actions: [] };
  const each = moneyIn(b)(Math.round(e.baseAmount / (e.split.participants.length + add.length)));
  return {
    text: `Ready to add ${listNames(b, add)} to “${e.title}”. Everyone on it would then pay ${each}.`,
    link: "expenses",
    actions: [
      { kind: "include", label: `Add ${listNames(b, add)} to “${e.title}”`, expenseId: e.id, uids: add },
    ],
  };
}

function deleteLastCommand(q: string, { b }: Ctx): ActionReply | null {
  if (!DELETE_LAST.test(q)) return null;
  const last = [...b.expenses].sort((a, c) => c.createdAt - a.createdAt)[0];
  if (!last) return { text: "There are no expenses to delete.", link: "expenses", actions: [] };
  const money = moneyIn(b);
  return {
    text: `The latest expense is “${last.title}”, ${money(last.baseAmount)} paid by ${nameOf(b, last.paidBy)}. Delete it?`,
    link: "expenses",
    actions: [{ kind: "delete-expense", label: `Delete “${last.title}”`, expenseId: last.id }],
  };
}

function addExpenseCommand(q: string, { b, meUid, now }: Ctx): ActionReply | null {
  if (!(ADD_VERB.test(q) || SOMEONE_PAID.test(q)) || q.endsWith("?")) return null;
  const parsed = localParse(q, {
    members: b.members.map((m) => ({ uid: m.uid, name: m.name })),
    stops: b.stops.map((s) => ({ id: s.id, name: s.name })),
    meUid,
  });
  if (!parsed.amount) return null;
  const paidBy = parsed.paidBy ?? meUid;
  const participants = parsed.participants ?? defaultParticipants(b.members, now);
  if (participants.length === 0) return null;
  const category = parsed.category ?? "other";
  const title = parsed.title ?? CATEGORY_LABEL[category];
  const money = moneyIn(b);
  const each = money(Math.round(parsed.amount / participants.length));
  return {
    text: [
      `Ready to add “${title}”:`,
      `- Amount: ${money(parsed.amount)}`,
      `- Paid by: ${nameOf(b, paidBy)}`,
      `- Split equally: ${listNames(b, participants)} (${each} each)`,
      `- Category: ${CATEGORY_LABEL[category]}`,
      "",
      "Tip: say “split between Aman and me” or “Riya paid” to change it before you confirm.",
    ].join("\n"),
    link: "expenses",
    actions: [
      {
        kind: "add-expense",
        label: `Add ${title} · ${money(parsed.amount)}`,
        expense: { title, amount: parsed.amount, paidBy, participants, category, stopId: parsed.stopId },
      },
    ],
  };
}

const COMMANDS = [
  paymentCommand,
  settleAllCommand,
  addPersonCommand,
  includeCommand,
  deleteLastCommand,
  addExpenseCommand,
];

/** A trip change asked for in the chat, ready for the person to confirm; null if the text isn't a command. */
export function commandReply(question: string, ctx: Ctx): ActionReply | null {
  let q = question.trim();
  while (q.endsWith(".") || q.endsWith("!")) q = q.slice(0, -1);
  for (const command of COMMANDS) {
    const reply = command(q, ctx);
    if (reply) return reply;
  }
  return null;
}

/* ---------- Fair shares ---------- */

const FAIR_WHY = /\b(percent|percentage|%|share|shares|more than|less than|higher|lower|uneven|unfair)\b/i;
const FIX_WORDS = new Set(
  "fix equal equally equalise equalize even fair fairer recommend recommendation suggest suggestion".split(
    " ",
  ),
);
const MONEY_WORDS = new Set(
  "share shares split money balance balances owe paid pay spend spending spent percent % cost".split(" "),
);
const has = (words: Set<string>, list: Set<string>) => [...words].some((w) => list.has(w));

export function isFairnessQuestion(q: string): boolean {
  const words = wordsOf(q);
  if (/\b(why|how come|explain)\b/i.test(q) && FAIR_WHY.test(q)) return true;
  return has(words, FIX_WORDS) && has(words, MONEY_WORDS);
}

const REASON: Record<Reason, (name: string) => string> = {
  "left-out": (name) => `${name} was left out of an even split while on the trip`,
  "not-there": (name) => `${name} wasn’t on the trip then`,
  uneven: () => "split unevenly",
  "fewer-people": () => "shared by fewer people",
};

function fixLine(b: TripBundle, fix: Fix): { line: string; action?: ChatAction } {
  const money = moneyIn(b);
  switch (fix.kind) {
    case "include": {
      const names = listNames(b, fix.uids);
      return {
        line: `- Add ${names} to “${fix.title}”: they were on the trip but left out of the even split`,
        action: {
          kind: "include",
          label: `Add ${names} to “${fix.title}”`,
          expenseId: fix.expenseId,
          uids: fix.uids,
        },
      };
    }
    case "settle": {
      const { from, to, amount } = fix.transfer;
      return {
        line: `- ${nameOf(b, from)} pays ${nameOf(b, to)}: ${money(amount)} squares everything`,
        action: {
          kind: "payment",
          label: `${nameOf(b, from)} paid ${nameOf(b, to)} ${money(amount)}`,
          transfer: fix.transfer,
        },
      };
    }
    case "pay-next":
      return {
        line: `- Or ${nameOf(b, fix.uid)} pays for the next ${money(fix.amount)} of shared costs instead of a transfer`,
      };
  }
}

/** Why one person's share or spending is bigger, in words tied to the actual expenses, and how to even it out. */
export function fairnessReply(question: string, { b, analysis }: Ctx): ActionReply {
  const money = moneyIn(b);
  if (analysis.total === 0)
    return { text: "No expenses yet, so everyone’s share is zero.", link: "expenses", actions: [] };
  const { equal, people } = explainShares(b, analysis);
  const mentioned = people.find((p) => mentions(question, nameOf(b, p.uid)));
  const focus = mentioned ?? [...people].sort((a, c) => Math.abs(c.gap) - Math.abs(a.gap))[0];
  const rows = people.map(
    (p) =>
      `- ${nameOf(b, p.uid)}: paid ${money(p.paid)} (${pct(p.paidBp)}), used ${money(p.share)} (${pct(p.shareBp)})`,
  );
  const lines = [
    "“Paid” is the money someone put down; “share” is what they used. Percentages of spending show who paid, not who owes.",
    "",
    `Paid and share (an even split would be ${money(equal)} each):`,
    ...rows,
  ];
  if (focus && focus.drivers.length) {
    const name = nameOf(b, focus.uid);
    lines.push("", `What moves ${name}’s share:`);
    for (const d of focus.drivers.slice(0, 3)) {
      const sign = d.effect > 0 ? "+" : "−";
      lines.push(`- ${d.title}: ${sign}${money(Math.abs(d.effect))}, ${REASON[d.reason](name)}`);
    }
  }
  const fixes = suggestFixes(b, analysis).map((f) => fixLine(b, f));
  if (fixes.length) lines.push("", "To even it out:", ...fixes.map((f) => f.line));
  else lines.push("", "Tip: everyone is settled up and every even split includes the people who were there.");
  return {
    text: lines.join("\n"),
    link: "balances",
    actions: fixes.flatMap((f) => (f.action ? [f.action] : [])),
  };
}

const short = (name: string) => name.split(",")[0]?.trim() ?? name;

/**
 * "Live prices…" in the chat. Live fare search is off (ADR-0022), so this answers on the device with our estimate
 * for each leg still ahead and the sites to check it on. No AI call, no web search.
 */
export function fareReply(question: string, b: TripBundle, now: number): ActionReply {
  const { timeZone, currency } = b.trip;
  const today = dayKey(now, timeZone);
  const money = moneyIn(b);
  const legs = legsOf(orderStops(b.stops))
    .filter((l) => l.mode !== "walk")
    .map((l) => legFareOf(l, b.members, currency, timeZone))
    .filter((l) => !l.date || l.date >= today);
  if (legs.length === 0) {
    return {
      text: "Every leg of this trip is behind you, so there are no fares to check. The Route page keeps what each leg cost.",
      link: "route",
      actions: [],
    };
  }
  const named = legs.filter((l) => mentions(question, short(l.from)) && mentions(question, short(l.to)));
  const pick = named.length > 0 ? named.slice(0, 1) : legs.slice(0, 4);
  const lines = pick.map((l) => {
    const sites = sourcesFor(l.mode, l.from, l.to, l.date)
      .map((x) => x.label)
      .filter((x) => !/maps/i.test(x))
      .slice(0, 3)
      .join(", ");
    const each = l.estimate ? `about ${money(l.estimate)} each` : "no estimate";
    const where = sites ? `. Check on ${sites}` : "";
    return `- ${short(l.from)} → ${short(l.to)}, ${MODE_NOUN[l.mode].toLowerCase()}: ${each}${where}`;
  });
  return {
    text: [
      "Our estimates for the legs ahead (not live prices):",
      ...lines,
      "Open a leg's price tracker on the Route page to book, and log the fare you see so the whole group can track it.",
    ].join("\n"),
    link: "route",
    actions: [],
  };
}
