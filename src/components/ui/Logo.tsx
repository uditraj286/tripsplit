import { useId } from "react";

/**
 * The TripSplit logo: an orange tile with a white road sweeping up to a plane over a red horizon, and the
 * wordmark "Trip" (ink: navy in light mode, white in dark) + "Split" (orange). `compact` hides the word on phones.
 */
export function Logo({ className = "", compact = false }: { className?: string; compact?: boolean }) {
  const id = useId();
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <svg viewBox="0 0 64 64" className="h-9 w-9 shrink-0" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}-tile`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ff9a12" />
            <stop offset="0.6" stopColor="#ff5d1f" />
            <stop offset="1" stopColor="#f2431f" />
          </linearGradient>
          <clipPath id={`${id}-clip`}>
            <rect width="64" height="64" rx="16" />
          </clipPath>
        </defs>
        <g clipPath={`url(#${id}-clip)`}>
          <rect width="64" height="64" fill={`url(#${id}-tile)`} />
          <ellipse cx="46" cy="64" rx="30" ry="14" fill="#ee2b24" />
          <path
            d="M6 28.5C15 24.5 31 23.6 45 23.2 31 28 22.5 38 21 64H8.5C10 47 16.5 36.5 29 29.3 21.5 30.2 13.5 30.6 6 28.5Z"
            fill="#fff"
          />
          <path
            transform="translate(40.5 6) scale(0.86)"
            d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"
            fill="#fff"
          />
        </g>
      </svg>
      <span
        className={`text-[1.4rem] font-extrabold tracking-[-0.035em] ${compact ? "hidden sm:inline" : ""}`}
      >
        <span className="text-ink">Trip</span>
        <span className="text-[#f2541b] dark:text-[#ff7a2e]">Split</span>
      </span>
    </span>
  );
}
