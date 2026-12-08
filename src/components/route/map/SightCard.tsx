"use client";

import { ExternalLink, X } from "lucide-react";
import type { Sight } from "@/lib/places/sights";
import { walkMinutes } from "@/lib/places/sights";
import { formatKm } from "@/lib/map3d";
import { KIND_ICON, KIND_LABEL } from "@/components/route/map/kinds";

/** The floating card for a sight: what it is, how far from the stop, and a link to read more. */
export function SightCard({ sight, from, onClose }: { sight: Sight; from: string; onClose: () => void }) {
  const Icon = KIND_ICON[sight.kind];
  return (
    <section
      aria-label={sight.name}
      className="ts-card-in absolute inset-x-3 bottom-24 z-20 mx-auto max-w-[23rem] rounded-[28px] bg-white p-3 text-[#141414] shadow-[0_24px_60px_-20px_rgb(0_0_0/0.55)]"
    >
      <div className="flex gap-3">
        <span
          aria-hidden="true"
          className="grid h-16 w-16 shrink-0 place-items-center rounded-[20px] bg-amber-100 text-amber-700"
        >
          <Icon size={26} />
        </span>
        <div className="min-w-0 flex-1 py-1 pr-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-2 text-[1.1rem] font-semibold leading-tight">{sight.name}</h3>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#f1f1f1] px-2.5 py-1 text-[0.75rem] font-medium">
              <Icon size={12} aria-hidden="true" />
              {KIND_LABEL[sight.kind]}
            </span>
          </div>
          {sight.about && <p className="mt-1 line-clamp-2 text-[0.8rem] text-[#5c5c5c]">{sight.about}</p>}
          <p className="mt-2 text-[0.85rem] font-medium">
            {formatKm(sight.km)}
            <span className="text-[#5c5c5c]">
              {" "}
              · {walkMinutes(sight.km)} min walk from {from}
            </span>
          </p>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between px-1">
        <p className="text-[0.7rem] text-[#5c5c5c]">Source: Wikipedia</p>
        <a
          href={sight.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-amber-400 px-3 text-[0.8rem] font-semibold text-[#1c0a00]"
        >
          Read more <ExternalLink size={13} aria-hidden="true" />
        </a>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close sight details"
        className="ts-glass absolute -bottom-5 left-1/2 grid h-10 w-10 -translate-x-1/2 place-items-center rounded-full"
      >
        <X size={18} aria-hidden="true" />
      </button>
    </section>
  );
}
