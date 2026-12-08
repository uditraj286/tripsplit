"use client";

import { GoogleAuthProvider, linkWithPopup, signInWithPopup, type AuthError } from "firebase/auth";
import { getFirebase } from "@/lib/firebase/client";

/**
 * Upgrade the anonymous guest account to Google so trips follow the person to other devices.
 * If that Google account already exists, sign into it instead (the guest's trips stay reachable by link).
 */
export async function signInWithGoogle(): Promise<string | null> {
  const fb = getFirebase();
  if (!fb) return null;
  const provider = new GoogleAuthProvider();
  const current = fb.auth.currentUser;
  try {
    if (current?.isAnonymous) return (await linkWithPopup(current, provider)).user.displayName;
    return (await signInWithPopup(fb.auth, provider)).user.displayName;
  } catch (err) {
    if ((err as AuthError).code === "auth/credential-already-in-use") {
      return (await signInWithPopup(fb.auth, provider)).user.displayName;
    }
    throw err;
  }
}

export function currentAccount(): { isGuest: boolean; email: string | null } | null {
  const u = getFirebase()?.auth.currentUser;
  return u ? { isGuest: u.isAnonymous, email: u.email } : null;
}
