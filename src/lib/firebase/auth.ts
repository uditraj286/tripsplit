"use client";

import { useSyncExternalStore } from "react";
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type AuthError,
  type User,
} from "firebase/auth";
import { getFirebase } from "@/lib/firebase/client";

/** Who is signed in. `guest`: an anonymous account (trips stay on this device until they sign in). */
export interface Account {
  uid: string;
  isGuest: boolean;
  email: string | null;
  name: string | null;
}

const toAccount = (u: User | null): Account | null =>
  u ? { uid: u.uid, isGuest: u.isAnonymous, email: u.email, name: u.displayName } : null;

const codeOf = (err: unknown): string => (err as AuthError | undefined)?.code ?? "";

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
    if (codeOf(err) === "auth/credential-already-in-use") {
      return (await signInWithPopup(fb.auth, provider)).user.displayName;
    }
    throw err;
  }
}

function needFirebase() {
  const fb = getFirebase();
  if (!fb) throw new Error("Accounts are off on this server, so trips stay in this browser.");
  return fb;
}

/** Sign in with an email and password. */
export async function signInWithEmail(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(needFirebase().auth, email.trim(), password);
}

/**
 * Create an account. A guest keeps their trips: the guest account becomes the new account. If the email already has
 * an account and the password matches, this signs in instead ("signed-in"); otherwise it throws so the form can
 * switch to Sign in.
 */
export async function createAccount(
  email: string,
  password: string,
  name?: string,
): Promise<"created" | "signed-in"> {
  const fb = needFirebase();
  const current = fb.auth.currentUser;
  const clean = email.trim();
  try {
    const user = current?.isAnonymous
      ? (await linkWithCredential(current, EmailAuthProvider.credential(clean, password))).user
      : (await createUserWithEmailAndPassword(fb.auth, clean, password)).user;
    if (name?.trim() && !user.displayName) await updateProfile(user, { displayName: name.trim() });
    return "created";
  } catch (err) {
    const code = codeOf(err);
    if (code !== "auth/email-already-in-use" && code !== "auth/credential-already-in-use") throw err;
    await signInWithEmailAndPassword(fb.auth, clean, password);
    return "signed-in";
  }
}

export async function resetPassword(email: string): Promise<void> {
  await sendPasswordResetEmail(needFirebase().auth, email.trim());
}

/** Sign out. The next visit starts a fresh guest session. */
export async function signOutNow(): Promise<void> {
  const fb = getFirebase();
  if (fb) await signOut(fb.auth);
}

export function currentAccount(): { isGuest: boolean; email: string | null } | null {
  const u = getFirebase()?.auth.currentUser;
  return u ? { isGuest: u.isAnonymous, email: u.email } : null;
}

// One snapshot per auth change, so useSyncExternalStore sees a stable value between changes.
let snapshot: Account | null = null;
let ready = false;

function subscribe(onChange: () => void): () => void {
  const fb = getFirebase();
  if (!fb) return () => {};
  return onAuthStateChanged(fb.auth, (u) => {
    snapshot = toAccount(u);
    ready = true;
    onChange();
  });
}

/**
 * The signed-in account, kept current. `undefined` while Firebase is still checking, `null` when nobody is signed
 * in or accounts are off (local mode).
 */
export function useAccount(): Account | null | undefined {
  return useSyncExternalStore(
    subscribe,
    () => {
      if (!getFirebase()) return null;
      return ready ? snapshot : undefined;
    },
    () => undefined,
  );
}

export const accountsEnabled = (): boolean => getFirebase() !== null;

/** Plain words for Firebase sign-in errors. */
const MESSAGES: Record<string, string> = {
  "auth/invalid-email": "That email address doesn’t look right.",
  "auth/missing-password": "Type your password.",
  "auth/weak-password": "Use a password of at least 6 characters.",
  "auth/invalid-credential": "That email and password don’t match. Check them, or reset your password.",
  "auth/wrong-password": "That email and password don’t match. Check them, or reset your password.",
  "auth/user-not-found": "There’s no account with that email. Create one instead.",
  "auth/email-already-in-use": "That email already has an account. Sign in instead.",
  "auth/too-many-requests": "Too many tries. Wait a minute, then try again.",
  "auth/network-request-failed": "No internet connection. Check it and try again.",
  "auth/popup-closed-by-user": "The Google window was closed before signing in.",
  "auth/cancelled-popup-request": "The Google window was closed before signing in.",
  "auth/popup-blocked": "Your browser blocked the Google window. Allow pop-ups for this site and try again.",
  "auth/unauthorized-domain": "Google sign-in isn’t set up for this web address yet. Use email instead.",
  "auth/operation-not-allowed": "This way of signing in is turned off. Try another one.",
};

export function authMessage(err: unknown): string {
  const known = MESSAGES[codeOf(err)];
  if (known) return known;
  return err instanceof Error && !codeOf(err) ? err.message : "Couldn’t sign in. Try again.";
}
