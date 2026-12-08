import type { TravelMode } from "@/lib/domain/types";

/** A generated travel photo (see scripts/optimize-images.mjs). `src` is ≤1280 px wide, `small` ≤640 px. */
export interface TravelPhoto {
  src: string;
  small: string;
  alt: string;
  width: number;
  height: number;
}

const photo = (path: string, alt: string, width = 1280, height = 853): TravelPhoto => ({
  src: `/img/${path}.webp`,
  small: `/img/${path}-640.webp`,
  alt,
  width,
  height,
});

export const MODE_PHOTO: Record<TravelMode, TravelPhoto> = {
  flight: photo("modes/flight", "A passenger jet flying towards the camera at sunset"),
  train: photo("modes/train", "A long passenger train curving through hazy countryside"),
  car: photo("modes/car", "A car on an empty desert highway"),
  bus: photo("modes/bus", "A coach on a winding mountain road"),
  bike: photo("modes/bike", "A scooter parked in an old-city lane"),
  ferry: photo("modes/ferry", "A small ferry crossing a calm lake at dusk"),
  metro: photo("modes/metro", "A metro train on an elevated track above the city"),
  walk: photo("modes/walk", "A stone path along old fort walls"),
};

const PLACE_PHOTO: Record<string, TravelPhoto> = {
  jaipur: photo("places/jaipur", "Pink sandstone palace facade in Jaipur"),
  ajmer: photo("places/ajmer", "A lake ringed by hills in Ajmer"),
  pushkar: photo("places/pushkar", "Temples and ghats on Pushkar lake at sunset"),
  udaipur: photo("places/udaipur", "A white palace on Lake Pichola, Udaipur"),
};

export const HERO_PHOTO = photo("ui/hero", "A city skyline and tower at sunset", 1024, 1536);
export const SKY_PHOTO = photo("ui/empty", "", 1280, 853);

/** "Jaipur, Rajasthan" → the Jaipur photo. Unknown places get null, so callers show a sky gradient instead. */
export function placePhoto(name: string): TravelPhoto | null {
  const key = name.toLowerCase().split(/[,(]/)[0]?.trim() ?? "";
  return PLACE_PHOTO[key] ?? null;
}
