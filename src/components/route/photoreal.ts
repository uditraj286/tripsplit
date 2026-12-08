import type { Map as GlMap } from "maplibre-gl";
import { GOOGLE_3D_TILES } from "@/lib/map3d";

/**
 * Google Photorealistic 3D Tiles over the MapLibre map (ADR-0013), drawn by deck.gl in the map's own WebGL
 * context, so pins and the route stay on top. Everything here loads only when a Google Maps key is set and the
 * person picks "3D city", so nobody else downloads it.
 *
 * Google's meshes are Draco-compressed. Our CSP blocks inline scripts, so the decoder is loaded with a normal
 * <script src> from Google's static CDN and handed to loaders.gl, which then never injects inline code.
 */
const DRACO = "https://www.gstatic.com/draco/versioned/decoders/1.5.6";

type DracoFactory = (opts: object) => unknown;
let draco: Promise<{ createDecoderModule: (opts: object) => unknown }> | null = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Could not load the 3D decoder."));
    document.head.append(s);
  });
}

function dracoModule() {
  draco ??= Promise.all([
    loadScript(`${DRACO}/draco_wasm_wrapper.js`),
    fetch(`${DRACO}/draco_decoder.wasm`).then((r) => r.arrayBuffer()),
  ]).then(([, wasmBinary]) => {
    const factory = (window as unknown as { DracoDecoderModule: DracoFactory }).DracoDecoderModule;
    return { createDecoderModule: (opts: object) => factory({ ...opts, wasmBinary }) };
  });
  return draco;
}

type TileWithCopyright = { content?: { gltf?: { asset?: { copyright?: string } } } };

/** Add the photoreal layer under the route; returns a function that removes it. */
export async function addPhotoreal(
  m: GlMap,
  key: string,
  onCredits: (credits: string) => void,
): Promise<() => void> {
  const [{ MapboxOverlay }, { Tile3DLayer }, { Tiles3DLoader }, draco3d] = await Promise.all([
    import("@deck.gl/mapbox"),
    import("@deck.gl/geo-layers"),
    import("@loaders.gl/3d-tiles"),
    dracoModule(),
  ]);
  const credits = new Map<string, number>();
  const layer = new Tile3DLayer({
    id: "ts-google-3d",
    data: GOOGLE_3D_TILES,
    loader: Tiles3DLoader,
    beforeId: m.getLayer("ts-route-casing") ? "ts-route-casing" : undefined,
    loadOptions: {
      worker: false,
      modules: { draco3d },
      fetch: { headers: { "X-GOOG-API-KEY": key } },
    },
    onTileLoad: (tile: unknown) => {
      // Google requires its data providers to be credited on screen, most frequent first.
      const text = (tile as TileWithCopyright).content?.gltf?.asset?.copyright;
      text?.split(";").forEach((c) => credits.set(c.trim(), (credits.get(c.trim()) ?? 0) + 1));
      onCredits(
        [...credits]
          .sort((a, b) => b[1] - a[1])
          .map(([c]) => c)
          .filter(Boolean)
          .join("; "),
      );
    },
  });
  const overlay = new MapboxOverlay({ interleaved: true, layers: [layer] });
  m.addControl(overlay as unknown as Parameters<GlMap["addControl"]>[0]);
  return () => {
    if (m.hasControl(overlay as unknown as Parameters<GlMap["hasControl"]>[0])) {
      m.removeControl(overlay as unknown as Parameters<GlMap["removeControl"]>[0]);
    }
  };
}
