const BACKUP_DELAY_MS = 3_000;

type RequestOptions<K, T> = {
  deadline: number;
  attemptMs: number;
  request: (key: K, signal: AbortSignal) => Promise<T | null>;
  onFailure: (key: K, error: unknown) => void;
  /** Start the next candidate after 3 s if the first is slow. Off for web searches, which cost many tokens. */
  hedge?: boolean;
};

/**
 * Try candidates in order; the next starts at once when one fails, or after 3 s when one stalls (if `hedge`).
 * Validation happens inside each request before it can win.
 */
export function firstValid<K, T>(keys: readonly K[], options: RequestOptions<K, T>): Promise<T | null> {
  return new Promise((resolve) => {
    let next = 0;
    let finished = false;
    let backup: ReturnType<typeof setTimeout> | undefined;
    const active = new Map<AbortController, ReturnType<typeof setTimeout>>();

    function finish(value: T | null) {
      if (finished) return;
      finished = true;
      clearTimeout(backup);
      for (const [controller, timer] of active) {
        clearTimeout(timer);
        controller.abort();
      }
      active.clear();
      resolve(value);
    }

    function start() {
      clearTimeout(backup);
      if (finished) return;
      const key = keys[next++];
      const remaining = options.deadline - Date.now();
      if (!key || remaining <= 0) {
        if (active.size === 0) finish(null);
        return;
      }

      const controller = new AbortController();
      const complete = (value: T | null, error?: unknown) => {
        const timer = active.get(controller);
        if (timer === undefined) return;
        clearTimeout(timer);
        active.delete(controller);
        if (value !== null) {
          finish(value);
          return;
        }
        controller.abort();
        if (error !== undefined) options.onFailure(key, error);
        if (next < keys.length) start();
        else if (active.size === 0) finish(null);
      };

      const timeout = setTimeout(
        () => complete(null, new Error("AI request timed out")),
        Math.min(remaining, options.attemptMs),
      );
      active.set(controller, timeout);
      options.request(key, controller.signal).then(complete, (error: unknown) => complete(null, error));
      if (options.hedge !== false && next < keys.length && remaining > BACKUP_DELAY_MS)
        backup = setTimeout(start, BACKUP_DELAY_MS);
    }

    start();
  });
}
