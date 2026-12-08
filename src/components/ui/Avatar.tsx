const PALETTE = [
  "#2547eb",
  "#db2777",
  "#16a34a",
  "#ea580c",
  "#7c3aed",
  "#0d9488",
  "#ca8a04",
  "#0891b2",
  "#be123c",
  "#4f46e5",
  "#65a30d",
  "#c026d3",
];

export const colorFor = (i: number): string => PALETTE[i % PALETTE.length] ?? "#2547eb";

export const initials = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "?";

/** Initials on the member's colour. The name is always shown nearby or given as a label, never colour alone. */
export function Avatar({
  name,
  color,
  size = 36,
  ring = false,
  label = true,
}: {
  name: string;
  color: number;
  size?: number;
  ring?: boolean;
  label?: boolean;
}) {
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label ? name : undefined}
      aria-hidden={label ? undefined : true}
      className={`inline-grid shrink-0 place-items-center rounded-full font-semibold text-white ${ring ? "ring-2 ring-surface" : ""}`}
      style={{ width: size, height: size, background: colorFor(color), fontSize: size * 0.38 }}
    >
      {initials(name)}
    </span>
  );
}
