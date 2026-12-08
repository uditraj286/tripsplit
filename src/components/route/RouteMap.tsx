"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type {
  GeoJSONSource,
  LngLatBounds,
  Map as GlMap,
  Marker,
  RasterDEMSourceSpecification,
  StyleSpecification,
} from "maplibre-gl";
import type maplibre from "maplibre-gl";
import type { Stop, TravelMode } from "@/lib/domain/types";
import { formatDuration, type Leg } from "@/lib/engine/route";
import { MODE_LABEL } from "@/lib/labels";
import { legPath, pointAlong, type LatLon } from "@/lib/mapGeometry";
import {
  DASH,
  MAP_STYLE,
  SATELLITE_ATTRIBUTION,
  SATELLITE_TILES,
  STOP_PITCH,
  STOP_ZOOM,
  TERRAIN_MIN_ZOOM,
  TERRAIN_TILES,
  TILT,
  availableLooks,
  formatKm,
  isTravelled,
  kmLeft,
  legCameraBearing,
  lngLat,
  routeFeatures,
  stopStatuses,
  type Look,
  type StopSpend,
  type StopStatus,
} from "@/lib/map3d";
import { useNow } from "@/lib/useNow";
import { runInBackground } from "@/lib/async";
import { useDarkTheme } from "@/components/layout/ThemeToggle";
import { LookSwitch, MapControls, MapFooter, MapTitle } from "@/components/route/map/MapChrome";
import { StopCard } from "@/components/route/map/StopCard";
import { SightCard } from "@/components/route/map/SightCard";
import { Convoy } from "@/components/route/convoy";
import { driveLeg, waitForPlayback } from "@/components/route/playback";
import { useSights } from "@/components/route/map/useSights";
import { KIND_ICON } from "@/components/route/map/kinds";
import type { Sight } from "@/lib/places/sights";

type Badge = { el: HTMLElement; leg: Leg };
type SightPin = { icon: HTMLElement; sight: Sight; stopId: string };
/** Sights show once the camera is close enough to read them. */
const SIGHTS_MIN_ZOOM = 10.5;

/** Referrer-restricted browser key for Google Photorealistic 3D Tiles. Without it the photoreal look is hidden. */
const GOOGLE_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY ?? "";
const LOOKS = availableLooks(GOOGLE_KEY !== "");

const placed = (
  s: Pick<Stop, "lat" | "lon">,
): s is Pick<Stop, "lat" | "lon"> & { lat: number; lon: number } => s.lat !== null && s.lon !== null;
const at = (s: { lat: number | null; lon: number | null }): LatLon => [s.lat as number, s.lon as number];
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const imagery = (look: Look) => look !== "map";

/** MapLibre positions a marker by setting its transform, so our styled element sits inside a 0×0 holder. */
function holder(child: HTMLElement): HTMLDivElement {
  const box = document.createElement("div");
  box.style.width = "0";
  box.style.height = "0";
  box.append(child);
  return box;
}

function span(className: string, text = ""): HTMLSpanElement {
  const s = document.createElement("span");
  s.className = className;
  s.textContent = text;
  return s;
}

/**
 * A stop marker: a frosted glass disc with the stop number, an amber badge with the expense count, and the name
 * underneath. Built with textContent only, so stop names can never inject HTML.
 */
function stopElement(n: number, name: string, count: number): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "ts-stop";
  const disc = span("ts-stop-disc", String(n));
  if (count > 0) disc.append(span("ts-stop-count", String(count)));
  wrap.append(disc, span("ts-stop-label", name));
  return wrap;
}

/** A sight near a stop: a small frosted bubble with its kind icon (filled in through a portal). */
function sightElement(sight: Sight): { box: HTMLDivElement; icon: HTMLElement } {
  const wrap = document.createElement("div");
  wrap.className = "ts-sight";
  const icon = span("ts-sight-icon");
  wrap.append(icon, span("ts-sight-label", sight.name));
  wrap.title = sight.name;
  return { box: holder(wrap), icon };
}

/** Show the whole leg without moving the camera through it. */
function frameLeg(m: GlMap, bounds: LngLatBounds, path: LatLon[], tilted: boolean) {
  const first = path[0] as LatLon;
  const last = path[path.length - 1] as LatLon;
  m.fitBounds(bounds, {
    padding: 90,
    maxZoom: 11,
    pitch: tilted ? 62 : 0,
    bearing: tilted ? legCameraBearing(first, last) : 0,
    animate: false,
  });
}

