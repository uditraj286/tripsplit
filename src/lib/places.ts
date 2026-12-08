import type { TravelMode } from "@/lib/domain/types";
import { haversineKm, MODE_FACTS } from "@/lib/engine/route";

/** City centres for places people often start or end an Indian trip in, so a new trip lands on the map at once. */
export const KNOWN_PLACES = {
  delhi: { name: "Delhi", lat: 28.6139, lon: 77.209 },
  jaipur: { name: "Jaipur", lat: 26.9124, lon: 75.7873 },
  ajmer: { name: "Ajmer", lat: 26.4499, lon: 74.6399 },
  pushkar: { name: "Pushkar", lat: 26.4897, lon: 74.5511 },
  udaipur: { name: "Udaipur", lat: 24.5854, lon: 73.7125 },
  jodhpur: { name: "Jodhpur", lat: 26.2389, lon: 73.0243 },
  jaisalmer: { name: "Jaisalmer", lat: 26.9157, lon: 70.9083 },
  agra: { name: "Agra", lat: 27.1767, lon: 78.0081 },
  mumbai: { name: "Mumbai", lat: 19.076, lon: 72.8777 },
  goa: { name: "Goa", lat: 15.4909, lon: 73.8278 },
  bengaluru: { name: "Bengaluru", lat: 12.9716, lon: 77.5946 },
  chennai: { name: "Chennai", lat: 13.0827, lon: 80.2707 },
  kolkata: { name: "Kolkata", lat: 22.5726, lon: 88.3639 },
  patna: { name: "Patna", lat: 25.5941, lon: 85.1376 },
  varanasi: { name: "Varanasi", lat: 25.3176, lon: 82.9739 },
  rishikesh: { name: "Rishikesh", lat: 30.0869, lon: 78.2676 },
  shimla: { name: "Shimla", lat: 31.1048, lon: 77.1734 },
  manali: { name: "Manali", lat: 32.2432, lon: 77.1892 },
} as const;

export type KnownPlace = (typeof KNOWN_PLACES)[keyof typeof KNOWN_PLACES];

const ALIASES: Record<string, keyof typeof KNOWN_PLACES> = {
  "new delhi": "delhi",
  bangalore: "bengaluru",
  bombay: "mumbai",
  calcutta: "kolkata",
  madras: "chennai",
  banaras: "varanasi",
  panaji: "goa",
};

/** "New Delhi", "jaipur, rajasthan" → the known place, or null. */
export function findPlace(name: string): KnownPlace | null {
  const key = name.toLowerCase().split(/[,(]/)[0]?.trim() ?? "";
  const alias = Object.hasOwn(ALIASES, key) ? ALIASES[key] : undefined;
  const id = Object.hasOwn(KNOWN_PLACES, key) ? (key as keyof typeof KNOWN_PLACES) : alias;
  return id ? KNOWN_PLACES[id] : null;
}

/** Road/rail-adjusted distance and travel time between two known places, using the same facts as the route engine. */
export function estimateLeg(
  from: string,
  to: string,
  mode: TravelMode,
): { km: number; minutes: number } | null {
  const a = findPlace(from);
  const b = findPlace(to);
  if (!a || !b) return null;
  const facts = MODE_FACTS[mode];
  const km = Math.round(haversineKm(a.lat, a.lon, b.lat, b.lon) * facts.detour);
  return { km, minutes: Math.round((km / facts.kmh) * 60) };
}
