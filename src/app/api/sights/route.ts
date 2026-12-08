import { NextResponse } from "next/server";
import { z } from "zod";
import { enforceRateLimit, limiters, validationError } from "@/lib/security/http";
import { errorMessage, logWarn } from "@/lib/log";
import { parseSights, type Sight } from "@/lib/places/sights";

const query = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  name: z.string().trim().min(1).max(80),
});

type Result = { sights: Sight[] };
const DAY = 86_400_000;
const cache = new Map<string, { at: number; data: Result }>();
const WIKI = "https://en.wikipedia.org/w/api.php";
const HEADERS = { "User-Agent": "TripSplit/1.0 (trip planner route map)" };

async function wiki(params: Record<string, string>): Promise<unknown> {
  const qs = new URLSearchParams({ action: "query", format: "json", formatversion: "2", ...params });
  const res = await fetch(`${WIKI}?${qs}`, { headers: HEADERS, signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`Wikipedia ${res.status}`);
  return res.json();
}

/**
 * Real sights around one stop (Wikipedia GeoSearch: free, no key). Fetched here so the browser talks only to us;
 * coordinates are rounded to about 1 km before they leave the server, and answers are cached for a day.
 */
export async function GET(req: Request) {
  const limited = enforceRateLimit(limiters.sights, req);
  if (limited) return limited;
  const sp = new URL(req.url).searchParams;
  const parsed = query.safeParse({ lat: sp.get("lat"), lon: sp.get("lon"), name: sp.get("name") });
  if (!parsed.success) return validationError(parsed.error);
  const lat = Math.round(parsed.data.lat * 100) / 100;
  const lon = Math.round(parsed.data.lon * 100) / 100;
  const name = parsed.data.name;
  const key = `${lat},${lon},${name.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < DAY) return NextResponse.json(hit.data);
  try {
    const near = await wiki({
      generator: "geosearch",
      ggscoord: `${lat}|${lon}`,
      ggsradius: "10000",
      ggslimit: "120",
      prop: "description|coordinates",
      colimit: "max",
    });
    const data: Result = { sights: parseSights(near, { lat, lon }) };
    if (cache.size > 300) cache.clear();
    cache.set(key, { at: Date.now(), data });
    return NextResponse.json(data, { headers: { "Cache-Control": "public, max-age=86400" } });
  } catch (err) {
    logWarn("sights", errorMessage(err));
    return NextResponse.json({ sights: [] } satisfies Result);
  }
}