/** Satellite looks keep only the dark style's labels (light text, dark halo) over Esri imagery. */
function satelliteStyle(_prev: StyleSpecification | undefined, next: StyleSpecification): StyleSpecification {
  return {
    ...next,
    sources: {
      ...next.sources,
      "ts-satellite": {
        type: "raster",
        tiles: [SATELLITE_TILES],
        tileSize: 256,
        maxzoom: 19,
        attribution: SATELLITE_ATTRIBUTION,
      },
    },
    layers: [
      { id: "ts-satellite", type: "raster", source: "ts-satellite", paint: { "raster-fade-duration": 150 } },
      ...next.layers.filter((l) => l.type === "symbol" && "source-layer" in l && l["source-layer"] !== "poi"),
    ],
  };
}

function setLookStyle(m: GlMap, look: Look, dark: boolean) {
  // Terrain belongs to the map, not the style, so it would keep drawing while the new style loads, before it has
  // a projection, and MapLibre would crash. Drop it here; style.load turns it back on.
  if (m.getTerrain()) m.setTerrain(null);
  if (imagery(look)) m.setStyle(MAP_STYLE.dark, { diff: false, transformStyle: satelliteStyle });
  else m.setStyle(dark ? MAP_STYLE.dark : MAP_STYLE.light, { diff: false });
}

/** Raised terrain only once zoomed in (the first, zoomed-out frame stays light and fast); none under photoreal. */
function syncTerrain(m: GlMap, look: Look) {
  if (!m.getSource("dem")) return;
  const want = look !== "photoreal" && m.getZoom() >= TERRAIN_MIN_ZOOM;
  if (want && !m.getTerrain()) m.setTerrain({ source: "dem", exaggeration: 1.3 });
  if (!want && m.getTerrain()) m.setTerrain(null);
}

/** Terrain, soft hill shading on the street map, 3D buildings, and a sky with haze only near the horizon. */
function addScenery(m: GlMap, dark: boolean, look: Look) {
  m.setProjection({ type: "globe" });
  const dem: RasterDEMSourceSpecification = {
    type: "raster-dem",
    tiles: [TERRAIN_TILES],
    encoding: "terrarium",
    tileSize: 256,
    maxzoom: 13,
  };
  m.addSource("dem", dem);
  const firstSymbol = m.getStyle().layers.find((l) => l.type === "symbol")?.id;
  if (look === "map") {
    m.addSource("dem-shade", dem);
    m.addLayer(
      {
        id: "ts-hillshade",
        type: "hillshade",
        source: "dem-shade",
        paint: {
          "hillshade-exaggeration": dark ? 0.3 : 0.2,
          "hillshade-shadow-color": dark ? "#000" : "#5a4a3a",
        },
      },
      firstSymbol,
    );
  }
  const night = dark && look === "map";
  // Sky and horizon glow only. MapLibre's ground fog washes the whole globe to black, so it stays off; the
  // reference-style haze is a CSS layer over the top of the map instead.
  m.setSky({
    "sky-color": night ? "#0a0a12" : "#8cc8f5",
    "horizon-color": night ? "#2a1a10" : "#f3e7da",
    "sky-horizon-blend": 0.5,
    "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 6, 0.6, 9, 0],
  });
  if (look !== "photoreal" && !m.getLayer("building-3d")) {
    m.addLayer(
      {
        id: "ts-building-3d",
        type: "fill-extrusion",
        source: "openmaptiles",
        "source-layer": "building",
        minzoom: 14,
        paint: {
          "fill-extrusion-color": buildingColor(look, night),
          "fill-extrusion-height": ["coalesce", ["get", "render_height"], 8],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": imagery(look) ? 0.7 : 0.85,
        },
      },
      firstSymbol,
    );
  }
  syncTerrain(m, look);
}

function buildingColor(look: Look, night: boolean): string {
  if (imagery(look)) return "#d9d0c4";
  return night ? "#2b2b38" : "#e8ded3";
}

