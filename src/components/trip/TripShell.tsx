"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { useMe, useTrip } from "@/lib/data/hooks";
import { isAdmin } from "@/lib/data/actions";
import { analyse } from "@/lib/engine/analysis";
import { TripContext, type TripCtx } from "@/components/trip/TripContext";
import { Topbar } from "@/components/layout/Topbar";
import { BottomDock } from "@/components/layout/BottomDock";
import { Dialog } from "@/components/ui/Dialog";
import { ExpenseSheet } from "@/components/expense/ExpenseSheet";
import type { ExpenseDraftSeed } from "@/components/expense/draft";
import { Skeleton } from "@/components/ui/States";
import { ToastProvider } from "@/components/ui/Toast";
import { btn } from "@/components/ui/buttons";
import { JoinGate } from "@/components/trip/JoinGate";
import { QuickAddShortcut } from "@/components/trip/QuickAddShortcut";
import { TripChatProvider } from "@/components/ai/chat/useTripChat";
import { ChatLauncher } from "@/components/ai/chat/ChatLauncher";
import { useFamilySync } from "@/components/trip/useFamilySync";

type Sheet = { kind: "add"; seed?: ExpenseDraftSeed } | { kind: "edit"; id: string } | null;

/** Loads the trip live, gates non-members, and frames every trip page under the app bar. */
export function TripShell({ tripId, children }: { tripId: string; children: ReactNode }) {
  const pathname = usePathname();
  const state = useTrip(tripId);
  const { me } = useMe();
  const [sheet, setSheet] = useState<Sheet>(null);
  const bundle = state.status === "ready" ? state.bundle : null;
  const analysis = useMemo(() => (bundle ? analyse(bundle) : null), [bundle]);
  useFamilySync(bundle, !!me && !!bundle?.members.some((m) => m.uid === me.uid));

  const ctx = useMemo<TripCtx | null>(() => {
    if (!bundle || !me || !analysis) return null;
    return {
      bundle,
      me,
      admin: isAdmin(bundle, me.uid),
      analysis,
      addExpense: (seed) => setSheet({ kind: "add", seed }),
      editExpense: (id) => setSheet({ kind: "edit", id }),
    };
  }, [bundle, me, analysis]);

  if (state.status === "missing")
    return (
      <Frame>
        <Missing />
      </Frame>
    );
  if (state.status === "error" || (ctx && !ctx.bundle.members.some((m) => m.uid === ctx.me.uid))) {
    return (
      <Frame>
        <JoinGate tripId={tripId} />
      </Frame>
    );
  }
  if (!ctx)
    return (
      <Frame>
        <Loading />
      </Frame>
    );

  const editing = sheet?.kind === "edit" ? ctx.bundle.expenses.find((e) => e.id === sheet.id) : undefined;
  return (
    <ToastProvider>
      <TripContext.Provider value={ctx}>
        <TripChatProvider>
          <Topbar tripId={tripId} />
          <Frame>
            {/* Keyed by page so each tab fades in when you switch. */}
            <main id="main" key={pathname} className="page-enter">
              {children}
            </main>
          </Frame>
          <BottomDock
            tripId={tripId}
            onAdd={ctx.bundle.trip.status === "open" ? () => ctx.addExpense() : undefined}
          />
          <QuickAddShortcut />
          <Dialog
            open={sheet !== null}
            onClose={() => setSheet(null)}
            title={editing ? "Edit expense" : "Add expense"}
            wide
          >
            {sheet && (
              <ExpenseSheet
                key={sheet.kind === "edit" ? sheet.id : "new"}
                seed={sheet.kind === "add" ? sheet.seed : undefined}
                existing={editing}
                onDone={() => setSheet(null)}
              />
            )}
          </Dialog>
          <ChatLauncher />
        </TripChatProvider>
      </TripContext.Provider>
    </ToastProvider>
  );
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[1320px] px-4 pb-32 pt-6 sm:px-6 sm:pt-8 md:pb-14 lg:px-8">{children}</div>
  );
}

function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading trip" className="space-y-6">
      <Skeleton className="h-11 w-full max-w-3xl" />
      <Skeleton className="h-16 w-64" />
      <div className="grid gap-5 lg:grid-cols-3">
        <Skeleton className="h-96 lg:col-span-2" />
        <Skeleton className="h-96" />
      </div>
    </div>
  );
}

function Missing() {
  return (
    <div className="mx-auto max-w-md py-24 text-center">
      <h1 className="text-display">Trip not found</h1>
      <p className="mt-3 text-muted">
        This trip doesn’t exist, or it was created on another device in local mode.
      </p>
      <Link href="/" className={`${btn.primary} mt-6`}>
        Go to my trips
      </Link>
    </div>
  );
}
