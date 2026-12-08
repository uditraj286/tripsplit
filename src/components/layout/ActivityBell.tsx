"use client";

import { Bell } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useTripCtx } from "@/components/trip/TripContext";
import { nameOf } from "@/lib/data/actions";
import { timeAgo } from "@/lib/datetime";
import { usePopover } from "@/components/ui/usePopover";
import { btn } from "@/components/ui/buttons";

const seenKey = (tripId: string) => `tripsplit.seen.${tripId}`;
const noop = () => () => {};

/** Live activity feed: who added what, joined, moved a stop. A dot marks changes since you last looked. */
export function ActivityBell() {
  const { bundle, me } = useTripCtx();
  const { open, setOpen, ref } = usePopover();
  const seen = useSyncExternalStore(
    noop,
    () => Number(localStorage.getItem(seenKey(bundle.trip.id)) ?? 0),
    () => 0,
  );
  const items = [...bundle.activity].sort((a, b) => b.at - a.at).slice(0, 20);
  const fresh = items.some((a) => a.at > seen && a.actor !== me.uid);
  const toggle = () => {
    if (!open) localStorage.setItem(seenKey(bundle.trip.id), String(Date.now()));
    setOpen(!open);
  };
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={fresh ? "Trip activity, new updates" : "Trip activity"}
        className={btn.icon}
      >
        <Bell size={18} aria-hidden="true" />
        {fresh && (
          <span className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-[#ff5a36] ring-2 ring-surface" />
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-[min(22rem,calc(100vw-2rem))] animate-rise rounded-3xl glass-sheet p-3">
          <p className="px-2 pb-2 text-label font-medium">Trip activity</p>
          {items.length === 0 ? (
            <p className="px-2 pb-2 text-label text-muted">Nothing yet.</p>
          ) : (
            <ul className="max-h-80 space-y-1 overflow-y-auto">
              {items.map((a) => (
                <li key={a.id} className="rounded-2xl px-2 py-2 text-label hover:bg-subtle">
                  <span className="font-medium">{a.actor === me.uid ? "You" : nameOf(bundle, a.actor)}</span>{" "}
                  {a.text}
                  <span className="block text-caption text-muted">{timeAgo(a.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