/** Travelled legs: solid amber. Upcoming legs: dashed by mode, white over imagery, orange on the street map. */
function addRoute(m: GlMap, data: ReturnType<typeof routeFeatures>, look: Look, dark: boolean) {
  m.addSource("ts-route", { type: "geojson", data });
  const onImagery = imagery(look) || dark;
  m.addLayer({
    id: "ts-route-casing",
    type: "line",
    source: "ts-route",
    layout: { "line-join": "round", "line-cap": "round" },
    paint: {
      "line-color": onImagery ? "#0b0b10" : "#ffffff",
      "line-width": 8,
      "line-opacity": onImagery ? 0.35 : 0.95,
      "line-blur": onImagery ? 2 : 0,
    },
  });
  m.addLayer({
    id: "ts-route-done",
    type: "line",
    source: "ts-route",
    filter: ["==", ["get", "travelled"], true],
    layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": "#fbbf24", "line-width": 5 },
  });
  for (const mode of Object.keys(DASH) as TravelMode[]) {
    const dash = DASH[mode];
    m.addLayer({
      id: `ts-route-${mode}`,
      type: "line",
      source: "ts-route",
      filter: ["all", ["==", ["get", "mode"], mode], ["==", ["get", "travelled"], false]],
      layout: { "line-join": "round", "line-cap": "round" },
      paint: {
        "line-color": onImagery ? "#ffffff" : "#ea580c",
        "line-width": 4,
        ...(dash ? { "line-dasharray": dash } : {}),
      },
    });
  }
}

/** Under the title: sights near the selected stop, or the size of the whole route. */
function titleLine(selected: Stop | undefined, nearby: number, stops: number, km: number): string {
  if (selected) return nearby ? `${nearby} sights nearby · tap one for details` : "Finding sights nearby";
  const size = `${stops} ${stops === 1 ? "stop" : "stops"}`;
  return km > 0 ? `${size} · ${formatKm(km)}` : size;
}

/** Loads deck.gl only for the photoreal look (a separate chunk). */
async function addPhotoreal(m: GlMap, onCredits: (c: string) => void) {
  const { addPhotoreal: add } = await import("@/components/route/photoreal");
  return add(m, GOOGLE_KEY, onCredits);
}

/**
 * The route on a 3D map (ADR-0013), in the style of Google and Apple Maps: satellite imagery over raised terrain
 * (or Google's photoreal 3D city when a key is set), a tilted camera, frosted controls, photo-stack stop markers,
 * a floating card for the selected stop, travelled legs solid and upcoming legs dashed, and "Play route", where
 * the booked vehicle travels each leg while the camera flies along it. The map is only built once it scrolls
 * into view. The stop list on the page is the text alternative.
 */
