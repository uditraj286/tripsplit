import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  // One shared test server with in-memory rate limits and caches: run tests one at a time.
  workers: 1,
  testDir: "tests/e2e",
  timeout: 45_000,
  // CI runners have no GPU, so the WebGL route map runs slower there: allow one retry (and record a trace) on CI.
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: "http://localhost:3200", trace: "on-first-retry" },
  webServer: {
    command: "npm run build && npx next start -p 3200",
    url: "http://localhost:3200",
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    // Deterministic and offline: local data mode (Firebase blanked) and no AI key (process env beats .env.local).
    env: {
      GROQ_API_KEY: "",
      GROQ_API_KEY_2: "",
      GEMINI_API_KEY: "",
      GEMINI_API_KEY_2: "",
      AI_RATE_LIMIT_PER_MIN: "1000",
      NEXT_PUBLIC_FIREBASE_API_KEY: "",
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "",
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: "",
      NEXT_PUBLIC_FIREBASE_APP_ID: "",
    },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
