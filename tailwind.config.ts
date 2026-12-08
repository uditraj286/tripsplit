import type { Config } from "tailwindcss";

/** Tokens for the night-glass dashboard look (ADR-0012), defined in globals.css. */
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: token("canvas"),
        panel: token("panel"),
        surface: token("surface"),
        subtle: token("subtle"),
        line: token("line"),
        ink: token("ink"),
        muted: token("muted"),
        accent: token("accent"),
        "accent-soft": token("accent-soft"),
        onaccent: token("on-accent"),
        good: token("good"),
        bad: token("bad"),
        warn: token("warn"),
        pink: token("pink"),
        green: token("green"),
        amber: token("amber"),
        violet: token("violet"),
        teal: token("teal"),
        lime: token("lime"),
      },
      fontSize: {
        hero: [
          "clamp(2.25rem, 5vw, 3.5rem)",
          { lineHeight: "1.05", letterSpacing: "-0.035em", fontWeight: "700" },
        ],
        display: [
          "clamp(1.6rem, 3vw, 2.1rem)",
          { lineHeight: "1.15", letterSpacing: "-0.025em", fontWeight: "600" },
        ],
        stat: [
          "clamp(2.1rem, 3.6vw, 3rem)",
          { lineHeight: "1", letterSpacing: "-0.04em", fontWeight: "500" },
        ],
        title: ["1.0625rem", { lineHeight: "1.4", letterSpacing: "-0.01em", fontWeight: "600" }],
        label: ["0.875rem", { lineHeight: "1.25rem" }],
        caption: ["0.75rem", { lineHeight: "1rem" }],
      },
      fontFamily: {
        display: ["var(--font-inter)", "ui-sans-serif", "system-ui", "sans-serif"],
        sans: [
          "var(--font-inter)",
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
      },
      borderRadius: { card: "24px", shell: "32px" },
      boxShadow: {
        card: "inset 0 1px 0 rgb(var(--glass-hi)), 0 1px 2px rgb(var(--shadow) / 0.08)",
        float: "0 24px 60px -20px rgb(var(--shadow) / 0.55), 0 2px 6px rgb(var(--shadow) / 0.1)",
        pill: "0 4px 14px -4px rgb(0 0 0 / 0.45), inset 0 1px 0 rgb(255 255 255 / 0.12)",
      },
      transitionTimingFunction: { standard: "cubic-bezier(0.2, 0, 0, 1)" },
      keyframes: {
        rise: {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "none" },
        },
        shimmer: { from: { backgroundPosition: "-200% 0" }, to: { backgroundPosition: "200% 0" } },
        caret: { "50%": { opacity: "0" } },
      },
      animation: {
        rise: "rise 320ms cubic-bezier(0.2,0,0,1) both",
        shimmer: "shimmer 1.6s linear infinite",
        caret: "caret 1s steps(1) infinite",
      },
    },
  },
  plugins: [],
};
export default config;
