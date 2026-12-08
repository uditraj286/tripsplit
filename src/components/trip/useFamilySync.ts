"use client";

import { useEffect, useMemo, useState } from "react";
import type { TripBundle } from "@/lib/domain/types";
import { getRepo } from "@/lib/data";
import { familyFingerprint, familyViewOf, type FamilyView } from "@/lib/engine/family";
import { runInBackground } from "@/lib/async";

/**
 * Keeps the family page in step with the trip. Every member's browser watches the published copy and rewrites it
 * only when the route, dates or travellers differ, so an unchanged trip causes no writes.
 */
export function useFamilySync(bundle: TripBundle | null, isMember: boolean): void {
  const token = isMember ? (bundle?.trip.familyToken ?? null) : null;
  const local = useMemo(() => (bundle ? familyFingerprint(familyViewOf(bundle)) : null), [bundle]);
  const [remote, setRemote] = useState<{ token: string; json: string | null } | null>(null);

  useEffect(() => {
    if (!token) return;
    return getRepo().subscribeFamily(token, (view) => {
      setRemote({ token, json: view ? familyFingerprint(view) : null });
    });
  }, [token]);

  useEffect(() => {
    if (!token || !local || !bundle || remote?.token !== token || remote.json === local) return;
    const t = setTimeout(() => {
      const view: FamilyView = { ...familyViewOf(bundle), updatedAt: Date.now() };
      runInBackground(getRepo().publishFamily(token, view));
    }, 1500);
    return () => clearTimeout(t);
  }, [token, local, remote, bundle]);
}
