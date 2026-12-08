import { NextResponse } from "next/server";
import { z } from "zod";
import { CURRENCIES } from "@/lib/domain/types";
import { enforceRateLimit, jsonError, limiters, validationError } from "@/lib/security/http";
import { errorMessage, logWarn } from "@/lib/log";

const query = z.object({ from: z.enum(CURRENCIES), to: z.enum(CURRENCIES) });
const cache = new Map<string, { rate: number; at: number }>();
const TTL = 6 * 3600_000;

async function fetchRate(from: string, to: string): Promise<number | null> {
  for (const base of ["https://api.frankfurter.dev/v1", "https://api.frankfurter.app"]) {
    try {
      const res = await fetch(`${base}/latest?from=${from}&to=${to}`, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) continue;
      const data = z.object({ rates: z.record(z.string(), z.number().positive()) }).parse(await res.json());
      const rate = data.rates[to];
      if (rate) return rate;
    } catch (err) {
      logWarn("fx", errorMessage(err));
    }
  }
  return null;
}

/** Today's reference rate (European Central Bank, via Frankfurter). Typing a rate by hand always works too. */
export async function GET(req: Request) {
  const limited = enforceRateLimit(limiters.fx, req);
  if (limited) return limited;
  const url = new URL(req.url);
  const parsed = query.safeParse({ from: url.searchParams.get("from"), to: url.searchParams.get("to") });
  if (!parsed.success) return validationError(parsed.error);
  const { from, to } = parsed.data;
  if (from === to) return NextResponse.json({ rate: 1, source: "same" });
  const key = `${from}-${to}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return NextResponse.json({ rate: hit.rate, source: "cache" });
  const rate = await fetchRate(from, to);
  if (!rate) return jsonError(503, "No published rate for this pair right now. Type the rate instead.");
  cache.set(key, { rate, at: Date.now() });
  return NextResponse.json({ rate, source: "ecb" }, { headers: { "Cache-Control": "public, max-age=3600" } });
}
