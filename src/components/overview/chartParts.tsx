/** Small chart helpers shared by the overview cards. */

/** "9 Dec" stacks as "9" over "Dec" so it never wraps sideways. */
export function DayLabel({ label }: { label: string }) {
  const [day, month] = label.split(" ");
  return (
    <span className="flex flex-col items-center">
      <span>{day}</span>
      <span className="text-[9px] uppercase tracking-wide opacity-70">{month}</span>
    </span>
  );
}

// Horizontal tangents preserve the shape of the daily totals without overshooting the values.
export function spendCurve(points: { x: number; y: number }[]) {
  return points
    .map((point, index) => {
      const prev = points[index - 1];
      if (!prev) return `M${point.x},${point.y}`;
      const mid = (prev.x + point.x) / 2;
      return `C${mid},${prev.y} ${mid},${point.y} ${point.x},${point.y}`;
    })
    .join(" ");
}

/** Round the top of the scale to a readable amount in the trip currency. */
export function spendScale(peak: number) {
  const unit = 10 ** Math.floor(Math.log10(peak));
  const step = [1, 2, 2.5, 5, 10].find((value) => value * unit >= peak) ?? 10;
  return step * unit;
}
