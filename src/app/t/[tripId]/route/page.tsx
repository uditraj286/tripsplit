"use client";

import dynamic from "next/dynamic";
import { ArrowDown, ArrowUp, Map as MapIcon, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTripCtx } from "@/components/trip/TripContext";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { btn } from "@/components/ui/buttons";
import { Dialog } from "@/components/ui/Dialog";
import { Skeleton } from "@/components/ui/States";
import { StopForm } from "@/components/route/StopForm";
import { StopIdeas } from "@/components/route/StopIdeas";
import type { Stop } from "@/lib/domain/types";
import { LegTicket } from "@/components/route/LegTicket";
import { LegSwap } from "@/components/route/LegSwap";
import { LegPrices } from "@/components/route/LegPrices";
import { BookedPrompt } from "@/components/route/BookedPrompt";
import { TripCostCard } from "@/components/route/TripCostCard";
import { TipStrip } from "@/components/ai/TipStrip";
import { insertStop, moveStop, removeStop, updateStop, type StopDraft } from "@/lib/data/actions";
import { ConflictError } from "@/lib/data/repo";
import { legsOf, orderStops } from "@/lib/engine/route";
import { spendByStop } from "@/lib/map3d";
import { MODE_LABEL } from "@/lib/labels";
import { formatWhen } from "@/lib/datetime";
import { messageOf, useToast } from "@/components/ui/Toast";
import { useMediaQuery } from "@/components/ui/useMediaQuery";

const RouteMap = dynamic(() => import("@/components/route/RouteMap"), {
  ssr: false,
  loading: () => <Skeleton className="h-full min-h-[420px]" />,
});

type Editing = { kind: "insert"; index: number } | { kind: "edit"; stop: Stop } | null;

