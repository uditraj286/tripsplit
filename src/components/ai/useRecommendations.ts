"use client";

import { useMemo } from "react";
import { useNow } from "@/lib/useNow";
import { useTripCtx } from "@/components/trip/TripContext";
import { recommend, type TipPage } from "@/lib/ai/recommend";

/** Live recommendations for the signed-in person; recomputed whenever the trip changes and every minute. */
export function useRecommendations(limit = 4, page: TipPage = "overview") {
  const { bundle, analysis, me } = useTripCtx();
  const now = useNow();
  return useMemo(
    () => recommend(bundle, analysis, me.uid, now, limit, page),
    [bundle, analysis, me.uid, now, limit, page],
  );
}
