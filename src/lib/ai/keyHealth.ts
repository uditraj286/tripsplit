/**
 * Which AI key and model to use right now (ADR-0020, ADR-0022). A key that just failed is skipped for a while so the next request
 * goes straight to a healthy key instead of waiting on a broken one:
 * - out of quota (429): for as long as the provider asks ("try again in 4m55s"), else the times below. The
 *   web-search allowance and the plain allowance are tracked apart, because a key can
 *   run out of search while plain calls still work; search is skipped for 60 minutes, plain calls for 2 minutes;
 * - overloaded (503), timed out or a network error: skipped for 30 seconds;
 * - rejected key (400/401/403 "API key"): skipped for 6 hours.
 * State is in memory per server instance; it resets on deploy, which is fine for a cooldown.
 */
const QUOTA_SEARCH_MS = 60 * 60_000;
const QUOTA_PLAIN_MS = 2 * 60_000;
const BUSY_MS = 30_000;
const BAD_KEY_MS = 6 * 3_600_000;

/** `searchQuota`: the search pause came from running out of the web-search allowance. */
type Health = { plainUntil: number; searchUntil: number; searchQuota: boolean };
const health = new Map<string, Health>();

export type Failure = "quota" | "busy" | "bad-key";

export function failureOf(message: string): Failure {
  if (/\b429\b|RESOURCE_EXHAUSTED|quota/i.test(message)) return "quota";
  if (/API[_ ]?key|\b40[13]\b|PERMISSION_DENIED|UNAUTHENTICATED/i.test(message)) return "bad-key";
  return "busy";
}

/**
 * How long the provider asked us to wait ("Please try again in 4m55.9s"), in ms, or null when it didn't say.
 * Groq's daily allowance is a rolling window, so this is usually minutes, not the rest of the day.
 */
export function retryAfterMs(message: string): number | null {
  const m = /try again in (?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?/i.exec(message);
  if (!m || !(m[1] || m[2] || m[3])) return null;
  const ms = (Number(m[1] ?? 0) * 3_600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)) * 1_000;
  return Math.max(10_000, Math.ceil(ms));
}

/** Remember that this key just failed, so the next call skips it for a while. */
export function noteFailure(name: string, message: string, search: boolean, now = Date.now()): Failure {
  const h = health.get(name) ?? { plainUntil: 0, searchUntil: 0, searchQuota: false };
  const kind = failureOf(message);
  const asked = kind === "quota" ? retryAfterMs(message) : null;
  if (kind === "bad-key") {
    h.plainUntil = now + BAD_KEY_MS;
    h.searchUntil = now + BAD_KEY_MS;
  } else if (kind === "quota" && search) {
    h.searchUntil = now + (asked ?? QUOTA_SEARCH_MS);
    h.searchQuota = true;
  } else {
    const until = now + (kind === "quota" ? (asked ?? QUOTA_PLAIN_MS) : BUSY_MS);
    h.plainUntil = until;
    if (until > h.searchUntil) {
      h.searchUntil = until;
      h.searchQuota = false;
    }
  }
  health.set(name, h);
  return kind;
}

/** A key that answered is healthy again at once. */
export const noteSuccess = (name: string, search: boolean) => {
  const h = health.get(name);
  if (!h) return;
  if (search) {
    h.searchUntil = 0;
    h.searchQuota = false;
  }
  h.plainUntil = 0;
};

const ready = (name: string, search: boolean, now: number) => {
  const h = health.get(name);
  return !h || now >= (search ? h.searchUntil : h.plainUntil);
};

/** Only the keys that are healthy now, in their configured order. Used where a failed call costs a quota. */
export function usable<K extends { name: string }>(
  keys: readonly K[],
  search: boolean,
  now = Date.now(),
): K[] {
  return keys.filter((k) => ready(k.name, search, now));
}

/**
 * Every key, healthy ones first: a key that just failed is tried last instead of first, but never dropped, so a
 * single-key setup still gets its model fallbacks.
 */
export function inOrder<K extends { name: string }>(
  keys: readonly K[],
  search: boolean,
  now = Date.now(),
): K[] {
  const good = usable(keys, search, now);
  return [...good, ...keys.filter((k) => !good.includes(k))];
}

/** For tests. */
export const resetKeyHealth = () => health.clear();
