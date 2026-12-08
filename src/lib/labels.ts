import type { Category, TravelMode } from "@/lib/domain/types";

export const CATEGORY_LABEL: Record<Category, string> = {
  stay: "Stay",
  food: "Food",
  transport: "Transport",
  activities: "Activities",
  shopping: "Shopping",
  other: "Other",
};

export const MODE_LABEL: Record<TravelMode, string> = {
  car: "Car / cab",
  bus: "Bus",
  train: "Train",
  flight: "Flight",
  bike: "Bike / two-wheeler",
  walk: "Walking",
  ferry: "Ferry",
  metro: "Metro",
};

/** Colour class for a balance. Never the only signal: the amount always carries a + or − sign too. */
export function netTone(net: number): string {
  if (net > 0) return "text-good";
  if (net < 0) return "text-bad";
  return "text-ink";
}

export function netWords(net: number): string {
  if (net > 0) return "is owed by the group";
  if (net < 0) return "owes the group";
  return "is all square";
}

/** Plural-aware count: plural(3, "expense") → "3 expenses". */
export function plural(n: number, word: string, many = `${word}s`): string {
  return `${n} ${n === 1 ? word : many}`;
}
