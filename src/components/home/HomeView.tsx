"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, KeyRound, Sparkles } from "lucide-react";
import { createDemoTrip, createTrip } from "@/lib/data/actions";
import { useMe, useMyTrips } from "@/lib/data/hooks";
import { storageMode } from "@/lib/data";
import { Logo } from "@/components/ui/Logo";
import { ErrorNote } from "@/components/ui/States";
import { btn, input } from "@/components/ui/buttons";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { AccountButton } from "@/components/auth/AccountButton";
import { PlanTripWidget, type Prefill } from "@/components/home/PlanTripWidget";
import { Carousel, Slide } from "@/components/home/Carousel";
import { TripCard } from "@/components/home/TripCards";
import { PopularRoutes } from "@/components/home/PopularRoutes";
import { WhyCards } from "@/components/home/WhyCards";
import { PreviewDashboard } from "@/components/home/PreviewDashboard";

/**
 * Home in the app's own dashboard language (ADR-0012): the glass app bar, a headline beside a live preview of the
 * demo dashboard, the Plan a trip widget, then glass carousels and KPI-style reasons.
 */
export function HomeView() {
  const router = useRouter();
  const { me, setName } = useMe();
  const trips = useMyTrips();
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [prefill, setPrefill] = useState<{ n: number; p?: Prefill }>({ n: 0 });

  const demo = async () => {
    setBusy(true);
    setError(null);
    try {
      const who = await setName(me?.name || "Aman");
      router.push(`/t/${await createDemoTrip(who)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t create the demo trip.");
      setBusy(false);
    }
  };

  const pick = (p: Prefill) => {
    setPrefill((c) => ({ n: c.n + 1, p }));
    document.getElementById("plan")?.scrollIntoView({ block: "start" });
    requestAnimationFrame(() => document.getElementById("pt-me")?.focus());
  };

  const SECTIONS = [
    { href: "#plan", label: "Plan a trip" },
    { href: "#popular", label: "Popular routes" },
    { href: "#why", label: "Why TripSplit" },
    { href: "#join", label: "Join" },
  ];
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 px-3 pt-3 sm:px-5">
        <div className="glass mx-auto flex h-16 max-w-[1320px] items-center gap-3 rounded-[22px] px-3 sm:h-[4.5rem] sm:px-5">
          <Logo />
          <nav aria-label="Page sections" className="mx-auto hidden md:block">
            <ul className="flex gap-1 rounded-full border border-[rgb(var(--glass-edge))] bg-ink/[0.04] p-1">
              {SECTIONS.map((x, i) => (
                <li key={x.href}>
                  <a
                    href={x.href}
                    className={`inline-flex h-10 items-center rounded-full px-4 text-label font-medium transition ${
                      i === 0
                        ? "bg-white text-[#141226] shadow-[0_2px_10px_-2px_rgb(0_0_0/0.35)]"
                        : "text-muted hover:bg-ink/5 hover:text-ink"
                    }`}
                  >
                    {x.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <ThemeToggle className="grid h-10 w-10 place-items-center rounded-full text-ink transition hover:bg-ink/10" />
            <AccountButton />
            <button type="button" onClick={demo} disabled={busy || !me} className={btn.primary}>
              {busy ? "Opening…" : "Try the demo"}
            </button>
          </div>
        </div>
      </header>

      <main id="main" className="relative mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
        <section className="stagger grid items-center gap-8 pb-10 pt-10 sm:pt-14 lg:grid-cols-[1fr_1.05fr] lg:gap-12 lg:pb-14 lg:pt-16">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-[rgb(var(--glass-edge))] bg-ink/[0.04] px-3 py-1.5 text-label text-muted">
              <Sparkles size={15} aria-hidden="true" className="text-accent" /> AI helps, code does the maths
            </p>
            <h1 className="text-hero mt-5 max-w-2xl text-balance text-ink">
              Plan the trip together.{" "}
              <span className="bg-gradient-to-r from-[#ffa62b] to-[#f2541b] bg-clip-text text-transparent">
                Split it fairly.
              </span>
            </h1>
            <p className="mt-4 max-w-xl text-[1.05rem] leading-relaxed text-muted">
              One shared route on a live map, expenses that only charge the people who were there, and the
              fewest payments to settle up.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a href="#plan" className={btn.primary}>
                Plan a trip <ArrowRight size={16} aria-hidden="true" />
              </a>
              <button type="button" onClick={demo} disabled={busy || !me} className={btn.soft}>
                {busy ? "Opening…" : "Open the demo trip"}
              </button>
            </div>
          </div>
          <PreviewDashboard />
        </section>

        <div id="plan" className="scroll-mt-28">
          <PlanTripWidget
            key={prefill.n}
            prefill={prefill.p}
            defaultName={me?.name ?? ""}
            onCreate={async (t, myName) => {
              const who = await setName(myName);
              router.push(`/t/${await createTrip(t, who)}/route`);
            }}
          />
        </div>
        <p className="mt-5 text-center text-label text-muted">
          or{" "}
          <button
            type="button"
            onClick={demo}
            disabled={busy || !me}
            className="font-semibold text-accent underline-offset-4 hover:underline"
          >
            open the demo trip
          </button>{" "}
          · have a code?{" "}
          <a href="#join" className="font-semibold text-accent underline-offset-4 hover:underline">
            Join a trip
          </a>
        </p>
        {error && (
          <div className="mx-auto mt-4 max-w-xl">
            <ErrorNote>{error}</ErrorNote>
          </div>
        )}

        {trips && trips.length > 0 && (
          <Carousel id="my-trips" title="Your trips">
            {trips.map((t, i) => (
              <Slide key={t.id}>
                <TripCard trip={t} priority={i === 0} />
              </Slide>
            ))}
          </Carousel>
        )}

        <PopularRoutes onPick={pick} onDemo={demo} demoBusy={busy} />
        <WhyCards />

        <section
          id="join"
          aria-labelledby="join-title"
          className="glass-card my-8 grid scroll-mt-28 items-center gap-5 rounded-card p-6 sm:p-8 md:grid-cols-[auto_1fr_auto]"
        >
          <span className="hidden h-14 w-14 place-items-center rounded-2xl bg-accent-soft text-accent md:grid">
            <KeyRound size={24} aria-hidden="true" />
          </span>
          <div>
            <h2 id="join-title" className="text-title text-ink">
              Got a join code?
            </h2>
            <p className="text-label text-muted">Ask whoever invited you for the 6-character code.</p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (code.trim()) router.push(`/join/${code.trim().toUpperCase()}`);
            }}
            className="flex gap-2"
          >
            <label htmlFor="home-code" className="sr-only">
              Join code
            </label>
            <input
              id="home-code"
              className={`${input} w-40 font-mono uppercase tracking-[0.25em] sm:w-48`}
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="K7QF3M"
              autoComplete="off"
            />
            <button type="submit" className={btn.primary}>
              Join
            </button>
          </form>
        </section>
      </main>

      <footer className="mt-6 border-t border-[rgb(var(--glass-edge))]">
        <div className="mx-auto flex max-w-[1320px] flex-col gap-2 px-4 py-6 text-caption text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>
            {storageMode() === "local"
              ? "Local mode: trips are saved in this browser only."
              : "Trips sync live for everyone in the group."}{" "}
            Money maths is done by code, never by AI.
          </p>
          <p>Built for GDG IIT Patna × Hack2Skill PromptWars</p>
        </div>
      </footer>
    </div>
  );
}
