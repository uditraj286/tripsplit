"use client";

import { CalendarDays, Check, Lock, Plus, Share2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useTripCtx } from "@/components/trip/TripContext";
import { formatRange } from "@/lib/datetime";
import { btn } from "@/components/ui/buttons";
import { Avatar } from "@/components/ui/Avatar";
import { isCurrent } from "@/lib/engine/eligibility";
import { TripSwitcher } from "@/components/layout/TripSwitcher";

/** "Share trip" (the reference's "Share report"): copies the join link, or opens the share sheet on phones. */
export function InviteChip() {
  const { bundle } = useTripCtx();
  const [copied, setCopied] = useState(false);
  const url = typeof window === "undefined" ? "" : `${window.location.origin}/join/${bundle.trip.joinCode}`;
  const share = async () => {
    const text = `Join "${bundle.trip.name}" on TripSplit: ${url} (code ${bundle.trip.joinCode})`;
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches)
        await navigator.share({ title: bundle.trip.name, text, url });
      else await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* the person closed the share sheet */
    }
  };
  return (
    <button
      type="button"
      onClick={share}
      className={btn.primary}
      aria-label={
        copied ? "Invite link copied" : `Share trip: copy the invite link (code ${bundle.trip.joinCode})`
      }
    >
      {copied ? "Link copied" : "Share trip"}
      {copied ? <Check size={16} aria-hidden="true" /> : <Share2 size={16} aria-hidden="true" />}
    </button>
  );
}

/** Overlapping member avatars with a "+N" bubble. Names are in the label. */
export function AvatarStack({ max = 4 }: { max?: number }) {
  const { bundle } = useTripCtx();
  const people = bundle.members.filter((m) => isCurrent(m));
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  return (
    <div
      role="img"
      aria-label={`${people.length} on the trip now: ${people.map((m) => m.name).join(", ")}`}
      className="flex items-center"
    >
      {shown.map((m, i) => (
        <span key={m.uid} className={`rounded-full ring-2 ring-canvas ${i ? "-ml-2.5" : ""}`}>
          <Avatar name={m.name} color={m.color} size={34} label={false} />
        </span>
      ))}
      {extra > 0 && (
        <span className="-ml-2.5 grid h-[34px] min-w-[34px] place-items-center rounded-full bg-subtle px-2 text-caption font-semibold ring-2 ring-canvas">
          {extra}+
        </span>
      )}
    </div>
  );
}

const chip = "inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-label text-ink";

/**
 * Dashboard page header (ADR-0012): the trip picker above a large title on the left; the dates, the group,
 * "Add expense" and a violet "Share trip" pill on the right, like the reference's date range and "Share report".
 */
export function PageHeader({
  title,
  hint,
  children,
}: {
  title: string;
  /** One plain sentence on what this page is for. */
  hint?: string;
  children?: ReactNode;
}) {
  const { bundle, addExpense } = useTripCtx();
  const t = bundle.trip;
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
      <div className="min-w-0">
        <TripSwitcher />
        <h1 className="mt-1 text-display text-ink">{title}</h1>
        {hint && <p className="mt-1.5 max-w-xl text-[0.95rem] text-muted">{hint}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <AvatarStack />
        <span className={chip}>
          <CalendarDays size={16} aria-hidden="true" className="text-muted" />
          {formatRange(t.startDate, t.endDate)}
          <span className="sr-only">, amounts in {t.currency}</span>
        </span>
        {t.status === "closed" && (
          <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-ink px-3 text-label text-canvas">
            <Lock size={14} aria-hidden="true" /> Closed
          </span>
        )}
        {children}
        {t.status === "open" && (
          <button type="button" onClick={() => addExpense()} className={`${btn.soft} hidden lg:inline-flex`}>
            <Plus size={16} aria-hidden="true" /> Add expense
            <kbd className="ml-1 rounded-md bg-ink/10 px-1.5 text-caption">⌘K</kbd>
          </button>
        )}
        <InviteChip />
      </div>
    </div>
  );
}
