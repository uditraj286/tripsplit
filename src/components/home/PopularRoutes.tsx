import { Clock, Route as RouteIcon, Sparkles, Users } from "lucide-react";
import { MODE_ICON } from "@/components/route/ModeIcon";
import { formatDuration } from "@/lib/engine/route";
import { placePhoto, SKY_PHOTO } from "@/lib/imagery";
import { estimateLeg } from "@/lib/places";
import type { TravelMode } from "@/lib/domain/types";
import { Carousel, Slide } from "@/components/home/Carousel";
import { PlaceCard } from "@/components/home/TripCards";
import type { Prefill } from "@/components/home/PlanTripWidget";

const ROUTES: Array<{ from: string; to: string; mode: TravelMode; label: string }> = [
  { from: "Delhi", to: "Jaipur", mode: "train", label: "Train" },
  { from: "Jaipur", to: "Udaipur", mode: "car", label: "Car / cab" },
  { from: "Jaipur", to: "Ajmer", mode: "bus", label: "Bus" },
  { from: "Ajmer", to: "Pushkar", mode: "car", label: "Car / cab" },
];

/**
 * "Popular routes" as a District-style carousel. The first card opens the demo trip; the others fill the
 * Plan a trip form. Distances and times come from the route engine's mode facts, not made up.
 */
export function PopularRoutes({
  onPick,
  onDemo,
  demoBusy,
}: {
  onPick: (p: Prefill) => void;
  onDemo: () => void;
  demoBusy: boolean;
}) {
  return (
    <Carousel id="popular" title="Popular routes to start from">
      <Slide>
        <button
          type="button"
          onClick={onDemo}
          disabled={demoBusy}
          className="group block h-full w-full rounded-[18px] text-left disabled:opacity-60"
        >
          <PlaceCard
            photo={placePhoto("Pushkar") ?? SKY_PHOTO}
            priority
            title="Rajasthan circuit"
            badge={
              <span className="shrink-0 rounded-md bg-accent px-2 py-0.5 text-caption font-semibold text-onaccent">
                Demo
              </span>
            }
            meta={[
              <>
                <RouteIcon size={14} aria-hidden="true" className="shrink-0" /> Delhi → Udaipur
                <span aria-hidden="true" className="text-line">
                  |
                </span>
                5 stops
              </>,
              <>
                <Users size={14} aria-hidden="true" className="shrink-0" /> 4 friends, one joins on Day 4
              </>,
            ]}
            chip={
              <>
                <Sparkles size={12} aria-hidden="true" /> {demoBusy ? "Setting up…" : "Open the demo trip"}
              </>
            }
          />
        </button>
      </Slide>
      {ROUTES.map((r) => {
        const est = estimateLeg(r.from, r.to, r.mode);
        const Icon = MODE_ICON[r.mode];
        return (
          <Slide key={`${r.from}-${r.to}`}>
            <button
              type="button"
              onClick={() => onPick({ origin: r.from, destination: r.to, mode: r.mode })}
              className="group block h-full w-full rounded-[18px] text-left"
            >
              <PlaceCard
                photo={placePhoto(r.to) ?? SKY_PHOTO}
                title={r.to}
                meta={[
                  <>
                    <RouteIcon size={14} aria-hidden="true" className="shrink-0" /> From {r.from}
                    {est && (
                      <>
                        <span aria-hidden="true" className="text-line">
                          |
                        </span>
                        ~{est.km} km
                      </>
                    )}
                  </>,
                  <>
                    <Icon size={14} aria-hidden="true" className="shrink-0" /> {r.label}
                    {est && (
                      <>
                        <span aria-hidden="true" className="text-line">
                          |
                        </span>
                        <Clock size={14} aria-hidden="true" className="shrink-0" /> ~
                        {formatDuration(est.minutes)}
                      </>
                    )}
                  </>,
                ]}
                chip={<>Plan this trip</>}
              />
            </button>
          </Slide>
        );
      })}
    </Carousel>
  );
}
