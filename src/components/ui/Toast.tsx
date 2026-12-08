"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

type Tone = "info" | "error";
const Ctx = createContext<(message: string, tone?: Tone) => void>(() => {});

/** Polite live-region toasts for "Saved", "Copied" and plain-language errors. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Array<{ id: number; message: string; tone: Tone }>>([]);
  const next = useRef(0);
  const show = useCallback((message: string, tone: Tone = "info") => {
    const id = ++next.current;
    setItems((xs) => [...xs.slice(-2), { id, message, tone }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), tone === "error" ? 6000 : 3200);
  }, []);
  const value = useMemo(() => show, [show]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex flex-col items-center gap-2 px-4 sm:bottom-8"
      >
        {items.map((t) => (
          <p
            key={t.id}
            className={`animate-rise rounded-full px-5 py-3 text-label font-medium shadow-float ${t.tone === "error" ? "bg-bad text-white" : "bg-ink text-surface"}`}
          >
            {t.message}
          </p>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);

/** Message of a thrown value, for a toast. */
export const messageOf = (err: unknown): string =>
  err instanceof Error ? err.message : "Something went wrong. Please try again.";
