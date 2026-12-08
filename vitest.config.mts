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
      include: ["src/lib/**/*.{ts,tsx}", "src/components/**/*.tsx", "src/app/api/**/*.ts", "src/proxy.ts"],
      // Types only; browser-SDK adapters are exercised end-to-end, not in jsdom.
      exclude: ["src/lib/domain/types.ts", "src/lib/firebase/**", "src/lib/data/firestoreRepo.ts"],
      thresholds: {
        lines: 90,
        functions: 85,
        branches: 80,
        statements: 88,
        "src/lib/engine/**": { lines: 98, functions: 98, branches: 92, statements: 98 },
      },
    },
  },
});
