"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Eye, MapPin, Users } from "lucide-react";
import { getRepo } from "@/lib/data";
import { formatRange, formatWhen, timeAgo } from "@/lib/datetime";
import {
  BY_MODE,
  describeNow,
  familyNow,
  stopStatuses,
  type FamilyView,
  type StopStatus,
} from "@/lib/engine/family";
import { useNow } from "@/lib/useNow";
import { Logo } from "@/components/ui/Logo";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/States";

type State = { status: "loading" } | { status: "ready"; view: FamilyView } | { status: "missing" };

const DOT: Record<StopStatus, string> = {
  done: "bg-good text-white dark:text-black",
  here: "bg-accent text-onaccent ring-4 ring-accent/25",
  next: "border-2 border-accent bg-surface text-accent",
  later: "border-2 border-line bg-surface text-muted",
};
const WORD: Record<StopStatus, string> = {
  done: "Done",
  here: "Here now",
  next: "Heading here",
  later: "Later",
};

/** The family page: where the group is now and the route, with no money and no contact details. */
export function FamilyPage({ token }: { token: string | null }) {
  const [state, setState] = useState<State>({ status: token ? "loading" : "missing" });
  const now = useNow();

  useEffect(() => {
    if (!token) return;
    return getRepo().subscribeFamily(token, (view) =>
      setState(view ? { status: "ready", view } : { status: "missing" }),
    );
  }, [token]);

  return (
    <div className="mx-auto min-h-dvh max-w-3xl px-4 pb-16 pt-6 sm:px-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Logo />
        <span className="inline-flex items-center gap-1.5 rounded-full glass-chip px-3 py-1.5 text-caption font-medium text-muted">
          <Eye size={14} aria-hidden="true" /> Family view · read only
        </span>
      </header>
      <main id="main">
        {state.status === "loading" && (
          <div aria-busy="true" aria-label="Loading trip" className="grid gap-5">
            <Skeleton className="h-40" />
            <Skeleton className="h-80" />
          </div>
        )}
        {state.status === "missing" && <NotActive />}
        {state.status === "ready" && <Progress view={state.view} now={now} />}
      </main>
    </div>
  );
}

function Progress({ view: v, now }: { view: FamilyView; now: number }) {
  const at = familyNow(v, now);
  const fmt = (ms: number) => formatWhen(ms, v.timeZone);
  const { title, detail } = describeNow(v, at, fmt);
  const statuses = stopStatuses(v, at);
  return (
    <div className="grid gap-5">
      <section aria-labelledby="now-title" className="rounded-card glass-card p-6 sm:p-8">
        <p className="text-label text-muted">{v.name}</p>
        <h1
          id="now-title"
          className="mt-1 text-[clamp(1.9rem,6vw,2.8rem)] font-semibold leading-tight tracking-[-0.02em]"
        >
          {title}
        </h1>
        <p className="mt-2 text-[1.05rem] text-ink">{detail}</p>
        <p className="mt-4 text-caption text-muted">
          {formatRange(v.startDate, v.endDate)} · Updated {timeAgo(v.updatedAt, now)}
        </p>
      </section>

      <Card id="route" title="The route">
        <ol className="relative grid gap-5">
          {v.stops.map((s, i) => {
            const st = statuses[i] ?? "later";
            const when = i === 0 ? s.departAt : s.arriveAt;
            return (
              <li key={`${s.name}-${i}`} className="relative flex gap-4">
                {i < v.stops.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="absolute left-[15px] top-9 h-[calc(100%-1rem)] w-0.5 bg-line"
                  />
                )}
                <span className={`relative grid h-8 w-8 shrink-0 place-items-center rounded-full ${DOT[st]}`}>
                  {st === "done" ? (
                    <Check size={16} aria-hidden="true" />
                  ) : (
                    <MapPin size={15} aria-hidden="true" />
                  )}
                </span>
                <span className="min-w-0 flex-1 pt-0.5">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-semibold">{s.name}</span>
                    <span
                      className={`text-caption font-medium ${st === "here" ? "text-accent" : "text-muted"}`}
                    >
                      {WORD[st]}
                    </span>
                  </span>
                  <span className="block text-label text-muted">
                    {i > 0 && `${BY_MODE[s.modeIn].replace(/^./, (c) => c.toUpperCase())}`}
                    {i > 0 && when != null && " · "}
                    {when != null && `${i === 0 ? "Leaves" : "Arrives"} ${formatWhen(when, v.timeZone)}`}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      </Card>

      {v.travellers.length > 0 && (
        <Card id="who" title="Travelling">
          <p className="flex items-start gap-2 text-ink">
            <Users size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
            {v.travellers.join(", ")}
          </p>
        </Card>
      )}

      <p className="text-center text-caption text-muted">
        This page shows only the route and plans. It has no money, phone numbers or bills. Times are planned
        times, not live location.
      </p>
    </div>
  );
}

function NotActive() {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <h1 className="text-display">This family link is not active</h1>
      <p className="mt-3 text-muted">
        The trip admin may have turned it off. Ask them to share the link again.
      </p>
      <Link
        href="/"
        className="mt-6 inline-block text-label font-medium text-accent underline-offset-4 hover:underline"
      >
        What is TripSplit?
      </Link>
    </div>
  );
}
