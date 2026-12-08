/**
 * Columns of dots (the reference "Transactions" card): one column per item, dot count proportional to value,
 * the peak column in a strong colour. Labelled with words for screen readers.
 */
export function DotMatrix({
  items,
  color,
  caption,
}: {
  items: Array<{ label: string; value: number }>;
  color: string;
  caption: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  const peak = items.reduce((b, it, i) => (it.value > (items[b]?.value ?? -1) ? i : b), 0);
  const ROWS = 5;
  return (
    <div
      role="img"
      aria-label={caption + ": " + items.map((i) => `${i.label} ${i.value}`).join(", ")}
      className="flex items-end gap-1.5"
    >
      {items.map((it, i) => {
        const dots = it.value === 0 ? 1 : Math.max(1, Math.round((it.value / max) * ROWS));
        const strong = i === peak && it.value > 0;
        return (
          <div key={it.label} className="flex flex-col-reverse gap-1">
            {Array.from({ length: dots }, (_, k) => (
              <span
                key={k}
                className="block h-3 w-3 rounded-full"
                style={{ background: `rgb(var(${color}) / ${dotAlpha(strong, it.value)})` }}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}

function dotAlpha(strong: boolean, value: number): number {
  if (strong) return 1;
  return value === 0 ? 0.18 : 0.45;
}
