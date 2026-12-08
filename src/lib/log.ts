/**
 * The app's only logger. Messages are trimmed so upstream error bodies can't flood logs,
 * and callers pass only an error message — never keys, request bodies or household data.
 * Silent under tests so expected failures don't clutter output.
 */
const MAX = 160;

export function logWarn(scope: string, message: string): void {
  if (process.env.NODE_ENV === "test") return;
  console.warn(`[tripsplit:${scope}] ${message.slice(0, MAX)}`);
}

export function logError(scope: string, message: string): void {
  if (process.env.NODE_ENV === "test") return;
  console.error(`[tripsplit:${scope}] ${message.slice(0, MAX)}`);
}

/** Message of an unknown thrown value. */
export const errorMessage = (err: unknown): string => (err instanceof Error ? err.message : String(err));
