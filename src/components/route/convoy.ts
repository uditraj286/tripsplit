import type maplibre from "maplibre-gl";
import type { Map as GlMap, Marker } from "maplibre-gl";
import type { TravelMode } from "@/lib/domain/types";
import { haversineKm } from "@/lib/engine/route";
import { headingAt, pointAlong, type LatLon } from "@/lib/mapGeometry";
import { lngLat } from "@/lib/map3d";

/** A vehicle's overhead art, with its length along the route and optional width in pixels. */
type Part = { src: string; length: number; width?: number };

const top = (name: string) => "/img/vehicles/top/" + name + ".webp";
const engine: Part = { src: top("loco"), length: 42, width: 16 };
const coach: Part = { src: top("coach"), length: 32, width: 15 };
const metro: Part = { src: top("metro"), length: 38, width: 16 };

const PARTS: Record<TravelMode, Part[]> = {
  train: [engine, coach, coach, coach, coach],
  metro: [metro, coach, coach],
  bus: [{ src: top("bus"), length: 44, width: 19 }],
  car: [{ src: top("car"), length: 34, width: 18 }],
  ferry: [{ src: top("ferry"), length: 49 }],
  flight: [{ src: top("flight"), length: 58 }],
  bike: [{ src: top("bike"), length: 34 }],
  walk: [{ src: top("walk"), length: 27 }],
};

function pathKm(path: readonly LatLon[]): number {
  let km = 0;
  for (let i = 1; i < path.length; i++) {
    const [a1, o1] = path[i - 1] as LatLon;
    const [a2, o2] = path[i] as LatLon;
    km += haversineKm(a1, o1, a2, o2);
  }
  return Math.max(km, 0.001);
}

export class Convoy {
  private readonly pieces: { marker: Marker; el: HTMLElement; back: number; heading: number }[] = [];
  private readonly km: number;

  constructor(
    gl: typeof maplibre,
    private readonly map: GlMap,
    mode: TravelMode,
    private readonly path: LatLon[],
  ) {
    this.km = pathKm(path);
    const parts = PARTS[mode];
    let back = -(parts[0]?.length ?? 0) / 2;
    for (const [index, part] of parts.entries()) {
      const el = document.createElement("div");
      el.className = "ts-moving";
      el.dataset.mode = mode;
      el.dataset.part = index === 0 ? "front" : "coach";
      el.setAttribute("aria-hidden", "true");
      const img = document.createElement("img");
      img.alt = "";
      img.decoding = "async";
      img.src = part.src;
      img.style.height = part.length + "px";
      if (part.width) img.style.width = part.width + "px";
      el.append(img);
      const marker = new gl.Marker({
        element: el,
        rotationAlignment: "map",
        pitchAlignment: "map",
        subpixelPositioning: true,
      });
      this.pieces.push({ marker, el, back: back + part.length / 2, heading: Number.NaN });
      // Overlap the couplings slightly so the cars read as one joined train.
      back += part.length - 2;
    }
  }

  /**
   * The engine sits at `progress`; every coach is coupled to the one in front. Ground-aligned markers keep their
   * pixel size, but a tilted camera magnifies the ground near the viewer, so the spacing is found on screen: each
   * coach slides back until its centre is exactly one coupling (in tilted sprite pixels) behind the car ahead.
   * Coaches still "inside" the departure station stay hidden, so the train pulls out car by car.
   */
  place(progress: number) {
    let ahead: { position: number; gap: number } | null = null;
    let parked = false;
    for (const piece of this.pieces) {
      const position: number | null = parked ? null : this.positionOf(piece.back, progress, ahead);
      if (position === null) {
        parked = true;
        piece.marker.remove();
        continue;
      }
      this.put(piece, position);
      ahead = { position, gap: piece.back };
    }
  }

  private positionOf(
    back: number,
    progress: number,
    ahead: { position: number; gap: number } | null,
  ): number | null {
    const position = ahead
      ? this.coupled(ahead.position, back - ahead.gap)
      : progress - back * this.pixels(1);
    return position === null || position < 0 ? null : position;
  }

  private put(piece: Convoy["pieces"][number], position: number) {
    const heading = headingAt(this.path, position);
    if (heading !== piece.heading) {
      piece.heading = heading;
      piece.marker.setRotation(heading);
    }
    piece.marker.setLngLat(lngLat(pointAlong(this.path, position)));
    if (!piece.el.isConnected) piece.marker.addTo(this.map);
  }

  /** How long `px` sprite pixels look on screen when laid along `heading` under the current pitch. */
  private onScreen(px: number, heading: number): number {
    const rel = ((heading - this.map.getBearing()) * Math.PI) / 180;
    const tilt = Math.cos((this.map.getPitch() * Math.PI) / 180);
    return px * Math.hypot(Math.sin(rel), Math.cos(rel) * tilt);
  }

  /** The route position `px` sprite pixels behind `front`, measured on screen. Null if it is before the start. */
  private coupled(front: number, px: number): number | null {
    const anchor = this.map.project(lngLat(pointAlong(this.path, front)));
    const target = this.onScreen(px, headingAt(this.path, front));
    const gapOf = (t: number) => {
      const point = this.map.project(lngLat(pointAlong(this.path, t)));
      return Math.hypot(point.x - anchor.x, point.y - anchor.y);
    };
    let lo = Math.max(0, front - px * this.pixels(1) * 4);
    if (gapOf(lo) < target) return lo > 0 ? lo : null;
    let hi = front;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      if (gapOf(mid) > target) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }

  /** Convert a distance in pixels at this zoom to a fraction of the route. */
  pixels(px: number, zoom = this.map.getZoom()): number {
    const lat = (this.path[0] as LatLon)[0];
    const kmPerPixel = (40075.016686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** zoom);
    return (px * kmPerPixel) / this.km;
  }

  remove() {
    for (const piece of this.pieces) piece.marker.remove();
  }
}
