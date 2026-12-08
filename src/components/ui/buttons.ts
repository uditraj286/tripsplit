/** Shared button classes, so every button in the app looks and focuses the same. */
const base =
  "inline-flex items-center justify-center gap-2 rounded-full text-label font-medium transition duration-200 ease-standard disabled:cursor-not-allowed disabled:opacity-50 min-h-11";

export const btn = {
  /** Brand violet pill. */
  primary: `${base} bg-grad px-5 hover:brightness-110 active:scale-[0.98]`,
  accent: `${base} bg-accent px-5 text-onaccent hover:bg-accent/90 active:scale-[0.98]`,
  /** Glass pill. */
  soft: `${base} glass-chip px-4 text-ink hover:bg-ink/10`,
  ghost: `${base} px-3 text-muted hover:bg-ink/5 hover:text-ink`,
  danger: `${base} bg-bad/10 px-4 text-bad hover:bg-bad/15`,
  /** Round "…" / icon button. */
  icon: "inline-grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink transition hover:bg-ink/10",
  /** Round outlined "↗" button in a card corner (the reference's open-detail button). */
  corner:
    "inline-grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[rgb(var(--glass-edge))] bg-ink/[0.03] text-ink transition hover:bg-ink/10",
};

export const input =
  "min-h-11 w-full rounded-xl border border-line bg-ink/[0.03] px-4 text-[0.95rem] text-ink placeholder:text-muted/80 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25";
