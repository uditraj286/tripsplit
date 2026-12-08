import { useId } from "react";

/** A smooth curve through the points: each step eases out flat and in flat, so it never overshoots the data. */
function curve(pts: readonly [number, number][]): string {
  return pts
    .map(([x, y], i) => {
      if (i === 0) return `M${x},${y}`;
      const [px, py] = pts[i - 1] ?? [x, y];
      const mx = (px + x) / 2;
      return `C${mx},${py} ${mx},${y} ${x},${y}`;
    })
    .join(" ");
}

const W = 320;
const H = 120;

/** Area chart of one site's fares over the chosen range (time on the x axis), named in words for screen readers. */
export function FareChart({
  points,
  summary,
  low,
  high,
}: {
  points: readonly { at: number; v: number }[];
  summary: string;
  low: string;
  high: string;
}) {
  const gid = useId();
  if (points.length === 0) {
    return (
      <div className="grid h-32 place-items-center rounded-xl border border-dashed border-line text-caption text-muted">
        {summary}
      </div>
    );
  }
  const first = points[0]?.at ?? 0;
  const span = Math.max(1, (points.at(-1)?.at ?? first) - first);
  const vs = points.map((p) => p.v);
  const min = Math.min(...vs);
  const flat = Math.max(...vs) === min;
  const range = Math.max(1, Math.max(...vs) - min);
  const xy: [number, number][] = points.map((p) => [
    points.length === 1 ? 0 : ((p.at - first) / span) * W,
    flat ? H / 2 : 14 + (1 - (p.v - min) / range) * (H - 34),
  ]);
  if (xy.length === 1 && xy[0]) xy.push([W, xy[0][1]]);
  const line = curve(xy);
  return (
    <figure className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="h-36 w-full"
        role="img"
        aria-label={summary}
      >
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgb(var(--accent-2))" stopOpacity="0.32" />
            <stop offset="100%" stopColor="rgb(var(--accent-2))" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${line} L${W},${H} L0,${H} Z`} fill={`url(#${gid})`} />
        <path
          d={line}
          fill="none"
          stroke="rgb(var(--accent-2))"
          strokeWidth="2.5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <figcaption className="mt-1 flex justify-between text-[0.7rem] text-muted tabular-nums">
        <span>Low {low}</span>
        <span>High {high}</span>
      </figcaption>
    </figure>
  );
}
