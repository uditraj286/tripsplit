import type { NextConfig } from "next";
import { API_CSP } from "./src/lib/security/csp";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The camera is used only by the receipt scanner (file input with capture), on this origin.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  // allow-popups keeps Google sign-in popups working while still isolating the browsing context
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
];

const nextConfig: NextConfig = {
  output: "standalone",
  turbopack: { root: import.meta.dirname },
  poweredByHeader: false,
  // No floating Next.js badge in development: the app is demoed from the dev server.
  devIndicators: false,
  reactStrictMode: true,
  async headers() {
    // Pages get a per-request nonce CSP from src/proxy.ts; API responses get a deny-all policy.
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/api/:path*", headers: [{ key: "Content-Security-Policy", value: API_CSP }] },
    ];
  },
};

export default nextConfig;