export default function RouteMap({
  stops,
  legs,
  selectedId,
  onSelect,
  onExpand,
  onPlayLeg,
  spend,
  currency = "INR",
  className = "h-[420px]",
}: {
  stops: Stop[];
  legs: Leg[];
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onExpand?: () => void;
  /** Called with the destination stop of the leg being played, and null when the tour ends. */
  onPlayLeg?: (toStopId: string | null) => void;
  /** Expense count and total per stop, for the marker badges and the stop card. */
  spend?: Map<string, StopSpend>;
  currency?: string;
  className?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<GlMap | null>(null);
  const markers = useRef(new Map<string, Marker>());
  const fit = useRef<() => void>(() => undefined);
  const selectRef = useRef(onSelect);
  const playback = useRef<AbortController | null>(null);
  const tilted = useRef(true);
  const dropPhotoreal = useRef<(() => void) | null>(null);
  const [visible, setVisible] = useState(false);
  const [threeD, setThreeD] = useState(true);
  const [look, setLook] = useState<Look>(LOOKS[0] ?? "satellite");
  const [isPlaying, setPlaying] = useState(false);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [credits, setCredits] = useState("");
  const [sightPins, setSightPins] = useState<SightPin[]>([]);
  const [openSight, setOpenSight] = useState<SightPin | null>(null);
  const glRef = useRef<typeof maplibre | null>(null);
  const dark = useDarkTheme();
  const now = useNow();
  const pts = stops.filter(placed);
  const key = pts.map((s) => `${s.id}:${s.lat}:${s.lon}:${s.modeIn}:${s.name}`).join("|");
  const sights = useSights(pts.map((s) => ({ id: s.id, name: s.name, lat: at(s)[0], lon: at(s)[1] })));
  const statuses = useMemo(() => stopStatuses(stops, now), [stops, now]);
  const routeData = useMemo(
    () =>
      routeFeatures(
        legs
          .filter((l) => placed(l.from) && placed(l.to))
          .map((l) => ({ from: at(l.from), to: at(l.to), mode: l.mode, travelled: isTravelled(l, now) })),
      ),
    [legs, now],
  );
  const scene = useRef({ look, dark, routeData });

  useEffect(() => {
    selectRef.current = onSelect;
    scene.current = { look, dark, routeData };
  });

  // Build the map only once its box scrolls into view: nothing heavy loads for people who never look at it.
  useEffect(() => {
    const box = el.current;
    if (!box || visible) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setVisible(true);
    });
    io.observe(box);
    return () => io.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    runInBackground(
      import("maplibre-gl").then(({ default: gl }) => {
        if (cancelled || !el.current) return;
        map.current?.remove();
        markers.current.clear();
        const m = new gl.Map({
          container: el.current,
          center: [79, 22.5],
          zoom: 3.4,
          pitch: tilted.current ? TILT : 0,
          maxPitch: 78,
          scrollZoom: false,
          fadeDuration: 150,
          renderWorldCopies: false,
          pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
          maxTileCacheSize: 400,
          attributionControl: { compact: true },
        });
        map.current = m;
        glRef.current = gl;
        const near = () => el.current?.classList.toggle("ts-near", m.getZoom() >= SIGHTS_MIN_ZOOM);
        m.on("zoom", near);
        // A few basemap layers ask for sprite icons the style doesn't ship; draw nothing instead of warning.
        m.on("styleimagemissing", (e: { id: string }) => {
          if (!m.hasImage(e.id)) m.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) });
        });
        setLookStyle(m, scene.current.look, scene.current.dark);

        fit.current = () => {
          const tilt = tilted.current ? TILT - 10 : 0;
          if (!pts.length) return m.easeTo({ center: [79, 22.5], zoom: 3.4, pitch: tilt, bearing: 0 });
          const bounds = new gl.LngLatBounds();
          pts.forEach((s) => bounds.extend(lngLat(at(s))));
          m.fitBounds(bounds, { padding: 90, maxZoom: 12, pitch: tilt, bearing: tilted.current ? -12 : 0 });
        };

        m.on("style.load", () => {
          const { look: lk, dark: dk, routeData: data } = scene.current;
          addScenery(m, dk, lk);
          addRoute(m, data, lk, dk);
          dropPhotoreal.current?.();
          dropPhotoreal.current = null;
          if (lk === "photoreal") {
            runInBackground(
              addPhotoreal(m, setCredits).then((drop) => {
                dropPhotoreal.current = drop;
              }),
            );
          }
        });
        m.on("zoomend", () => syncTerrain(m, scene.current.look));
        m.on("movestart", (event) => {
          if (event.originalEvent) playback.current?.abort();
        });

        const nextBadges: Badge[] = [];
        for (const leg of legs) {
          if (!placed(leg.from) || !placed(leg.to)) continue;
          const badge = document.createElement("div");
          badge.className = "ts-leg";
          const path = legPath(at(leg.from), at(leg.to), leg.mode);
          new gl.Marker({ element: holder(badge) }).setLngLat(lngLat(pointAlong(path, 0.5))).addTo(m);
          nextBadges.push({ el: badge, leg });
        }

        pts.forEach((s, i) => {
          const box = holder(stopElement(i + 1, s.name, spend?.get(s.id)?.count ?? 0));
          box.title = s.name;
          box.addEventListener("click", () => {
            setOpenSight(null);
            selectRef.current?.(s.id);
          });
          markers.current.set(s.id, new gl.Marker({ element: box }).setLngLat(lngLat(at(s))).addTo(m));
        });

        fit.current();
        setBadges(nextBadges);
      }),
    );
    return () => {
      cancelled = true;
      playback.current?.abort();
      dropPhotoreal.current?.();
      dropPhotoreal.current = null;
      map.current?.remove();
      map.current = null;
    };
    // `key` captures every coordinate, name and mode that affects the drawing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, visible]);

  // The sights around each stop, as small icon markers.
  useEffect(() => {
    const m = map.current;
    const gl = glRef.current;
    if (!m || !gl || !sights.size) return;
    const added: Marker[] = [];
    const pins: SightPin[] = [];
    const used = new Set<number>();
    for (const [stopId, { sights: list }] of sights) {
      for (const sight of list) {
        if (used.has(sight.id)) continue;
        used.add(sight.id);
        const { box: pin, icon } = sightElement(sight);
        const entry = { icon, sight, stopId };
        pin.addEventListener("click", (e) => {
          e.stopPropagation();
          setOpenSight(entry);
        });
        added.push(new gl.Marker({ element: pin }).setLngLat([sight.lon, sight.lat]).addTo(m));
        pins.push(entry);
      }
    }
    setSightPins(pins);
    return () => added.forEach((mk) => mk.remove());
  }, [sights, badges]);

  // Switch look or theme without rebuilding the map or moving the camera.
  useEffect(() => {
    const m = map.current;
    if (m) setLookStyle(m, look, dark);
  }, [look, dark]);

  // Keep the travelled / upcoming split current as the trip goes on.
  useEffect(() => {
    (map.current?.getSource("ts-route") as GeoJSONSource | undefined)?.setData(routeData);
  }, [routeData]);

  // Marker states: where the group is, and which stop is selected.
  useEffect(() => {
    stops.forEach((s, i) => {
      const box = markers.current.get(s.id)?.getElement();
      const marker = box?.querySelector<HTMLElement>(".ts-stop");
      if (!box || !marker) return;
      marker.dataset.status = statuses[i] ?? "later";
      marker.classList.toggle("is-selected", s.id === selectedId);
      box.style.zIndex = s.id === selectedId ? "3" : "1";
    });
  });

  // Fly in to the selected stop, tilted, framing the stop and its nearby sights above the floating card.
  const nearbyKey = selectedId ? (sights.get(selectedId)?.sights.length ?? 0) : 0;
  useEffect(() => {
    const target = selectedId ? markers.current.get(selectedId) : undefined;
    const m = map.current;
    const gl = glRef.current;
    if (!target || !m || !gl || playback.current) return;
    const around = sights.get(selectedId ?? "")?.sights ?? [];
    const bounds = new gl.LngLatBounds(target.getLngLat(), target.getLngLat());
    around.forEach((x) => bounds.extend([x.lon, x.lat]));
    m.fitBounds(bounds, {
      padding: { top: 120, bottom: 250, left: 50, right: 90 },
      maxZoom: STOP_ZOOM + 1,
      minZoom: STOP_ZOOM - 1.5,
      pitch: tilted.current ? STOP_PITCH : 0,
      bearing: tilted.current ? m.getBearing() - 20 : 0,
      animate: !reducedMotion(),
      duration: 2400,
    });
    // Re-frame when the sights for this stop arrive, not on every sights update elsewhere.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, badges, nearbyKey]);

  const ease = (opts: Parameters<GlMap["easeTo"]>[0]) => {
    playback.current?.abort();
    map.current?.easeTo({ ...opts, duration: reducedMotion() ? 0 : 700 });
  };

  const toggle3d = () => {
    tilted.current = !tilted.current;
    setThreeD(tilted.current);
    ease({ pitch: tilted.current ? TILT : 0 });
  };

  /** Tour each leg in order. Under reduced motion, show each arrival without animating the vehicle. */
  const play = async () => {
    const m = map.current;
    const gl = glRef.current;
    if (!m || !gl || playback.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    const still = reducedMotion();
    playback.current = controller;
    const container = m.getContainer();
    setPlaying(true);
    selectRef.current?.(null);
    container.classList.add("ts-touring");
    try {
      for (const leg of legs) {
        if (signal.aborted) break;
        if (!placed(leg.from) || !placed(leg.to)) continue;
        const path = legPath(at(leg.from), at(leg.to), leg.mode);
        onPlayLeg?.(leg.to.id);
        const time = leg.minutes === null ? "" : ` · ~${formatDuration(leg.minutes)}`;
        setStatus(`${MODE_LABEL[leg.mode]} · ${leg.from.name} → ${leg.to.name}${time}`);
        const bounds = new gl.LngLatBounds();
        path.forEach((point) => bounds.extend(lngLat(point)));
        const convoy = new Convoy(gl, m, leg.mode, path);
        try {
          if (still) {
            frameLeg(m, bounds, path, tilted.current);
            convoy.place(1);
            await waitForPlayback(1200, signal);
          } else {
            await driveLeg(m, bounds, convoy, path, leg.km, tilted.current, signal);
          }
        } finally {
          convoy.remove();
        }
      }
    } finally {
      container.classList.remove("ts-touring");
      playback.current = null;
      setStatus(null);
      setPlaying(false);
      onPlayLeg?.(null);
      if (!signal.aborted && map.current === m) fit.current();
    }
  };

  const selIndex = stops.findIndex((s) => s.id === selectedId);
  const selected = selIndex >= 0 ? stops[selIndex] : undefined;
  const totalKm = legs.reduce((s, l) => s + (l.km ?? 0), 0);
  return (
    <div
      className={`ts-map relative isolate overflow-hidden rounded-[28px] border border-line bg-[#1b1d22] ${className}`}
    >
      <div ref={el} className="h-full w-full" />
      <div
        aria-hidden="true"
        className="ts-map-haze pointer-events-none absolute inset-x-0 top-0 z-[1] h-40"
      />
      <p className="sr-only">
        3D map of the route: {stops.map((s) => s.name).join(", then ")}. The list of stops on this page has
        the same details.
      </p>
      <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex items-center justify-between gap-2">
        <MapTitle
          title={selected ? selected.name : "Your route"}
          subtitle={titleLine(
            selected,
            sights.get(selected?.id ?? "")?.sights.length ?? 0,
            stops.length,
            totalKm,
          )}
        />
        <div className="pointer-events-auto">
          <LookSwitch
            looks={LOOKS}
            look={look}
            onChange={(next) => {
              playback.current?.abort();
              setLook(next);
            }}
          />
        </div>
      </div>
      <MapControls
        onRotate={() => ease({ bearing: (map.current?.getBearing() ?? 0) + 45 })}
        onZoomIn={() => ease({ zoom: (map.current?.getZoom() ?? 0) + 1 })}
        onZoomOut={() => ease({ zoom: (map.current?.getZoom() ?? 0) - 1 })}
        onFit={() => {
          playback.current?.abort();
          selectRef.current?.(null);
          fit.current();
        }}
        threeD={threeD}
        onToggle3d={toggle3d}
        onExpand={onExpand}
      />
      {openSight && !isPlaying && (
        <SightCard
          key={openSight.sight.id}
          sight={openSight.sight}
          from={stops.find((s) => s.id === openSight.stopId)?.name ?? "the stop"}
          onClose={() => setOpenSight(null)}
        />
      )}
      {selected && !openSight && !isPlaying && (
        <StopCard
          key={selected.id}
          stop={selected}
          index={selIndex}
          status={statuses[selIndex] as StopStatus}
          legIn={legs.find((l) => l.to.id === selected.id) ?? null}
          spend={spend?.get(selected.id)}
          currency={currency}
          onClose={() => selectRef.current?.(null)}
        />
      )}
      <MapFooter
        status={status}
        left={kmLeft(legs, now)}
        hasLegs={legs.length > 0}
        playing={isPlaying}
        onPlay={() => {
          if (playback.current) playback.current.abort();
          else runInBackground(play());
        }}
      />
      {look === "photoreal" && (
        <p className="absolute bottom-1.5 left-3 z-10 max-w-[70%] truncate text-[10px] text-white/90">
          Google{credits && ` · ${credits}`}
        </p>
      )}
      {sightPins.map(({ icon, sight }) => {
        const Icon = KIND_ICON[sight.kind];
        return createPortal(<Icon size={14} aria-hidden="true" />, icon, `sight-${sight.id}`);
      })}
      {badges.map(({ el: target, leg }) => {
        const tip = [
          MODE_LABEL[leg.mode],
          leg.minutes !== null && `~${formatDuration(leg.minutes)}`,
          leg.co2Kg !== null && `${leg.co2Kg} kg CO₂ each`,
        ]
          .filter(Boolean)
          .join(" · ");
        return createPortal(
          <span className="ts-leg-badge" title={tip}>
            {MODE_LABEL[leg.mode]}
            {leg.km !== null && ` · ${formatKm(leg.km)}`}
          </span>,
          target,
          `${leg.from.id}-${leg.to.id}`,
        );
      })}
    </div>
  );
}
