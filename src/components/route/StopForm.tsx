"use client";

import { MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { MODES, type Stop } from "@/lib/domain/types";
import type { StopDraft } from "@/lib/data/actions";
import { MODE_LABEL } from "@/lib/labels";
import { fromLocalInput, toLocalInput } from "@/lib/datetime";
import { btn, input } from "@/components/ui/buttons";
import { ErrorNote } from "@/components/ui/States";

interface Place {
  name: string;
  label: string;
  lat: number;
  lon: number;
}

/** The form's starting values: the stop being edited, or an empty stop reached by car. */
export function draftOf(stop?: Stop): StopDraft {
  if (!stop)
    return { name: "", lat: null, lon: null, modeIn: "car", arriveAt: null, departAt: null, notes: "" };
  const { name, lat, lon, modeIn, arriveAt, departAt, notes } = stop;
  return { name, lat, lon, modeIn, arriveAt, departAt, notes };
}

/** What stops the stop from being saved, in plain words, or null. */
export function stopProblem(d: Pick<StopDraft, "name" | "arriveAt" | "departAt">): string | null {
  if (!d.name.trim()) return "Give the stop a name.";
  if (d.arriveAt && d.departAt && d.departAt < d.arriveAt) return "Departure must be after arrival.";
  return null;
}

/** "5.5 hours" or "2 days" between arriving and leaving, or null when either is missing. */
export function stayLabel(arriveAt: number | null, departAt: number | null): string | null {
  if (!arriveAt || !departAt || departAt <= arriveAt) return null;
  const hours = Math.round(((departAt - arriveAt) / 3_600_000) * 10) / 10;
  return hours >= 24 ? `${Math.round((hours / 24) * 10) / 10} days` : `${hours} hours`;
}

/** Place suggestions while a name is typed and no place is picked yet (debounced, cancelled on change). */
function usePlaceSuggestions(name: string, lat: number | null) {
  const [places, setPlaces] = useState<Place[]>([]);
  useEffect(() => {
    if (name.trim().length < 2 || lat !== null) return;
    const ctl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/geocode?q=${encodeURIComponent(name.trim())}`, { signal: ctl.signal })
        .then((r) => r.json() as Promise<{ places: Place[] }>)
        .then((j) => setPlaces(j.places))
        .catch(() => setPlaces([]));
    }, 300);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [name, lat]);
  return [places, setPlaces] as const;
}

/** Add or edit a stop: name with place search (for the map and distances), times, stay length and notes. */
export function StopForm({
  stop,
  first,
  onSave,
  busy,
}: {
  stop?: Stop;
  first: boolean;
  onSave: (d: StopDraft) => void;
  busy: boolean;
}) {
  const [d, setD] = useState<StopDraft>(() => draftOf(stop));
  const [places, setPlaces] = usePlaceSuggestions(d.name, d.lat);
  const [error, setError] = useState<string | null>(null);
  const set = (p: Partial<StopDraft>) => setD((c) => ({ ...c, ...p }));
  const submitLabel = stop ? "Save stop" : "Add stop";
  const stay = stayLabel(d.arriveAt, d.departAt);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const problem = stopProblem(d);
    if (problem) {
      setError(problem);
      return;
    }
    onSave({ ...d, name: d.name.trim() });
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="relative">
        <label htmlFor="stop-name" className="mb-1 block text-label font-medium">
          Place
        </label>
        <input
          id="stop-name"
          className={input}
          value={d.name}
          maxLength={80}
          autoComplete="off"
          placeholder="e.g. Ajmer"
          onChange={(e) => set({ name: e.target.value, lat: null, lon: null })}
          aria-describedby="stop-place-hint"
        />
        <p id="stop-place-hint" className="mt-1 text-caption text-muted">
          {d.lat !== null ? (
            <span className="inline-flex items-center gap-1">
              <MapPin size={12} aria-hidden="true" /> On the map
            </span>
          ) : (
            "Pick a suggestion to show it on the map and estimate distances."
          )}
        </p>
        {places.length > 0 && d.lat === null && (
          <ul
            className="absolute z-10 mt-1 w-full overflow-hidden rounded-2xl glass-sheet"
            aria-label="Place suggestions"
          >
            {places.map((p) => (
              <li key={`${p.lat},${p.lon}`}>
                <button
                  type="button"
                  onClick={() => {
                    set({ name: p.name, lat: p.lat, lon: p.lon });
                    setPlaces([]);
                  }}
                  className="block w-full px-4 py-3 text-left text-label hover:bg-subtle"
                >
                  {p.label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {!first && (
        <div>
          <label htmlFor="stop-mode" className="mb-1 block text-label font-medium">
            How you get here
          </label>
          <select
            id="stop-mode"
            className={input}
            value={d.modeIn}
            onChange={(e) => set({ modeIn: e.target.value as Stop["modeIn"] })}
          >
            {MODES.map((m) => (
              <option key={m} value={m}>
                {MODE_LABEL[m]}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="stop-arrive" className="mb-1 block text-label font-medium">
            Arrive
          </label>
          <input
            id="stop-arrive"
            type="datetime-local"
            className={input}
            value={d.arriveAt ? toLocalInput(d.arriveAt) : ""}
            onChange={(e) => set({ arriveAt: fromLocalInput(e.target.value) })}
          />
        </div>
        <div>
          <label htmlFor="stop-depart" className="mb-1 block text-label font-medium">
            Leave
          </label>
          <input
            id="stop-depart"
            type="datetime-local"
            className={input}
            value={d.departAt ? toLocalInput(d.departAt) : ""}
            onChange={(e) => set({ departAt: fromLocalInput(e.target.value) })}
          />
        </div>
      </div>
      {stay && <p className="text-caption text-muted">Stay: {stay}</p>}
      <div>
        <label htmlFor="stop-notes" className="mb-1 block text-label font-medium">
          Notes
        </label>
        <textarea
          id="stop-notes"
          rows={3}
          className={`${input} py-3`}
          maxLength={500}
          value={d.notes}
          onChange={(e) => set({ notes: e.target.value })}
          placeholder="Hotel name, PNR, meeting point…"
        />
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      <button type="submit" disabled={busy} className={`${btn.primary} w-full`}>
        {busy ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
