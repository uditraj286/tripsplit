"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, type ReactNode } from "react";

/**
 * A titled row of cards that scrolls sideways with snap points, like District's carousels.
 * Arrow buttons move one screen; the row also scrolls by touch, trackpad and keyboard (Tab).
 */
export function Carousel({
  title,
  id,
  action,
  children,
}: {
  title: string;
  id: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const row = useRef<HTMLUListElement>(null);
  const move = (dir: 1 | -1) => {
    const el = row.current;
    if (!el) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: still ? "auto" : "smooth" });
  };
  return (
    <section aria-labelledby={id} className="py-8 sm:py-10">
      <div className="mb-5 flex items-end justify-between gap-4">
        <h2 id={id} className="text-display text-ink">
          {title}
        </h2>
        <div className="flex items-center gap-2">
          {action}
          <button
            type="button"
            onClick={() => move(-1)}
            aria-label={`Previous: ${title}`}
            className="hidden h-10 w-10 place-items-center rounded-full border border-[rgb(var(--glass-edge))] bg-ink/[0.04] text-ink hover:bg-ink/10 sm:grid"
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => move(1)}
            aria-label={`Next: ${title}`}
            className="hidden h-10 w-10 place-items-center rounded-full border border-[rgb(var(--glass-edge))] bg-ink/[0.04] text-ink hover:bg-ink/10 sm:grid"
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
      <ul
        ref={row}
        className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-4 px-4 pb-2 sm:-mx-1 sm:scroll-px-1 sm:px-1"
      >
        {children}
      </ul>
    </section>
  );
}

/** One carousel slot: a fixed card width so rows line up. */
export function Slide({ children }: { children: ReactNode }) {
  return <li className="w-[78%] shrink-0 snap-start sm:w-[19rem]">{children}</li>;
}
