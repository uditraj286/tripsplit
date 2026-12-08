import type { TravelMode } from "@/lib/domain/types";

/**
 * "Check prices" links for one leg. Live fares need paid partner access, so we open the booking site with the
 * route already filled in instead. Only place names and a date go into the link, never anything about the group.
 */
export interface BookingLink {
  label: string;
  href: string;
}

const slug = (place: string) =>
  place
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(?:^-)|(?:-$)/g, "");

const q = encodeURIComponent;

const maps = (from: string, to: string, travelmode: "driving" | "transit" | "walking"): BookingLink => ({
  label: "Google Maps",
  href: `https://www.google.com/maps/dir/?api=1&origin=${q(from)}&destination=${q(to)}&travelmode=${travelmode}`,
});

/** `date` is YYYY-MM-DD in the trip's time zone, or null when the leg has no time yet. */
export function bookingLinks(mode: TravelMode, from: string, to: string, date: string | null): BookingLink[] {
  const flights = q(date ? `Flights from ${from} to ${to} on ${date}` : `Flights from ${from} to ${to}`);
  const trains = q(`trains from ${from} to ${to}`);
  switch (mode) {
    case "flight":
      return [
        {
          label: "Google Flights",
          href: `https://www.google.com/travel/flights?q=${flights}`,
        },
      ];
    case "train":
      return [
        {
          label: "Trains on Google",
          href: `https://www.google.com/search?q=${trains}`,
        },
        { label: "IRCTC", href: "https://www.irctc.co.in/nget/train-search" },
      ];
    case "bus":
      return [{ label: "redBus", href: `https://www.redbus.in/bus-tickets/${slug(from)}-to-${slug(to)}` }];
    case "car":
    case "bike":
      return [maps(from, to, "driving")];
    case "walk":
      return [maps(from, to, "walking")];
    default:
      return [maps(from, to, "transit")];
  }
}

/** A place to book: `href` is null for app-only services, which show a short note instead. */
export interface BookingSource {
  label: string;
  href: string | null;
  note?: string;
}

const SITE: Record<string, string> = {
  confirmtkt: "https://www.confirmtkt.com/",
  abhibus: "https://www.abhibus.com/",
  skyscanner: "https://www.skyscanner.co.in/",
  mmtFlights: "https://www.makemytrip.com/flights/",
};

/** Every site worth checking for this way of travel: the main links first, then other well-known sites. */
export function sourcesFor(mode: TravelMode, from: string, to: string, date: string | null): BookingSource[] {
  const main: BookingSource[] = bookingLinks(mode, from, to, date);
  switch (mode) {
    case "train":
      return [...main, { label: "ConfirmTkt", href: SITE.confirmtkt ?? null }];
    case "bus":
      return [...main, { label: "AbhiBus", href: SITE.abhibus ?? null }];
    case "flight":
      return [
        ...main,
        { label: "Skyscanner", href: SITE.skyscanner ?? null },
        { label: "MakeMyTrip", href: SITE.mmtFlights ?? null },
      ];
    default:
      return main;
  }
}

type Point = { lat: number | null; lon: number | null };
const fixed = (n: number) => n.toFixed(5);

/**
 * Cab apps with pickup and drop already set. Only the two map points go into the link: no names, no people.
 * Rapido has no web booking link, so it is listed as app-only.
 */
export function rideLinks(from: Point, to: Point): BookingSource[] {
  const rapido: BookingSource = { label: "Rapido", href: null, note: "in the app" };
  if (from.lat === null || from.lon === null || to.lat === null || to.lon === null) return [rapido];
  const [pLat, pLon, dLat, dLon] = [fixed(from.lat), fixed(from.lon), fixed(to.lat), fixed(to.lon)];
  const uber = new URL("https://m.uber.com/ul/");
  uber.searchParams.set("action", "setPickup");
  uber.searchParams.set("pickup[latitude]", pLat);
  uber.searchParams.set("pickup[longitude]", pLon);
  uber.searchParams.set("dropoff[latitude]", dLat);
  uber.searchParams.set("dropoff[longitude]", dLon);
  const ola = new URL("https://book.olacabs.com/");
  ola.searchParams.set("pickup_lat", pLat);
  ola.searchParams.set("pickup_lng", pLon);
  ola.searchParams.set("drop_lat", dLat);
  ola.searchParams.set("drop_lng", dLon);
  return [{ label: "Uber", href: uber.toString() }, { label: "Ola", href: ola.toString() }, rapido];
}
