const DAY = 86_400_000;

/** Calendar date (YYYY-MM-DD) of an instant in the trip's time zone. */
export function dayKey(ms: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(ms);
}

/** Whole days between two YYYY-MM-DD dates (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
}

/** Every date from start to end inclusive (capped at 60 days so a typo can't build a huge chart). */
export function dateRange(start: string, end: string): string[] {
  const n = Math.max(0, Math.min(59, daysBetween(start, end)));
  const base = Date.parse(`${start}T00:00:00Z`);
  return Array.from({ length: n + 1 }, (_, i) => new Date(base + i * DAY).toISOString().slice(0, 10));
}

/** "Day 3" label for a date inside the trip (Day 1 = start date). */
export const dayNumber = (start: string, date: string): number => daysBetween(start, date) + 1;

/** Heading for a date: "Day 3" inside the trip, "Before the trip" or "After the trip" outside its dates. */
export function tripDayTitle(start: string, end: string, date: string): string {
  if (date < start) return "Before the trip";
  if (date > end) return "After the trip";
  return `Day ${dayNumber(start, date)}`;
}
