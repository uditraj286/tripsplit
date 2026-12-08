/**
 * Each booking site's own logo (its official app icon, stored in /public/logos so no request leaves the app).
 * Used only next to the site's name, to point people to that site; the brands belong to their owners.
 */
const LOGOS: ReadonlyArray<readonly [RegExp, string]> = [
  [/google maps/, "google-maps"],
  [/google/, "google"],
  [/irctc/, "irctc"],
  [/redbus/, "redbus"],
  [/abhibus/, "abhibus"],
  [/confirmtkt/, "confirmtkt"],
  [/skyscanner/, "skyscanner"],
  [/makemytrip|^mmt$/, "makemytrip"],
  [/goibibo/, "goibibo"],
  [/ixigo/, "ixigo"],
  [/cleartrip/, "cleartrip"],
  [/uber/, "uber"],
  [/^ola( cabs)?$/, "ola"],
  [/rapido/, "rapido"],
];

/** The logo path for a site name such as "redBus" or "Trains on Google", or null when we have none. */
export function siteLogo(name: string): string | null {
  const key = name.trim().toLowerCase();
  const hit = LOGOS.find(([pattern]) => pattern.test(key));
  return hit ? `/logos/${hit[1]}.png` : null;
}
