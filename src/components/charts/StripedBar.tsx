/** Thin striped progress bar (reference "Online Payments" rows). The value is always written as text too. */
export function StripedBar({
  fraction,
  color,
  label,
  over = false,
}: {
  fraction: number;
  color: string;
  label: string;
  over?: boolean;
}) {
  const pct = Math.max(0, Math.min(1, fraction)) * 100;
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className="h-3 w-full overflow-hidden rounded-full bg-subtle"
    >
      <div
        className={`stripes h-full rounded-full transition-[width] duration-700 ease-standard ${over ? "outline outline-2 outline-bad" : ""}`}
        style={{ width: `${pct}%`, ["--hatch" as string]: `var(${color})` }}
      />
    </div>
  );
}
