"use client";

import { useId, useState, type ReactNode } from "react";
import { ArrowLeftRight, Check, MapPin } from "lucide-react";
import { CURRENCIES, type Currency, type TravelMode } from "@/lib/domain/types";
import type { NewTripInput } from "@/lib/data/actions";
import { findPlace, KNOWN_PLACES } from "@/lib/places";
import { MODE_ICON } from "@/components/route/ModeIcon";
import { ErrorNote } from "@/components/ui/States";

const MODES: Array<{ mode: TravelMode; label: string }> = [
  { mode: "train", label: "Train" },
  { mode: "flight", label: "Flight" },
  { mode: "bus", label: "Bus" },
  { mode: "car", label: "Car / cab" },
  { mode: "bike", label: "Bike" },
];

const today = () => new Date().toISOString().slice(0, 10);
const plus = (d: string, n: number) =>
  new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export interface Prefill {
  origin: string;
  destination: string;
  mode?: TravelMode;
}

/**
 * "Plan a trip" as a glass search card (ADR-0012): pill mode tabs on top, big-value fields
 * (FROM, TO, dates, your name) as glass cells, and one violet button.
 * Known cities land on the map straight away; others can be placed on the Route page.
 */
export function PlanTripWidget({
  defaultName,
  prefill,
  onCreate,
}: {
  defaultName: string;
  prefill?: Prefill;
  onCreate: (t: NewTripInput, myName: string) => Promise<void>;
}) {
  const listId = useId();
  const [mode, setMode] = useState<TravelMode>(prefill?.mode ?? "train");
  const [f, setF] = useState({
    origin: prefill?.origin ?? "",
    destination: prefill?.destination ?? "",
    startDate: plus(today(), 7),
    endDate: plus(today(), 11),
    me: defaultName,
    name: "",
    currency: "INR" as Currency,
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof f>) => setF((c) => ({ ...c, ...p }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.origin.trim() || !f.destination.trim()) return setError("Add where you start and where you end.");
    if (!f.me.trim()) return setError("Add your name so the group knows who you are.");
    if (f.endDate < f.startDate) return setError("The trip can’t end before it starts.");
    setBusy(true);
    setError(null);
    try {
      await onCreate(
        {
          name: f.name.trim() || `${f.destination.trim()} trip`,
          origin: f.origin.trim(),
          destination: f.destination.trim(),
          startDate: f.startDate,
          endDate: f.endDate,
          currency: f.currency,
          mode,
        },
        f.me.trim(),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t create the trip.");
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby={`${listId}-title`}
      className="glass-card relative rounded-card p-4 sm:p-6"
    >
      <h2 id={`${listId}-title`} className="sr-only">
        Plan a trip
      </h2>
      <div
        role="radiogroup"
        aria-label="How are you travelling there?"
        className="no-scrollbar flex w-fit max-w-full gap-1 overflow-x-auto rounded-full border border-[rgb(var(--glass-edge))] bg-ink/[0.04] p-1"
      >
        {MODES.map((m) => {
          const Icon = MODE_ICON[m.mode];
          const on = mode === m.mode;
          return (
            <button
              key={m.mode}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setMode(m.mode)}
              className={`flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-full px-3.5 text-label font-medium transition sm:px-4 ${
                on
                  ? "bg-white text-[#141226] shadow-[0_2px_10px_-2px_rgb(0_0_0/0.35)]"
                  : "text-muted hover:bg-ink/5 hover:text-ink"
              }`}
            >
              <Icon size={18} aria-hidden="true" />
              {m.label}
            </button>
          );
        })}
      </div>

      <datalist id={listId}>
        {Object.values(KNOWN_PLACES).map((p) => (
          <option key={p.name} value={p.name} />
        ))}
      </datalist>

      <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-[1.2fr_1.2fr_1fr_1fr_1fr]">
        <Cell
          span="col-span-2 sm:col-span-1"
          label="From"
          htmlFor="pt-from"
          note={<PlaceNote name={f.origin} />}
        >
          <input
            id="pt-from"
            list={listId}
            maxLength={60}
            placeholder="Delhi"
            autoComplete="off"
            value={f.origin}
            onChange={(e) => set({ origin: e.target.value })}
            className={big}
          />
        </Cell>
        <Cell
          span="col-span-2 sm:col-span-1"
          label="To"
          htmlFor="pt-to"
          note={<PlaceNote name={f.destination} />}
          action={
            <button
              type="button"
              aria-label="Swap from and to"
              onClick={() => set({ origin: f.destination, destination: f.origin })}
              className="absolute -left-[1.1rem] top-1/2 z-10 hidden h-8 w-8 -translate-y-1/2 place-items-center rounded-full border border-line bg-surface text-accent shadow-card hover:bg-subtle sm:grid"
            >
              <ArrowLeftRight size={14} aria-hidden="true" />
            </button>
          }
        >
          <input
            id="pt-to"
            list={listId}
            maxLength={60}
            placeholder="Udaipur"
            autoComplete="off"
            value={f.destination}
            onChange={(e) => set({ destination: e.target.value })}
            className={big}
          />
        </Cell>
        <Cell label="First day" htmlFor="pt-start">
          <input
            id="pt-start"
            type="date"
            value={f.startDate}
            onChange={(e) => set({ startDate: e.target.value })}
            className={date}
          />
        </Cell>
        <Cell label="Last day" htmlFor="pt-end">
          <input
            id="pt-end"
            type="date"
            min={f.startDate}
            value={f.endDate}
            onChange={(e) => set({ endDate: e.target.value })}
            className={date}
          />
        </Cell>
        <Cell
          span="col-span-2 lg:col-span-1"
          label="Your name"
          htmlFor="pt-me"
          note="You’ll be the trip admin"
        >
          <input
            id="pt-me"
            maxLength={40}
            autoComplete="given-name"
            placeholder="Aman"
            value={f.me}
            onChange={(e) => set({ me: e.target.value })}
            className={big}
          />
        </Cell>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3 text-label text-muted">
        <label className="flex items-center gap-2">
          Trip name
          <input
            maxLength={60}
            placeholder={f.destination ? `${f.destination} trip` : "Optional"}
            value={f.name}
            onChange={(e) => set({ name: e.target.value })}
            className="h-10 w-48 rounded-xl border border-line bg-ink/[0.03] px-3 text-ink placeholder:text-muted focus:border-accent focus:outline-none"
          />
        </label>
        <label className="flex items-center gap-2">
          Currency
          <select
            value={f.currency}
            onChange={(e) => set({ currency: e.target.value as Currency })}
            className="h-10 rounded-xl border border-line bg-surface px-2 text-ink focus:border-accent focus:outline-none"
          >
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <div className="mt-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}

      <button
        type="submit"
        disabled={busy}
        className="bg-grad mt-5 min-h-12 w-full rounded-full px-10 text-[1.02rem] font-semibold transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60 sm:ml-auto sm:flex sm:w-auto sm:items-center"
      >
        {busy ? "Creating…" : "Plan this trip"}
      </button>
    </form>
  );
}

const big =
  "w-full min-w-0 truncate bg-transparent text-[1.35rem] font-bold leading-tight text-ink placeholder:font-semibold placeholder:text-muted/50 focus:outline-none";
const date = "w-full min-w-0 bg-transparent text-[1.05rem] font-bold text-ink focus:outline-none";

function Cell({
  span = "",
  label,
  htmlFor,
  note,
  action,
  children,
}: {
  span?: string;
  label: string;
  htmlFor: string;
  note?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className={`relative rounded-2xl border border-[rgb(var(--glass-edge))] bg-ink/[0.04] px-4 py-3 transition focus-within:border-accent/60 focus-within:bg-accent-soft/40 ${span}`}
    >
      {action}
      <label
        htmlFor={htmlFor}
        className="block text-caption font-semibold uppercase tracking-wide text-muted"
      >
        {label}
      </label>
      {children}
      {note && <p className="mt-0.5 truncate text-caption text-muted">{note}</p>}
    </div>
  );
}

/** Says whether the place can go on the map right away. */
function PlaceNote({ name }: { name: string }) {
  if (!name.trim()) return <>City or town</>;
  if (findPlace(name))
    return (
      <span className="inline-flex items-center gap-1 text-good">
        <Check size={12} aria-hidden="true" /> On the map
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1">
      <MapPin size={12} aria-hidden="true" /> Place it on the map later
    </span>
  );
}
