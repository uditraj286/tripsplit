import type { Stop, TravelMode } from "@/lib/domain/types";
import type { Leg } from "@/lib/engine/route";
import { bearing, legPath, type LatLon } from "@/lib/mapGeometry";

/**
 * Settings for the 3D route map (ADR-0013). There are three looks:
 * - free OpenFreeMap vector streets;
 * - free Esri satellite imagery draped over AWS open terrain;
 * - Google Photorealistic 3D Tiles, only when a Google Maps key is set.
 *
 * These are pure helpers. The drawing lives in RouteMap.tsx and photoreal.ts.
 */
export const MAP_STYLE = {
  light: "https://tiles.openfreemap.org/styles/liberty",
  dark: "https://tiles.openfreemap.org/styles/dark",
} as const;

/** Mapzen/AWS open elevation tiles (public, CORS-enabled, no key). */
export const TERRAIN_TILES = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";

/** Esri World Imagery (free with attribution, no key). Note the {z}/{y}/{x} order. */
export const SATELLITE_TILES =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
export const SATELLITE_ATTRIBUTION = "Imagery © Esri, Maxar, Earthstar Geographics";

/** Google Photorealistic 3D Tiles root (Map Tiles API). The key is sent as a header, never in a URL we log. */
export const GOOGLE_3D_TILES = "https://tile.googleapis.com/v1/3dtiles/root.json";

/** Camera tilt in 3D mode, like Google Maps' tilted view. */
export const TILT = 55;
/** Below this zoom the map is a globe with no terrain: the first frame loads fast. */
export const TERRAIN_MIN_ZOOM = 5;
/** Selecting a stop flies in close enough to tilt over the city with its nearby sights in view. */
export const STOP_ZOOM = 13.4;
export const STOP_PITCH = 65;

export type Look = "map" | "satellite" | "photoreal";
export const LOOK_LABEL: Record<Look, string> = { map: "Map", satellite: "Satellite", photoreal: "3D city" };

/** Photoreal needs a Google key and is the default when there is one; the free looks always work. */
export const availableLooks = (hasGoogleKey: boolean): Look[] =>
  hasGoogleKey ? ["photoreal", "satellite", "map"] : ["satellite", "map"];

/** Line dash per travel mode, in line widths (solid road for cars; dotted for flights and walks). */
export const DASH: Record<TravelMode, number[] | null> = {
  car: null,
  bus: [2.5, 1.75],
  train: [0.5, 2.25],
  flight: [0.25, 2.5],
  bike: [2, 1.25],
  walk: [0.25, 1.75],
  ferry: [3, 1.75],
  metro: [1, 1.25],
};

/** The 3D vehicle sprite for a mode (generated art in public/img/vehicles; road, rail and boats face right). */
export const vehicleSrc = (mode: TravelMode): string => `/img/vehicles/${mode}.webp`;

/** MapLibre wants [lon, lat]; the rest of the app uses [lat, lon]. */
export const lngLat = ([lat, lon]: LatLon): [number, number] => [lon, lat];

/** A leg is behind us once the group has arrived at its destination. */
export const isTravelled = (leg: { to: Pick<Leg["to"], "arriveAt"> }, now: number): boolean =>
  leg.to.arriveAt !== null && leg.to.arriveAt <= now;

/** Kilometres still to travel from now: every leg not yet arrived. */
export function kmLeft(
  legs: readonly { to: Pick<Leg["to"], "arriveAt">; km: number | null }[],
  now: number,
): number {
  const km = legs.filter((l) => !isTravelled(l, now)).reduce((s, l) => s + (l.km ?? 0), 0);
  return Math.round(km);
}

export type StopStatus = "visited" | "here" | "next" | "later";
export const STATUS_LABEL: Record<StopStatus, string> = {
  visited: "Visited",
  here: "You are here",
  next: "Next stop",
  later: "Later",
};

/** Where the group is on the route: stops already left, the one they are at, the next one, and later ones. */
export function stopStatuses(
  stops: readonly Pick<Stop, "arriveAt" | "departAt">[],
  now: number,
): StopStatus[] {
  // Any stop before the last one already reached is behind us, even without its own times (often the start).
  const reached = stops.findLastIndex((s) => s.arriveAt !== null && s.arriveAt <= now);
  let nextFound = false;
  return stops.map((s, i) => {
    if (i < reached) return "visited";
    if (i === reached) return s.departAt !== null && s.departAt <= now ? "visited" : "here";
    if (nextFound) return "later";
    nextFound = true;
    return "next";
  });
}

type LegInput = { from: LatLon; to: LatLon; mode: TravelMode; travelled?: boolean };

/** One line feature per leg, with its mode and whether it is behind us, so each can be styled on its own. */
export function routeFeatures(legs: readonly LegInput[]) {
  return {
    type: "FeatureCollection" as const,
    features: legs.map((l) => ({
      type: "Feature" as const,
      properties: { mode: l.mode, travelled: l.travelled ?? false },
      geometry: { type: "LineString" as const, coordinates: legPath(l.from, l.to, l.mode).map(lngLat) },
    })),
  };
}

/**
 * Camera heading for flying along a leg so the vehicle moves "up" the screen, into the 3D view.
 * Rounded to whole degrees so tiny coordinate changes don't jitter the camera.
 */
export const legCameraBearing = (from: LatLon, to: LatLon): number => Math.round(bearing(from, to));

/** Where the vehicle points on screen: its compass heading minus the way the camera faces. */
export const screenHeading = (heading: number, cameraBearing: number): number =>
  (((heading - cameraBearing) % 360) + 360) % 360;

/** "550 m" under a kilometre, "12 km" above. */
export const formatKm = (km: number): string =>
  km < 1 ? `${Math.round(km * 1000)} m` : `${Math.round(km)} km`;

export type StopSpend = { count: number; minor: number };

/** How many expenses were logged at each stop and what they add up to, in the trip currency. */
export function spendByStop(
  expenses: readonly { stopId: string | null; baseAmount: number }[],
): Map<string, StopSpend> {
  const out = new Map<string, StopSpend>();
  for (const e of expenses) {
    if (!e.stopId) continue;
    const cur = out.get(e.stopId) ?? { count: 0, minor: 0 };
    out.set(e.stopId, { count: cur.count + 1, minor: cur.minor + e.baseAmount });
  }
  return out;
}
