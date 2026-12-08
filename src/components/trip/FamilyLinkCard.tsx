"use client";

import { useState } from "react";
import { Copy, ExternalLink, HeartHandshake, MessageCircle } from "lucide-react";
import { useTripCtx } from "@/components/trip/TripContext";
import { Card } from "@/components/ui/Card";
import { btn } from "@/components/ui/buttons";
import { messageOf, useToast } from "@/components/ui/Toast";
import { disableFamilyLink, enableFamilyLink } from "@/lib/data/actions";

/** People page: a read-only link for parents and relatives (route and progress, never money). */
export function FamilyLinkCard() {
  const { bundle, me, admin } = useTripCtx();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const token = bundle.trip.familyToken ?? null;
  const url = token && typeof window !== "undefined" ? `${window.location.origin}/family/${token}` : "";
  const message = `Follow our trip "${bundle.trip.name}" here (route and plans only, no sign-in): ${url}`;

  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await fn();
      toast(done);
    } catch (e) {
      toast(messageOf(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card id="family" title="Family link">
      <p className="flex gap-2 text-label text-muted">
        <HeartHandshake size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
        Let parents see where the group is and the plan for each day. No sign-in, and no money or phone
        numbers are shown.
      </p>
      {token && (
        <>
          <div className="mt-4 grid gap-2">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noopener noreferrer"
              className={`${btn.primary} w-full`}
            >
              <MessageCircle size={16} aria-hidden="true" /> Send on WhatsApp
            </a>
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(url).then(() => toast("Family link copied"))}
              className={`${btn.soft} w-full`}
            >
              <Copy size={16} aria-hidden="true" /> Copy family link
            </button>
            <a href={url} target="_blank" rel="noopener noreferrer" className={`${btn.ghost} w-full`}>
              <ExternalLink size={16} aria-hidden="true" /> See what family sees
            </a>
          </div>
          {admin && (
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => disableFamilyLink(bundle, me), "Family link turned off")}
              className={`${btn.danger} mt-3 w-full`}
            >
              Turn off the family link
            </button>
          )}
        </>
      )}
      {!token && admin && (
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => enableFamilyLink(bundle, me), "Family link is on")}
          className={`${btn.primary} mt-4 w-full`}
        >
          Turn on the family link
        </button>
      )}
      {!token && !admin && <p className="mt-3 text-label text-ink">Ask a trip admin to turn it on.</p>}
    </Card>
  );
}
