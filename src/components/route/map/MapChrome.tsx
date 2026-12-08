"use client";

import type { ReactNode } from "react";
import { Box, Expand, LocateFixed, Minus, Navigation, Square, Play, Plus, RotateCw } from "lucide-react";
import { LOOK_LABEL, formatKm, type Look } from "@/lib/map3d";

const round =
  "grid size-11 shrink-0 place-items-center rounded-2xl transition-colors hover:bg-white/15 focus-visible:-outline-offset-4";

function RoundButton({
  label,
  onClick,
  pressed,
  children,
}: {
  label: string;
  onClick: () => void;
  pressed?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`${round} ${pressed ? "bg-white/20 text-orange-200" : ""}`}
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** Round frosted controls down the right edge, like the big map apps: turn, zoom, whole route, tilt, full screen. */
export function MapControls({
  onRotate,
  onZoomIn,
  onZoomOut,
  onFit,
  threeD,
  onToggle3d,
  onExpand,
}: {
  onRotate: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFit: () => void;
  threeD: boolean;
  onToggle3d: () => void;
  onExpand?: () => void;
}) {
  return (
    <div className="ts-glass ts-map-tools absolute right-3 top-1/2 z-10 flex -translate-y-1/2 flex-col rounded-[20px] p-0.5">
      <RoundButton label="Turn the map" onClick={onRotate}>
        <RotateCw size={18} aria-hidden="true" />
      </RoundButton>
      <RoundButton label="Zoom in" onClick={onZoomIn}>
        <Plus size={18} aria-hidden="true" />
      </RoundButton>
      <RoundButton label="Zoom out" onClick={onZoomOut}>
        <Minus size={18} aria-hidden="true" />
      </RoundButton>
      <RoundButton label="Tilted 3D view" pressed={threeD} onClick={onToggle3d}>
        <Box size={18} aria-hidden="true" />
      </RoundButton>
      <RoundButton label="Show the whole route" onClick={onFit}>
        <LocateFixed size={18} aria-hidden="true" />
      </RoundButton>
      {onExpand && (
        <RoundButton label="Open the map full screen" onClick={onExpand}>
          <Expand size={18} aria-hidden="true" />
        </RoundButton>
      )}
    </div>
  );
}

/** Satellite, street map or (with a Google key) the photoreal 3D city. */
export function LookSwitch({
  looks,
  look,
  onChange,
}: {
  looks: Look[];
  look: Look;
  onChange: (l: Look) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Map look" className="ts-glass flex rounded-full p-1">
      {looks.map((l) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={look === l}
          onClick={() => onChange(l)}
          className={`min-h-9 rounded-full px-3 text-[0.8rem] font-semibold transition ${
            look === l ? "bg-white text-[#141414]" : "text-white hover:bg-white/10"
          }`}
        >
          {LOOK_LABEL[l]}
        </button>
      ))}
    </div>
  );
}

/** Large title at the top left, like "Nearby now", with one line of detail underneath. */
export function MapTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="ts-title pointer-events-none min-w-0 flex-1">
      <h3 className="truncate text-xl font-semibold leading-tight tracking-tight">{title}</h3>
      <p className="mt-0.5 truncate text-xs font-medium opacity-90">{subtitle}</p>
    </div>
  );
}

/** Bottom bar: what is playing, or how far is left; and the Play route button. */
export function MapFooter({
  status,
  left,
  hasLegs,
  playing,
  onPlay,
}: {
  status: string | null;
  left: number;
  hasLegs: boolean;
  playing: boolean;
  onPlay: () => void;
}) {
  const chip = status ?? (left > 0 ? `${formatKm(left)} left` : "Route complete");
  return (
    <div className="absolute inset-x-3 bottom-8 z-10 flex items-center justify-between gap-2">
      {hasLegs ? (
        <p
          aria-live="polite"
          className="ts-glass flex min-w-0 items-center gap-2 rounded-2xl px-3 py-2.5 text-[0.85rem] font-medium"
        >
          <Navigation size={15} className="shrink-0" aria-hidden="true" />
          <span className="line-clamp-2" title={chip}>
            {chip}
          </span>
        </p>
      ) : (
        <span />
      )}
      {hasLegs && (
        <button
          type="button"
          onClick={onPlay}
          className="bg-grad inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-label font-semibold transition hover:brightness-110"
        >
          {playing ? (
            <Square fill="currentColor" size={14} aria-hidden="true" />
          ) : (
            <Play fill="currentColor" size={16} aria-hidden="true" />
          )}
          {playing ? "Stop" : "Play route"}
        </button>
      )}
    </div>
  );
}
