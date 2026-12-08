import next from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import sonarjs from "eslint-plugin-sonarjs";

const config = [
  ...next,
  ...nextTs,
  // SonarJS code-smell rules (nested conditionals, complexity, unsafe regexes…) for app code.
  {
    ...sonarjs.configs.recommended,
    files: ["src/**/*.{ts,tsx}"],
    rules: { ...sonarjs.configs.recommended.rules, "sonarjs/cognitive-complexity": ["error", 15] },
  },
  { ignores: [".next/**", "node_modules/**", "coverage/**", "playwright-report/**", "next-env.d.ts"] },
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "no-console": "error",
    },
  },
  // The logger is the one place allowed to write to the console.
  { files: ["src/lib/log.ts"], rules: { "no-console": "off" } },
  // Ids and join codes are not secrets-from-RNG critical in tests; app code uses crypto.getRandomValues.
  { files: ["tests/**/*.{ts,tsx}"], rules: { "sonarjs/pseudo-random": "off" } },
];
export default config;
