import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": `${import.meta.dirname}/src` } },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/unit/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      // Logic (money engine, AI, security, data, API routes) and the React components. Only code that needs a GPU
      // or real browser geometry is left to the Playwright journeys.
      include: ["src/lib/**/*.{ts,tsx}", "src/app/api/**/*.ts", "src/proxy.ts", "src/components/**/*.tsx"],
      exclude: [
        // WebGL and map overlays require browser layout and a graphics context.
        "src/components/route/map/**",
        "src/components/route/RouteMap.tsx",
        // Pure SVG charts rely on browser geometry and are exercised on the dashboard.
        "src/components/charts/**",
        // Types only.
        "src/lib/domain/types.ts",
        // Firebase browser-SDK adapters: need a live Firebase project, so they are exercised end to end.
        "src/lib/firebase/**",
        "src/lib/data/firestoreRepo.ts",
        // Picks the adapter from the environment; the local branch is tested, the Firebase one is the line above.
        "src/lib/data/index.ts",
      ],
      reporter: ["text-summary", "json-summary", "html"],
      // Each gate sits just under the measured numbers, so any untested change fails CI (docs/TESTING.md).
      thresholds: {
        "{src/lib/**,src/app/api/**,src/proxy.ts}": {
          lines: 95,
          statements: 94,
          functions: 94,
          branches: 84,
        },
        // Screens and controls rendered in jsdom (tests/unit/screens, components*); journeys cover the rest in e2e.
        "src/components/**": { lines: 70, statements: 68, functions: 62, branches: 59 },
        "src/lib/engine/**": { lines: 99, functions: 100, branches: 92, statements: 99 },
        "src/lib/security/**": { lines: 95, functions: 100, branches: 85, statements: 95 },
        "src/app/api/**": { lines: 95, functions: 100, branches: 85, statements: 95 },
      },
    },
  },
});
