import Link from "next/link";
import type { ReactNode } from "react";
import { CalendarDays, Clock, MapPin, Route as RouteIcon } from "lucide-react";
import type { TripSummary } from "@/lib/data/repo";
import type { TravelPhoto } from "@/lib/imagery";
import { placePhoto, SKY_PHOTO } from "@/lib/imagery";
import { formatRange } from "@/lib/datetime";
import { daysBetween } from "@/lib/engine/time";
import { plural } from "@/lib/labels";
import { TravelImage } from "@/components/ui/TravelImage";

/** Shared glass place card (ADR-0012): photo, bold title, a badge, meta lines with icons and "|" separators, a soft chip. */
export function PlaceCard({
  photo,
  title,
  badge,
  meta,
  chip,
  priority = false,
}: {
  /** Load the photo first: set on the first card, which is often the largest thing on screen. */
  priority?: boolean;
  photo: TravelPhoto;
  title: string;
  badge?: ReactNode;
  meta: ReactNode[];
  chip?: ReactNode;
}) {
  return (
    <div className="glass-card h-full overflow-hidden rounded-card transition group-hover:-translate-y-0.5 group-hover:shadow-float">
      <div className="relative m-2 mb-0 aspect-[16/10] overflow-hidden rounded-[18px] bg-subtle">
        <TravelImage photo={photo} sizes="(max-width: 640px) 80vw, 19rem" priority={priority} />
      </div>
      <div className="space-y-1.5 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 truncate text-[1.05rem] font-bold leading-snug text-ink">{title}</h3>
          {badge}
        </div>
        {meta.map((line, i) => (
          <p key={i} className="flex min-w-0 items-center gap-1.5 truncate text-label text-muted">
            {line}
          </p>
        ))}
        {chip && (
          <p className="!mt-3 inline-flex min-h-7 items-center gap-1.5 rounded-full bg-accent-soft px-3 text-caption font-semibold text-accent">
            {chip}
          </p>
        )}
      </div>
    </div>
  );
}

export function StatusBadge({ open }: { open: boolean }) {
  return (
    <span
      className={`shrink-0 rounded-md px-2 py-0.5 text-caption font-semibold ${
        open ? "bg-[#a3e635] text-[#1a2e05]" : "bg-subtle text-muted"
      }`}
    >
      {open ? "Open" : "Settled"}
    </span>
  );
}

/** One of your trips, as a District-style card that opens the trip. */
export function TripCard({ trip: t, priority = false }: { trip: TripSummary; priority?: boolean }) {
  const days = daysBetween(t.startDate, t.endDate) + 1;
  return (
    <Link href={`/t/${t.id}`} className="group block h-full rounded-[18px]">
      <PlaceCard
        photo={placePhoto(t.destination) ?? SKY_PHOTO}
        priority={priority}
        title={t.name}
        badge={<StatusBadge open={t.status === "open"} />}
        meta={[
          <>
            <RouteIcon size={14} aria-hidden="true" className="shrink-0" />
            <span className="truncate">
              {t.origin} → {t.destination}
            </span>
          </>,
          <>
            <CalendarDays size={14} aria-hidden="true" className="shrink-0" />
            {formatRange(t.startDate, t.endDate)}
            <span aria-hidden="true" className="text-line">
              |
            </span>
            <Clock size={14} aria-hidden="true" className="shrink-0" />
            {plural(days, "day")}
          </>,
        ]}
        chip={
          <>
            <MapPin size={12} aria-hidden="true" /> {t.status === "open" ? "Open trip" : "View summary"}
          </>
        }
      />
    </Link>
  );
}
