"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ellipsis, Plus } from "lucide-react";
import { TRIP_NAV, tripHref } from "@/components/layout/nav";
import { usePopover } from "@/components/ui/usePopover";

const PRIMARY = ["", "route", "expenses", "settle"] as const;
const SHORT: Record<string, string> = {
  "": "Overview",
  route: "Route",
  expenses: "Expenses",
  settle: "Settle",
};
const tab =
  "flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[0.7rem] font-medium leading-none transition";

/**
 * Phone navigation (ADR-0012): a floating glass tab bar of labelled tabs,
 * with a raised add button in the middle and the other sections under "More".
 */
export function BottomDock({ tripId, onAdd }: { tripId: string; onAdd?: () => void }) {
  const path = usePathname();
  const { open, setOpen, ref } = usePopover();
  const items = PRIMARY.map((slug) => TRIP_NAV.find((i) => i.slug === slug)).filter((i) => i !== undefined);
  const rest = TRIP_NAV.filter((i) => !(PRIMARY as readonly string[]).includes(i.slug));
  const restActive = rest.some((i) => tripHref(tripId, i.slug) === path);
  const left = items.slice(0, 2);
  const right = items.slice(2);

  const link = (item: (typeof items)[number]) => {
    const href = tripHref(tripId, item.slug);
    const active = path === href;
    const Icon = item.icon;
    return (
      <li key={item.slug} className="flex min-w-0 flex-1">
        <Link
          href={href}
          aria-current={active ? "page" : undefined}
          className={`${tab} ${active ? "text-accent" : "text-muted hover:text-ink"}`}
        >
          <Icon size={22} strokeWidth={active ? 2.4 : 1.9} aria-hidden="true" />
          {SHORT[item.slug] ?? item.label}
        </Link>
      </li>
    );
  };

  return (
    <nav
      aria-label="Trip sections"
      className="no-print fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 rounded-[26px] glass-sheet md:hidden"
    >
      <ul className="mx-auto flex h-16 max-w-lg items-stretch px-1">
        {left.map(link)}
        {onAdd && (
          <li className="flex w-16 shrink-0 justify-center">
            <button
              type="button"
              onClick={onAdd}
              aria-label="Add expense"
              className="bg-grad -mt-5 grid h-14 w-14 place-items-center rounded-full ring-4 ring-canvas transition active:scale-95"
            >
              <Plus size={26} aria-hidden="true" />
            </button>
          </li>
        )}
        {right.map(link)}
        <li className="flex min-w-0 flex-1">
          <div ref={ref} className="relative flex min-w-0 flex-1">
            <button
              type="button"
              aria-label="More sections"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              className={`${tab} ${restActive ? "text-accent" : "text-muted hover:text-ink"}`}
            >
              <Ellipsis size={22} aria-hidden="true" />
              More
            </button>
            {open && (
              <ul className="glass-sheet absolute bottom-full right-1 mb-3 w-52 animate-rise space-y-0.5 rounded-2xl p-1.5">
                {rest.map((item) => {
                  const href = tripHref(tripId, item.slug);
                  const Icon = item.icon;
                  return (
                    <li key={item.slug}>
                      <Link
                        href={href}
                        onClick={() => setOpen(false)}
                        aria-current={path === href ? "page" : undefined}
                        className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-label hover:bg-subtle aria-[current=page]:font-semibold aria-[current=page]:text-accent"
                      >
                        <Icon size={18} aria-hidden="true" /> {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </li>
      </ul>
    </nav>
  );
}
