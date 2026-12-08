import { z } from "zod";
import { haversineKm } from "@/lib/engine/route";

/**
 * Real places to see around a stop, from Wikipedia (free, no key; text CC BY-SA, credited on the card).
 * Pure parsing and ranking here;
 * the network call lives in /api/sights.
 */
export type SightKind = "fort" | "temple" | "museum" | "nature" | "market" | "landmark";

export interface Sight {
  id: number;
  name: string;
  about: string;
  lat: number;
  lon: number;
  url: string;
  kind: SightKind;
  km: number;
}

const page = z.object({
  pageid: z.number(),
  title: z.string(),
  description: z.string().optional(),
  coordinates: z.array(z.object({ lat: z.number(), lon: z.number() })).optional(),
});
export const wikiResponse = z.object({
  query: z.object({ pages: z.array(page).default([]) }).optional(),
});

/** What tourists come for, matched against the page's short description and title. */
const KIND_WORDS: [SightKind, RegExp][] = [
  ["fort", /\b(fort|palace|mahal|haveli|citadel|castle)\b/i],
  [
    "temple",
    /\b(temple|mandir|mosque|masjid|church|cathedral|gurdwara|dargah|shrine|monastery|stupa|tomb)\b/i,
  ],
  ["museum", /\b(museum|gallery|observatory|memorial|monument)\b/i],
  ["nature", /\b(lake|garden|park|beach|waterfall|hill|ghat|stepwell|baori|sanctuary|zoo)\b/i],
  ["market", /\b(market|bazaar|bazar)\b/i],
  ["landmark", /\b(gate|tower|landmark|square|heritage|world heritage)\b/i],
];

/** Pages that are near but are not things to visit. */
const NOT_A_SIGHT = [
  /\b(constituency|school|college|university|institute|hospital|station|airport)\b/i,
  /\b(village|district|tehsil|neighbourhood|locality|suburb|ward)\b/i,
  /\b(stadium|cricket|hotel|cinema|agency|company|club|bank|office|road|highway)\b/i,
];

export function kindOf(text: string): SightKind | null {
  if (NOT_A_SIGHT.some((re) => re.test(text))) return null;
  for (const [kind, re] of KIND_WORDS) if (re.test(text)) return kind;
  return null;
}

/** Keep pages that are sights and have coordinates; nearest first, at most `limit`. */
export function parseSights(raw: unknown, at: { lat: number; lon: number }, limit = 8): Sight[] {
  const pages = wikiResponse.parse(raw).query?.pages ?? [];
  const out: Sight[] = [];
  for (const p of pages) {
    const pos = p.coordinates?.[0];
    const kind = kindOf(`${p.description ?? ""} ${p.title}`);
    if (!pos || !kind) continue;
    out.push({
      id: p.pageid,
      name: p.title.replace(/,\s.*$/, ""),
      about: p.description ?? "",
      lat: pos.lat,
      lon: pos.lon,
      url: `https://en.wikipedia.org/?curid=${p.pageid}`,
      kind,
      km: Math.round(haversineKm(at.lat, at.lon, pos.lat, pos.lon) * 10) / 10,
    });
  }
  return out.sort((a, b) => a.km - b.km).slice(0, limit);
}

/** Walking time at about 4.5 km/h, rounded, for the sight card. */
export const walkMinutes = (km: number): number => Math.max(1, Math.round((km / 4.5) * 60));
