"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Ellipsis, Search } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { TRIP_NAV, tripHref } from "@/components/layout/nav";
import { ActivityBell } from "@/components/layout/ActivityBell";
import { AccountMenu } from "@/components/layout/AccountMenu";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { usePopover } from "@/components/ui/usePopover";
import { btn } from "@/components/ui/buttons";

const DIRECT = new Set(["", "route", "expenses", "settle", "assistant"]);
const OVERFLOW = TRIP_NAV.filter((item) => !DIRECT.has(item.slug));
const SECTION_DESCRIPTION: Record<string, string> = {
  balances: "Who paid and what’s owed",
  insights: "Spending trends and trip breakdowns",
  people: "Travelers, roles, and invites",
};

function TripSections({ tripId }: { tripId: string }) {
  const path = usePathname();
  const { open, setOpen, ref } = usePopover();
  const trigger = useRef<HTMLButtonElement>(null);
  const current = TRIP_NAV.find((item) => path === tripHref(tripId, item.slug));
  const moreActive = current && !DIRECT.has(current.slug);

  return (
    <nav aria-label="Trip sections" className="mx-auto hidden min-w-0 md:block">
      <div className="flex items-center gap-1 rounded-full border border-[rgb(var(--glass-edge))] bg-ink/[0.04] p-1">
        <ul className="flex min-w-0 items-center gap-0.5">
          {TRIP_NAV.filter((item) => DIRECT.has(item.slug)).map(({ slug, label, icon: Icon }) => {
            const href = tripHref(tripId, slug);
            const active = href === path;
            return (
              <li key={slug}>
                <Link
                  href={href}
                  aria-label={label}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full px-2.5 text-label font-medium transition lg:px-3 ${active ? "bg-surface text-ink shadow-card" : "text-muted hover:bg-subtle hover:text-ink"}`}
                >
                  <Icon size={17} aria-hidden="true" />
                  <span className="hidden lg:inline">{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
        <div
          ref={ref}
          className="relative shrink-0"
          onKeyDown={(event) => {
            if (event.key === "Escape" && open) trigger.current?.focus();
          }}
        >
          <button
            ref={trigger}
            type="button"
            aria-label="More"
            aria-expanded={open}
            aria-controls="desktop-trip-sections"
            title="More trip sections"
            onClick={() => setOpen(!open)}
            className={`grid size-10 place-items-center rounded-full transition hover:bg-subtle ${open || moreActive ? "bg-surface text-ink shadow-card" : "text-muted"}`}
          >
            <Ellipsis size={21} aria-hidden="true" />
          </button>
          <div
            id="desktop-trip-sections"
            hidden={!open}
            className="glass-sheet absolute right-0 top-full z-40 mt-3 w-[22.5rem] animate-rise rounded-card border border-line p-3"
          >
            <p className="px-2.5 pb-2 pt-1 text-caption font-semibold text-muted">More trip sections</p>
            <ul className="space-y-1">
              {OVERFLOW.map(({ slug, label, icon: Icon }) => {
                const href = tripHref(tripId, slug);
                return (
                  <li key={slug}>
                    <Link
                      href={href}
                      aria-label={label}
                      aria-current={href === path ? "page" : undefined}
                      onClick={() => setOpen(false)}
                      className="flex min-h-14 items-center gap-3 rounded-xl p-2.5 text-label font-medium text-ink transition hover:bg-subtle aria-[current=page]:bg-accent-soft aria-[current=page]:text-accent"
                    >
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-line bg-panel">
                        <Icon size={17} aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block">{label}</span>
                        <span className="block text-caption font-normal text-muted">
                          {SECTION_DESCRIPTION[slug]}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </nav>
  );
}

/**
 * Dashboard app bar (ADR-0012): a floating glass bar with the logo, the trip sections as a segmented pill
 * control in the middle (white pill = current page), and round search, theme, bell and account buttons.
 * Phones use the bottom tab bar for sections.
 */
export function Topbar({ tripId }: { tripId: string }) {
  return (
    <header className="no-print sticky top-0 z-30 px-3 pt-3 sm:px-5">
      <div className="glass mx-auto flex h-16 max-w-[1320px] items-center gap-3 rounded-[22px] px-3 sm:h-[4.5rem] sm:px-5">
        <Link href="/" aria-label="TripSplit home" className="shrink-0 rounded-xl">
          <Logo compact />
        </Link>
        <TripSections tripId={tripId} />
        <div className="ml-auto flex shrink-0 items-center gap-1.5 rounded-full border border-[rgb(var(--glass-edge))] bg-ink/[0.04] p-1 md:ml-0">
          <TripSearch tripId={tripId} />
          <ThemeToggle className="grid h-10 w-10 place-items-center rounded-full text-ink transition hover:bg-ink/10" />
          <ActivityBell />
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}

/** Round search button that opens a search box over this trip's expenses. */
function TripSearch({ tripId }: { tripId: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const { open, setOpen, ref } = usePopover();
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-label="Search this trip’s expenses"
        onClick={() => setOpen(!open)}
        className="grid h-10 w-10 place-items-center rounded-full text-ink transition hover:bg-ink/10"
      >
        <Search size={18} aria-hidden="true" />
      </button>
      {open && (
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            const words = q.trim();
            const query = words ? "?q=" + encodeURIComponent(words) : "";
            setOpen(false);
            router.push(tripHref(tripId, "expenses") + query);
          }}
          className="glass-sheet absolute right-0 top-full z-40 mt-3 flex w-[min(22rem,calc(100vw-2rem))] animate-rise gap-2 rounded-2xl p-2"
        >
          <label htmlFor="trip-search" className="sr-only">
            Search this trip’s expenses
          </label>
          <input
            id="trip-search"
            type="search"
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Dinner, Jaipur, Riya…"
            className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-ink/[0.04] px-3 text-[0.95rem] text-ink placeholder:text-muted focus:border-accent focus:outline-none"
          />
          <button type="submit" className={btn.primary}>
            Search
          </button>
        </form>
      )}
    </div>
  );
}
