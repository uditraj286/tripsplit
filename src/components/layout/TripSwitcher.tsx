"use client";

import Link from "next/link";
import { Check, ChevronDown, MapPin, Plus } from "lucide-react";
import { useTripCtx } from "@/components/trip/TripContext";
import { useMyTrips } from "@/lib/data/hooks";
import { formatRange } from "@/lib/datetime";
import { usePopover } from "@/components/ui/usePopover";

/** The current trip as a picker, like District's location picker: name, the route underneath, a menu of your trips. */
export function TripSwitcher() {
  const { bundle } = useTripCtx();
  const trips = useMyTrips();
  const { open, setOpen, ref } = usePopover();
  const t = bundle.trip;
  return (
    <div ref={ref} className="relative min-w-0">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen(!open)}
        className="flex min-h-11 min-w-0 items-center gap-2 rounded-xl px-1.5 text-left transition hover:bg-ink/5"
      >
        <MapPin size={20} aria-hidden="true" className="shrink-0 text-accent" />
        <span className="min-w-0">
          <span className="block truncate text-[0.95rem] font-semibold leading-tight text-ink">{t.name}</span>
          <span className="block truncate text-caption text-muted">
            {t.origin} → {t.destination}
          </span>
        </span>
        <ChevronDown size={16} aria-hidden="true" className="shrink-0 text-muted" />
        <span className="sr-only">, switch trip</span>
      </button>
      {open && (
        <div className="glass-sheet absolute left-0 top-full z-40 mt-2 w-[min(20rem,calc(100vw-2rem))] animate-rise rounded-2xl p-2">
          <p className="px-3 pb-1 pt-2 text-caption font-medium uppercase tracking-wide text-muted">
            Your trips
          </p>
          <ul className="max-h-72 overflow-y-auto">
            {(trips ?? []).map((trip) => (
              <li key={trip.id}>
                <Link
                  href={`/t/${trip.id}`}
                  onClick={() => setOpen(false)}
                  aria-current={trip.id === t.id ? "page" : undefined}
                  className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-ink/5"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-label font-medium">{trip.name}</span>
                    <span className="block truncate text-caption text-muted">
                      {trip.origin} → {trip.destination} · {formatRange(trip.startDate, trip.endDate)}
                    </span>
                  </span>
                  {trip.id === t.id && <Check size={16} aria-hidden="true" className="text-accent" />}
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href="/"
            onClick={() => setOpen(false)}
            className="mt-1 flex items-center gap-2 rounded-xl border-t border-line px-3 py-2.5 text-label font-medium text-accent hover:bg-ink/5"
          >
            <Plus size={16} aria-hidden="true" /> Plan or join another trip
          </Link>
        </div>
      )}
    </div>
  );
}
