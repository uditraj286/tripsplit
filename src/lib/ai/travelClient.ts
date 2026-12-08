"use client";

import { postAi } from "@/lib/ai/client";
import { curatedFor } from "@/lib/ai/curated";
import { travelIdeasSchema, type TravelIdeas } from "@/lib/ai/schemas";
import { findPlace } from "@/lib/places";

/** Only a public catalog name and stay length may leave the browser for travel tips. */
export async function getTravelIdeas(
  place: string,
  days: number,
  signal?: AbortSignal,
): Promise<TravelIdeas> {
  const known = findPlace(place);
  try {
    if (known) {
      const stay = Math.min(30, Math.max(0, Math.round(days)));
      return travelIdeasSchema.parse(
        await postAi<unknown>("/api/ai/suggest", { place: known.name, days: stay }, signal),
      );
    }
  } catch {
    signal?.throwIfAborted();
  }
  return { data: curatedFor(known?.name ?? place), source: "curated" };
}
