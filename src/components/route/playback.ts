import type { LngLatBounds, Map as GlMap } from "maplibre-gl";
import type { Convoy } from "@/components/route/convoy";
import { lngLat } from "@/lib/map3d";
import { bearing, pointAlong, travelMs, type LatLon } from "@/lib/mapGeometry";

const FOLLOW_ZOOM = 8.6;
const easeProgress = (t: number) => t * t * (3 - 2 * t);

export function waitForPlayback(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    signal.addEventListener("abort", finish);
    if (signal.aborted) finish();
  });
}

function animate(duration: number, signal: AbortSignal, draw: (progress: number) => void): Promise<void> {
  return new Promise((resolve) => {
    const start = performance.now();
    let frame: number;
    const finish = () => {
      cancelAnimationFrame(frame);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const step = (now: number) => {
      const progress = Math.max(0, Math.min((now - start) / duration, 1));
      draw(progress);
      if (progress < 1) frame = requestAnimationFrame(step);
      else finish();
    };
    frame = requestAnimationFrame(step);
    signal.addEventListener("abort", finish);
    if (signal.aborted) finish();
  });
}

function moveCamera(map: GlMap, move: () => void, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  // Finish an earlier camera move before listening for our own moveend.
  map.stop();
  return new Promise((resolve) => {
    const finish = () => {
      map.off("moveend", finish);
      signal.removeEventListener("abort", abort);
      resolve();
    };
    const abort = () => {
      finish();
      map.stop();
    };
    map.on("moveend", finish);
    signal.addEventListener("abort", abort);
    move();
  });
}

function frameCamera(map: GlMap, bounds: LngLatBounds, convoy: Convoy, path: LatLon[], tilted: boolean) {
  const direction = bearing(pointAlong(path, 0), pointAlong(path, 1));
  const pitch = tilted ? 52 : 0;
  const { clientWidth, clientHeight } = map.getCanvas();
  const size = Math.min(clientWidth, clientHeight);
  const wholeLeg = map.cameraForBounds(bounds, { bearing: direction, padding: size * 0.19, maxZoom: 13.5 });
  const wholeZoom = wholeLeg?.zoom ?? map.getZoom();
  if (wholeZoom >= FOLLOW_ZOOM) {
    return {
      start: {
        center: wholeLeg?.center ?? lngLat(pointAlong(path, 0.5)),
        bearing: direction,
        pitch,
        zoom: wholeZoom,
      },
    };
  }

  // Keep the route in view even when a flight arcs away from the direction of the camera pan.
  const zoom = Math.min(FOLLOW_ZOOM, wholeZoom + (path.length > 2 ? 0.7 : 1.15));
  const lead = Math.min(0.32, convoy.pixels(size * 0.4, zoom));
  return {
    start: { center: lngLat(pointAlong(path, lead)), bearing: direction, pitch, zoom },
    arrival: lngLat(pointAlong(path, 1 - lead)),
  };
}

export async function driveLeg(
  map: GlMap,
  bounds: LngLatBounds,
  convoy: Convoy,
  path: LatLon[],
  km: number | null,
  tilted: boolean,
  signal: AbortSignal,
): Promise<void> {
  const { start, arrival } = frameCamera(map, bounds, convoy, path, tilted);
  await moveCamera(map, () => map.flyTo({ ...start, duration: 1000 }), signal);
  if (signal.aborted) return;

  convoy.place(0);
  const duration = Math.round(travelMs(km) * 1.6);
  // MapLibre interpolates camera elevation for the whole pan. Moving the markers does not move the camera.
  const pan = arrival
    ? moveCamera(map, () => map.easeTo({ center: arrival, duration, easing: easeProgress }), signal)
    : Promise.resolve();
  await Promise.all([pan, animate(duration, signal, (t) => convoy.place(easeProgress(t)))]);
  await waitForPlayback(400, signal);
}
