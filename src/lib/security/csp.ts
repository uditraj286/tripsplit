/**
 * Content-Security-Policy for every page. Scripts run only with the per-request nonce
 * (`'strict-dynamic'` lets those trusted scripts load Firebase's Google sign-in helper),
 * so there is no `'unsafe-inline'` for scripts. Only the Firebase origins sign-in and sync need, and the 3D route map's
 * tile hosts (ADR-0013), are allowed. The map renders in a Web Worker started from a blob URL.
 */
export const FIREBASE_CONNECT = [
  "https://firestore.googleapis.com",
  "https://identitytoolkit.googleapis.com",
  "https://securetoken.googleapis.com",
  "https://firebaseinstallations.googleapis.com",
  "https://*.firebaseapp.com",
] as const;

/** Map styles, vector tiles, fonts and sprites (OpenFreeMap), elevation (AWS open data), satellite imagery (Esri). */
export const MAP_CONNECT = [
  "https://tiles.openfreemap.org",
  "https://s3.amazonaws.com",
  "https://server.arcgisonline.com",
] as const;

/**
 * Google Photorealistic 3D Tiles and its Draco mesh decoder (Google's static CDN). Allowed only when a Google Maps
 * key is configured; WebAssembly compilation ('wasm-unsafe-eval') is needed by the decoder and nothing else.
 */
export const PHOTOREAL_CONNECT = ["https://tile.googleapis.com", "https://www.gstatic.com"] as const;

/** A fresh, unguessable nonce (base64 of a random UUID). */
export const makeNonce = (): string => btoa(crypto.randomUUID());

export function buildCsp(nonce: string, isDev = false, photoreal = false): string {
  const connect = [...MAP_CONNECT, ...(photoreal ? PHOTOREAL_CONNECT : [])].join(" ");
  const wasm = photoreal ? " 'wasm-unsafe-eval'" : "";
  return [
    "default-src 'self'",
    // https: is a fallback for old browsers only; browsers that support 'strict-dynamic' ignore it.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://apis.google.com${wasm}${isDev ? " 'unsafe-eval'" : ""}`,
    // Inline styles come from React style props and next/font; styles cannot run code.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https://lh3.googleusercontent.com ${connect}`,
    "font-src 'self' data:",
    `connect-src 'self' ${FIREBASE_CONNECT.join(" ")} ${connect}`,
    "worker-src 'self' blob:",
    "child-src blob:",
    "frame-src https://*.firebaseapp.com https://accounts.google.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

/** API responses are JSON or text and never render: deny everything. */
export const API_CSP = "default-src 'none'; frame-ancestors 'none'";
