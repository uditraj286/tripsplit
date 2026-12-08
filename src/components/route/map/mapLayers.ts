/** Map building blocks for RouteMap: marker elements, base styles, scenery and route layers. */

import type {
  LngLatBounds,
  Map as GlMap,
  RasterDEMSourceSpecification,
  StyleSpecification,
} from "maplibre-gl";
import type { TravelMode } from "@/lib/domain/types";
import { type LatLon } from "@/lib/mapGeometry";
import type { routeFeatures } from "@/lib/map3d";
import {
  DASH,
  MAP_STYLE,
  SATELLITE_ATTRIBUTION,
  SATELLITE_TILES,
  TERRAIN_MIN_ZOOM,
  TERRAIN_TILES,
  legCameraBearing,
  type Look,
} from "@/lib/map3d";
import type { Sight } from "@/lib/places/sights";

const imagery = (look: Look) => look !== "map";

/** MapLibre positions a marker by setting its transform, so our styled element sits inside a 0×0 holder. */
export function holder(child: HTMLElement): HTMLDivElement {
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
export function stopElement(n: number, name: string, count: number): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "ts-stop";
  const disc = span("ts-stop-disc", String(n));
  if (count > 0) disc.append(span("ts-stop-count", String(count)));
  wrap.append(disc, span("ts-stop-label", name));
  return wrap;
}

/** A sight near a stop: a small frosted bubble with its kind icon (filled in through a portal). */
export function sightElement(sight: Sight): { box: HTMLDivElement; icon: HTMLElement } {
  const wrap = document.createElement("div");
  wrap.className = "ts-sight";
  const icon = span("ts-sight-icon");
  wrap.append(icon, span("ts-sight-label", sight.name));
  wrap.title = sight.name;
  return { box: holder(wrap), icon };
}

/** Show the whole leg without moving the camera through it. */
export function frameLeg(m: GlMap, bounds: LngLatBounds, path: LatLon[], tilted: boolean) {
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

export function setLookStyle(m: GlMap, look: Look, dark: boolean) {
  // Terrain belongs to the map, not the style, so it would keep drawing while the new style loads, before it has
  // a projection, and MapLibre would crash. Drop it here; style.load turns it back on.
  if (m.getTerrain()) m.setTerrain(null);
  if (imagery(look)) m.setStyle(MAP_STYLE.dark, { diff: false, transformStyle: satelliteStyle });
  else m.setStyle(dark ? MAP_STYLE.dark : MAP_STYLE.light, { diff: false });
}

/** Raised terrain only once zoomed in (the first, zoomed-out frame stays light and fast); none under photoreal. */
export function syncTerrain(m: GlMap, look: Look) {
  if (!m.getSource("dem")) return;
  const want = look !== "photoreal" && m.getZoom() >= TERRAIN_MIN_ZOOM;
  if (want && !m.getTerrain()) m.setTerrain({ source: "dem", exaggeration: 1.3 });
  if (!want && m.getTerrain()) m.setTerrain(null);
}

/** Terrain, soft hill shading on the street map, 3D buildings, and a sky with haze only near the horizon. */
export function addScenery(m: GlMap, dark: boolean, look: Look) {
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
export function addRoute(m: GlMap, data: ReturnType<typeof routeFeatures>, look: Look, dark: boolean) {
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