export default function RoutePage() {
  const { bundle, me } = useTripCtx();
  const toast = useToast();
  const ordered = orderStops(bundle.stops);
  const legs = legsOf(ordered);
  const [editing, setEditing] = useState<Editing>(null);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [playingTo, setPlayingTo] = useState<string | null>(null);
  const ideasFor = useSearchParams().get("ideas");
  const wide = useMediaQuery("(min-width: 1024px)");
  const open = bundle.trip.status === "open";
  const totalKm = legs.reduce((s, l) => s + (l.km ?? 0), 0);
  const totalCo2 = legs.reduce((s, l) => s + (l.co2Kg ?? 0), 0);
  const spend = spendByStop(bundle.expenses);

  const run = async (task: () => Promise<void>, ok?: string) => {
    setBusy(true);
    try {
      await task();
      if (ok) toast(ok);
      setEditing(null);
    } catch (err) {
      toast(
        err instanceof ConflictError ? `${err.message} The latest version is shown now.` : messageOf(err),
        "error",
      );
    } finally {
      setBusy(false);
    }
  };

  const save = (d: StopDraft) => {
    if (!editing) return;
    if (editing.kind === "insert")
      return run(() => insertStop(bundle, me, editing.index, d), `${d.name} added to the route`);
    return run(() => updateStop(bundle, me, editing.stop, d), "Stop saved");
  };

  const changeMode = (s: Stop) => (mode: Stop["modeIn"]) =>
    run(
      () => updateStop(bundle, me, s, { modeIn: mode }),
      `Now travelling to ${s.name} by ${MODE_LABEL[mode].toLowerCase()}`,
    );
  const insertAt = (index: number) => setEditing({ kind: "insert", index });
  const showOnMap = (id: string) => {
    setSelected(id);
    if (!wide) setMapOpen(true);
  };
  const summary =
    totalKm > 0
      ? `${ordered.length} stops · about ${totalKm.toLocaleString("en-IN")} km · ~${Math.round(totalCo2)} kg CO₂ per person`
      : "Add places to see the route on the map.";

  return (
    <>
      <PageHeader title="Route" hint="Your stops in order, how you travel between them, and ways to save." />
      <TipStrip page="route" className="mb-5" />
      <BookedPrompt />
      <div className="grid gap-5 lg:grid-cols-5">
        <Card id="stops" title={`${ordered.length} stops`} className="lg:col-span-3">
          <div className="-mt-2 mb-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-label text-muted">{summary}</p>
            {!wide && (
              <button type="button" onClick={() => setMapOpen(true)} className={`${btn.soft} min-h-10`}>
                <MapIcon size={16} aria-hidden="true" /> View on map
              </button>
            )}
          </div>
          <InsertButton show={open} onInsert={insertAt} index={0} label="Add a stop at the start" />
          <ol className="mt-2">
            {ordered.map((s, i) => {
              const leg = legs[i - 1];
              return (
                <li key={s.id}>
                  {leg && (
                    <div className="py-3">
                      <LegTicket
                        leg={leg}
                        to={s}
                        timeZone={bundle.trip.timeZone}
                        editable={open && !busy}
                        active={playingTo === s.id}
                        onMode={changeMode(s)}
                      />
                      <LegPrices
                        tripId={bundle.trip.id}
                        editable={open && !busy}
                        onMode={changeMode(s)}
                        leg={leg}
                        members={bundle.members}
                        currency={bundle.trip.currency}
                        timeZone={bundle.trip.timeZone}
                      />
                      <LegSwap
                        leg={leg}
                        members={bundle.members}
                        currency={bundle.trip.currency}
                        editable={open && !busy}
                        onMode={changeMode(s)}
                      />
                      <div className="mt-3">
                        <InsertButton
                          show={open}
                          onInsert={insertAt}
                          index={i}
                          label={`Add a stop between ${leg.from.name} and ${s.name}`}
                        />
                      </div>
                    </div>
                  )}
                  <div
                    className={`flex items-start gap-3 rounded-2xl border bg-surface p-3 transition sm:p-4 ${
                      selected === s.id ? "border-accent ring-2 ring-accent/30" : "border-line"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => showOnMap(s.id)}
                      aria-label={`Show ${s.name} on the map`}
                      className="bg-grad grid h-9 w-9 shrink-0 place-items-center rounded-full text-label font-semibold"
                    >
                      {i + 1}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 font-semibold">
                        <button
                          type="button"
                          onClick={() => showOnMap(s.id)}
                          className="text-left hover:text-accent"
                        >
                          {s.name}
                        </button>
                        {i === 0 && (
                          <span className="rounded-md bg-good/10 px-2 py-0.5 text-caption font-semibold text-good">
                            Start
                          </span>
                        )}
                        {i === ordered.length - 1 && (
                          <span className="rounded-md bg-subtle px-2 py-0.5 text-caption font-semibold text-ink">
                            End
                          </span>
                        )}
                      </p>
                      <p className="text-caption text-muted">
                        {[
                          s.arriveAt && `Arrive ${formatWhen(s.arriveAt, bundle.trip.timeZone)}`,
                          s.departAt && `Leave ${formatWhen(s.departAt, bundle.trip.timeZone)}`,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "No times yet"}
                      </p>
                      {s.notes && <p className="mt-1 text-label">{s.notes}</p>}
                      <div className="mt-2">
                        <StopIdeas
                          autoOpen={ideasFor === s.id}
                          place={s.name}
                          days={
                            s.arriveAt && s.departAt
                              ? Math.max(1, Math.round((s.departAt - s.arriveAt) / 86_400_000))
                              : 1
                          }
                        />
                      </div>
                    </div>
                    {open && (
                      <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
                        <button
                          type="button"
                          disabled={i === 0 || busy}
                          onClick={() => run(() => moveStop(bundle, me, i, i - 1))}
                          className="grid h-10 w-10 place-items-center rounded-full hover:bg-subtle disabled:opacity-30"
                          aria-label={`Move ${s.name} earlier`}
                        >
                          <ArrowUp size={16} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={i === ordered.length - 1 || busy}
                          onClick={() => run(() => moveStop(bundle, me, i, i + 1))}
                          className="grid h-10 w-10 place-items-center rounded-full hover:bg-subtle disabled:opacity-30"
                          aria-label={`Move ${s.name} later`}
                        >
                          <ArrowDown size={16} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditing({ kind: "edit", stop: s })}
                          className="grid h-10 w-10 place-items-center rounded-full hover:bg-subtle"
                          aria-label={`Edit ${s.name}`}
                        >
                          <Pencil size={16} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            window.confirm(`Remove ${s.name} from the route?`) &&
                            run(() => removeStop(bundle, me, s), `${s.name} removed`)
                          }
                          className="grid h-10 w-10 place-items-center rounded-full text-bad hover:bg-subtle"
                          aria-label={`Remove ${s.name}`}
                        >
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="mt-3">
            <InsertButton
              show={open}
              onInsert={insertAt}
              index={ordered.length}
              label="Add a stop at the end"
            />
          </div>
        </Card>
        {wide && !mapOpen && (
          <div className="lg:col-span-2">
            <div className="sticky top-36 space-y-3">
              <RouteMap
                stops={ordered}
                legs={legs}
                selectedId={selected}
                onSelect={setSelected}
                onPlayLeg={setPlayingTo}
                spend={spend}
                currency={bundle.trip.currency}
                onExpand={() => setMapOpen(true)}
                className="h-[calc(100dvh-13rem)] min-h-[420px]"
              />
              <MapKey />
            </div>
          </div>
        )}
      </div>
      <TripCostCard />
      <Dialog open={mapOpen} onClose={() => setMapOpen(false)} title="Route map" full>
        {mapOpen && (
          <>
            <RouteMap
              stops={ordered}
              legs={legs}
              selectedId={selected}
              onSelect={setSelected}
              onPlayLeg={setPlayingTo}
              spend={spend}
              currency={bundle.trip.currency}
              className="min-h-0 flex-1 rounded-none border-0"
            />
            <div className="border-t border-line bg-surface px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
              <span aria-hidden="true" className="mx-auto mb-2 block h-1 w-10 rounded-full bg-line" />
              <p className="text-caption text-muted">{summary}</p>
              <ol className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4">
                {ordered.map((s, i) => (
                  <li key={s.id} className="shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelected(s.id)}
                      aria-pressed={selected === s.id}
                      className={`flex min-h-11 items-center gap-2 rounded-full border px-3 text-label font-medium ${
                        selected === s.id ? "border-accent bg-accent-soft text-accent" : "border-line"
                      }`}
                    >
                      <span className="bg-grad grid h-6 w-6 place-items-center rounded-full text-caption">
                        {i + 1}
                      </span>
                      {s.name}
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          </>
        )}
      </Dialog>
      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing?.kind === "edit" ? `Edit ${editing.stop.name}` : "Add a stop"}
      >
        {editing && (
          <StopForm
            key={editing.kind === "edit" ? editing.stop.id : `new-${editing.index}`}
            stop={editing.kind === "edit" ? editing.stop : undefined}
            first={editing.kind === "edit" ? ordered[0]?.id === editing.stop.id : editing.index === 0}
            onSave={save}
            busy={busy}
          />
        )}
      </Dialog>
    </>
  );
}

/** The line styles in words, so colour and dashes never carry meaning alone. */
function MapKey() {
  return (
    <p className="rounded-xl border border-line bg-surface px-3 py-2 text-caption text-muted">
      Solid amber line: legs already travelled. Upcoming legs: solid for car or cab, dashed for bus, dotted
      for train, an arc for flights. Badges show each leg’s mode and distance; the number on a stop counts its
      expenses. Distances are estimates adjusted for roads.
    </p>
  );
}

function InsertButton({
  show,
  onInsert,
  index,
  label,
}: {
  show: boolean;
  onInsert: (index: number) => void;
  index: number;
  label: string;
}) {
  if (!show) return null;
  return (
    <button
      type="button"
      onClick={() => onInsert(index)}
      className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-dashed border-line px-3 text-caption text-muted hover:border-accent hover:text-accent"
      aria-label={label}
    >
      <Plus size={13} aria-hidden="true" /> Add a stop here
    </button>
  );
}
