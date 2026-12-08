"use client";

import { signInAnonymously } from "firebase/auth";
import { getFirebase } from "@/lib/firebase/client";

/**
 * The caller's Firebase ID token. When Firebase is configured but trips are kept in this browser
 * (`NEXT_PUBLIC_TRIPSPLIT_STORAGE=local`), nobody is signed in yet, so sign in anonymously: the AI routes
 * only spend the Gemini quota for real Firebase users. Null when Firebase isn't configured or sign-in fails.
 */
async function idToken(): Promise<string | null> {
  const fb = getFirebase();
  if (!fb) return null;
  try {
    await fb.auth.authStateReady();
    const user = fb.auth.currentUser ?? (await signInAnonymously(fb.auth)).user;
    return await user.getIdToken();
  } catch {
    return null;
  }
}

/** POST JSON to one of our AI routes with the caller's Firebase ID token. */
export async function postAi<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = await idToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  signal?.throwIfAborted();
  const res = await fetch(path, { method: "POST", headers, body: JSON.stringify(body), signal });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "The assistant is unavailable right now.");
  return data;
}
