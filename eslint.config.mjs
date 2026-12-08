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
  // Size and shape guardrails: keep modules focused and functions readable.
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "max-lines": ["error", { max: 500, skipBlankLines: true, skipComments: true }],
      "max-depth": ["error", 4],
      // Cyclomatic complexity (every branch, `?.` and `??` counts); SonarJS cognitive complexity ≤ 15 is the stricter readability gate.
      complexity: ["error", 25],
      // Functions take at most 7 positional parameters; more becomes an options object.
      "max-params": ["error", 7],
      // `== null` is the one allowed loose check: it means "null or undefined".
      eqeqeq: ["error", "always", { null: "ignore" }],
      "no-else-return": ["error", { allowElseIf: false }],
      "prefer-const": "error",
      "object-shorthand": ["error", "always"],
      "no-nested-ternary": "error",
      "no-param-reassign": ["error", { props: false }],
    },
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
  // Demo seed rows are positional on purpose: one readable line per stop and expense.
  { files: ["src/lib/data/demoSeed.ts"], rules: { "max-params": "off" } },
  // Ids and join codes are not secrets-from-RNG critical in tests; app code uses crypto.getRandomValues.
  { files: ["tests/**/*.{ts,tsx}"], rules: { "sonarjs/pseudo-random": "off" } },
];
export default config;
