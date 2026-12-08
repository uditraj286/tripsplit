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
      // The unit-coverage gate covers the logic: money engine, AI, security, data layer, helpers and every API
      // route. React components are covered by the Playwright journeys and axe scans (tests/e2e), which drive
      // them in a real browser; jsdom tests of canvas maps and charts would prove little. See docs/TESTING.md.
      include: ["src/lib/**/*.{ts,tsx}", "src/app/api/**/*.ts", "src/proxy.ts"],
      exclude: [
        // Types only.
        "src/lib/domain/types.ts",
        // Firebase browser-SDK adapters: need a live Firebase project, so they are exercised end to end.
        "src/lib/firebase/**",
        "src/lib/data/firestoreRepo.ts",
        // Picks the adapter from the environment; the local branch is tested, the Firebase one is the line above.
        "src/lib/data/index.ts",
      ],
      reporter: ["text-summary", "json-summary", "html"],
      // Set just under the measured numbers (97 / 95 / 96 / 86), so any untested change fails CI.
      thresholds: {
        lines: 95,
        statements: 94,
        functions: 94,
        branches: 84,
        "src/lib/engine/**": { lines: 99, functions: 100, branches: 92, statements: 99 },
        "src/lib/security/**": { lines: 95, functions: 100, branches: 85, statements: 95 },
        "src/app/api/**": { lines: 95, functions: 100, branches: 85, statements: 95 },
      },
    },
  },
});
