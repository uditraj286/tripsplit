import type { TravelMode } from "@/lib/domain/types";

export type LatLon = [number, number];

/**
 * The points to draw for one leg. Flights bow into a gentle arc (like an airline route map);
 * everything else is a straight line between the two stops.
 */
export function legPath(a: LatLon, b: LatLon, mode: TravelMode, steps = 24): LatLon[] {
  if (mode !== "flight") return [a, b];
  const [lat1, lon1] = a;
  const [lat2, lon2] = b;
  const bow = 0.18;
  // Control point: the midpoint pushed sideways, perpendicular to the leg.
  const cLat = (lat1 + lat2) / 2 - (lon2 - lon1) * bow;
  const cLon = (lon1 + lon2) / 2 + (lat2 - lat1) * bow;
  const pts: LatLon[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    pts.push([
      u * u * lat1 + 2 * u * t * cLat + t * t * lat2,
      u * u * lon1 + 2 * u * t * cLon + t * t * lon2,
    ]);
  }
  return pts;
}

/** A point `t` (0–1) of the way along a path, by length, for leg badges and the travelling dot. */
export function pointAlong(path: readonly LatLon[], t: number): LatLon {
  const first = path[0];
  if (!first) return [0, 0];
  if (path.length === 1) return first;
  const seg: number[] = [];
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    const [x1, y1] = path[i - 1] as LatLon;
    const [x2, y2] = path[i] as LatLon;
    const d = Math.hypot(x2 - x1, y2 - y1);
    seg.push(d);
    total += d;
  }
  let goal = Math.min(Math.max(t, 0), 1) * total;
  for (let i = 0; i < seg.length; i++) {
    const d = seg[i] as number;
    if (goal <= d || i === seg.length - 1) {
      const [x1, y1] = path[i] as LatLon;
      const [x2, y2] = path[i + 1] as LatLon;
      const k = d === 0 ? 0 : goal / d;
      return [x1 + (x2 - x1) * k, y1 + (y2 - y1) * k];
    }
    goal -= d;
  }
  return path[path.length - 1] as LatLon;
}

/** Compass bearing from a to b in degrees (0 = north, 90 = east), on a flat local map projection. */
export function bearing(a: LatLon, b: LatLon): number {
  const k = Math.cos((((a[0] + b[0]) / 2) * Math.PI) / 180);
  const deg = (Math.atan2((b[1] - a[1]) * k, b[0] - a[0]) * 180) / Math.PI;
  return (deg + 360) % 360;
}

/** Which way a vehicle `t` (0–1) of the way along a path is facing. */
export function headingAt(path: readonly LatLon[], t: number): number {
  const a = pointAlong(path, Math.max(0, t - 0.01));
  const b = pointAlong(path, Math.min(1, t + 0.01));
  return bearing(a, b);
}

/** How long "Play route" spends on a leg, in ms: longer legs take longer, within comfortable limits. */
export function travelMs(km: number | null): number {
  return Math.round(Math.min(4200, Math.max(1600, 1300 + (km ?? 0) * 3.2)));
}
