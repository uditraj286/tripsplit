"use client";

import { getFirebase } from "@/lib/firebase/client";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { FirestoreRepo } from "@/lib/data/firestoreRepo";
import { LocalRepo } from "@/lib/data/localRepo";
import type { TripRepo } from "@/lib/data/repo";

let repo: TripRepo | null = null;

/** `NEXT_PUBLIC_TRIPSPLIT_STORAGE=local` keeps every trip in this browser even when Firebase is configured. */
const forceLocal = process.env.NEXT_PUBLIC_TRIPSPLIT_STORAGE === "local";

/** The app's one storage adapter: Firestore when configured, otherwise this browser. */
export function getRepo(): TripRepo {
  if (repo) return repo;
  const fb = forceLocal ? null : getFirebase();
  repo = fb ? new FirestoreRepo(fb) : new LocalRepo();
  return repo;
}

/** Tests swap in their own adapter. */
export function setRepo(r: TripRepo | null): void {
  repo = r;
}

/** Where trips live. Pure (env only), so the server and the browser render the same text. */
export function storageMode(): "local" | "cloud" {
  return forceLocal || !isFirebaseConfigured() ? "local" : "cloud";
}
