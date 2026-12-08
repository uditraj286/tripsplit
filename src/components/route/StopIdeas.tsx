"use client";

import { Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { getTravelIdeas } from "@/lib/ai/travelClient";
import type { TravelIdeas } from "@/lib/ai/schemas";
import { Dialog } from "@/components/ui/Dialog";
import { AiThinking } from "@/components/ai/AiThinking";
import { runInBackground } from "@/lib/async";

const IDEAS_SOURCE: Record<TravelIdeas["source"], string> = {
  ai: "Live from a web search. Check opening times before you go.",
  model: "Suggested by the AI model. Check opening times before you go.",
  curated: "From TripSplit’s travel notes.",
};

/** One request per place and stay length, shared by hover-prefetch and the dialog, so opening feels instant. */
const pending = new Map<string, Promise<TravelIdeas>>();
function fetchIdeas(place: string, days: number): Promise<TravelIdeas> {
  const key = `${place.toLowerCase()}|${days}`;
  let p = pending.get(key);
  if (!p) {
    p = getTravelIdeas(place, days).then((result) => {
      if (result.source !== "ai") pending.delete(key);
      return result;
    });
    pending.set(key, p);
  }
  return p;
}

/** Places to see, local food and the best time to visit one stop (AI with live web search, curated notes as the fallback). `autoOpen` opens it from a recommendation link. */
export function StopIdeas({
  place,
  days,
  autoOpen = false,
}: {
  place: string;
  days: number;
  autoOpen?: boolean;
}) {
  const [open, setOpen] = useState(autoOpen);
  const [data, setData] = useState<TravelIdeas | null>(null);
  useEffect(() => {
    if (!open || data) return;
    let gone = false;
    fetchIdeas(place, days).then(
      (d) => !gone && setData(d),
      () => undefined,
    );
    return () => {
      gone = true;
    };
  }, [open, data, place, days]);
  const load = () => setOpen(true);
  return (
    <>
      <button
        type="button"
        onClick={load}
        onPointerEnter={() => runInBackground(fetchIdeas(place, days))}
        onFocus={() => runInBackground(fetchIdeas(place, days))}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-accent-soft px-3 text-caption font-medium text-accent"
      >
        <Sparkles size={13} aria-hidden="true" /> Ideas
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`Ideas for ${place}`}>
        {!data && (
          <div className="space-y-4">
            <AiThinking label={`Finding ideas for ${place}`} />
            <div aria-hidden="true" className="ai-placeholder space-y-3 rounded-2xl border border-line p-4">
              <div className="h-3 w-1/3 rounded-full bg-line" />
              <div className="h-3 w-4/5 rounded-full bg-line" />
              <div className="h-3 w-2/3 rounded-full bg-line" />
            </div>
          </div>
        )}
        {data && (
          <div className="space-y-5">
            <section>
              <h3 className="mb-2 font-medium">Places to visit</h3>
              <ul className="space-y-2">
                {data.data.see.map((s, k) => (
                  <li
                    key={s.name}
                    className="animate-rise rounded-2xl glass-card p-3"
                    style={{ animationDelay: `${k * 80}ms` }}
                  >
                    <b>{s.name}</b>
                    <span className="block text-label text-muted">{s.why}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h3 className="mb-2 font-medium">Local food</h3>
              <ul className="space-y-2">
                {data.data.eat.map((s, k) => (
                  <li
                    key={s.name}
                    className="animate-rise rounded-2xl glass-card p-3"
                    style={{ animationDelay: `${240 + k * 80}ms` }}
                  >
                    <b>{s.name}</b>
                    <span className="block text-label text-muted">{s.why}</span>
                  </li>
                ))}
              </ul>
            </section>
            <p className="text-label">
              <b>Best time:</b> {data.data.bestTime}
            </p>
            <p className="text-label">
              <b>Tip:</b> {data.data.tip}
            </p>
            <p className="text-caption text-muted">{IDEAS_SOURCE[data.source]}</p>
          </div>
        )}
      </Dialog>
    </>
  );
}
