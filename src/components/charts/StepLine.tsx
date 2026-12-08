/**
 * Day-by-day spending as a stepped line over a hatched fill (the reference "Retention" card).
 * A visually hidden table carries the same numbers for screen readers.
 */
export function StepLine({
  points,
  format,
  caption,
}: {
  points: Array<{ label: string; value: number }>;
  format: (v: number) => string;
  caption: string;
}) {
  const W = 360;
  const H = 220;
  const max = Math.max(1, ...points.map((p) => p.value));
  const step = W / Math.max(points.length, 1);
  const y = (v: number) => H - 12 - (v / max) * (H - 40);
  let d = "";
  points.forEach((p, i) => {
    const x0 = i * step;
    d += `${i === 0 ? "M" : "L"}${x0},${y(p.value)} L${x0 + step},${y(p.value)} `;
  });
  const area = `${d} L${W},${H} L0,${H} Z`;
  const peak = points.reduce((b, p, i) => (p.value > (points[b]?.value ?? -1) ? i : b), 0);
  const pk = points[peak];
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H + 24}`} className="h-auto w-full" role="img" aria-label={caption}>
        <defs>
          <pattern
            id="step-hatch"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(90)"
          >
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="6"
              stroke="rgb(var(--pink))"
              strokeOpacity="0.22"
              strokeWidth="2"
            />
          </pattern>
        </defs>
        <path d={area} fill="url(#step-hatch)" />
        <path d={d} fill="none" stroke="rgb(var(--pink))" strokeWidth="3" strokeLinejoin="round" />
        {pk && pk.value > 0 && (
          <g>
            <circle cx={peak * step + step / 2} cy={y(pk.value)} r="5" fill="rgb(var(--pink))" />
            <rect
              x={Math.min(W - 92, Math.max(0, peak * step + step / 2 - 46))}
              y={Math.max(0, y(pk.value) - 38)}
              width="92"
              height="26"
              rx="13"
              fill="rgb(var(--surface))"
              stroke="rgb(var(--line))"
            />
            <text
              x={Math.min(W - 46, Math.max(46, peak * step + step / 2))}
              y={Math.max(17, y(pk.value) - 21)}
              textAnchor="middle"
              fontSize="12"
              fontWeight="600"
              fill="rgb(var(--ink))"
            >
              {format(pk.value)}
            </text>
          </g>
        )}
        {points.map((p, i) => (
          <text
            key={p.label}
            x={i * step + step / 2}
            y={H + 18}
            textAnchor="middle"
            fontSize="12"
            fill="rgb(var(--muted))"
          >
            {p.label}
          </text>
        ))}
      </svg>
      <figcaption className="sr-only">
        <table>
          <caption>{caption}</caption>
          <tbody>
            {points.map((p) => (
              <tr key={p.label}>
                <th scope="row">{p.label}</th>
                <td>{format(p.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  );
}
