import { NextResponse } from "next/server";
import { z } from "zod";
import { enforceRateLimit, limiters, validationError } from "@/lib/security/http";
import { errorMessage, logWarn } from "@/lib/log";

const query = z.object({ q: z.string().trim().min(2).max(80) });
const placeSchema = z.array(
  z.object({
    name: z.string(),
    latitude: z.number(),
    longitude: z.number(),
    admin1: z.string().optional(),
    country: z.string().optional(),
  }),
);
const cache = new Map<string, { at: number; data: unknown }>();

/** Place search for stops (Open-Meteo geocoding: free, no key). Server-side so the browser talks only to us. */
export async function GET(req: Request) {
  const limited = enforceRateLimit(limiters.geo, req);
  if (limited) return limited;
  const parsed = query.safeParse({ q: new URL(req.url).searchParams.get("q") });
  if (!parsed.success) return validationError(parsed.error);
  const key = parsed.data.q.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 86_400_000) return NextResponse.json(hit.data);
  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&format=json&name=${encodeURIComponent(parsed.data.q)}`,
      { signal: AbortSignal.timeout(5000) },
    );
    const json = z.object({ results: placeSchema.optional() }).parse(await res.json());
    const data = {
      places: (json.results ?? []).map((p) => ({
        name: p.name,
        label: [p.name, p.admin1, p.country].filter(Boolean).join(", "),
        lat: p.latitude,
        lon: p.longitude,
      })),
    };
    if (cache.size > 500) cache.clear();
    cache.set(key, { at: Date.now(), data });
    return NextResponse.json(data, { headers: { "Cache-Control": "public, max-age=86400" } });
  } catch (err) {
    logWarn("geocode", errorMessage(err));
    return NextResponse.json({ places: [] });
  }
}
