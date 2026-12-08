"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import {
  accountsEnabled,
  authMessage,
  createAccount,
  resetPassword,
  signInWithEmail,
  signInWithGoogle,
  useAccount,
} from "@/lib/firebase/auth";
import { btn, input } from "@/components/ui/buttons";
import { runInBackground } from "@/lib/async";

type Mode = "in" | "up";

const COPY: Record<Mode, { title: string; lead: string; submit: string; busy: string }> = {
  in: {
    title: "Sign in",
    lead: "Your trips, expenses and balances on every device.",
    submit: "Sign in",
    busy: "Signing in…",
  },
  up: {
    title: "Create an account",
    lead: "Trips you made as a guest move into your new account.",
    submit: "Create account",
    busy: "Creating…",
  },
};

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
}

/**
 * Sign in, create an account, Google, password reset and guest access in one card. After signing in the page
 * reloads at `next`, so every screen starts again with the new account's trips.
 */
export function AuthCard({ next }: { next: string }) {
  const account = useAccount();
  const [mode, setMode] = useState<Mode>("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const copy = COPY[mode];
  const done = () => window.location.assign(next);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      await work();
    } catch (err) {
      const message = authMessage(err);
      setError(message);
      if (mode === "up" && message.includes("Sign in instead")) setMode("in");
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    runInBackground(
      run(async () => {
        if (mode === "in") await signInWithEmail(email, password);
        else await createAccount(email, password, name);
        done();
      }),
    );
  };

  const google = () =>
    run(async () => {
      await signInWithGoogle();
      done();
    });

  const forgot = () =>
    run(async () => {
      if (!email.trim()) throw new Error("Type your email first, then tap Forgot password.");
      await resetPassword(email);
      setNote(`If ${email.trim()} has an account, a reset link is on its way. Check your inbox.`);
    });

  // The server can't see Firebase, so wait until the browser has checked (account is no longer undefined).
  if (account !== undefined && !accountsEnabled()) {
    return (
      <div className="rounded-card glass-card p-6 sm:p-8">
        <h1 className="text-title text-ink">Accounts are off on this server</h1>
        <p className="mt-2 text-muted">Your trips are saved in this browser. You can still plan and split.</p>
        <Link href={next} className={`${btn.primary} mt-5`}>
          Continue without an account
        </Link>
      </div>
    );
  }

  const signedIn = account && !account.isGuest;
  return (
    <div className="rounded-card glass-card p-6 sm:p-8">
      <h1 className="text-title text-ink">{copy.title}</h1>
      <p className="mt-1 text-muted">{copy.lead}</p>
      {signedIn && (
        <p className="mt-3 rounded-2xl bg-good/10 px-4 py-2 text-label text-ink" role="status">
          You’re signed in as {account.email ?? account.name ?? "your account"}.{" "}
          <Link href={next} className="font-medium underline">
            Continue
          </Link>
        </p>
      )}

      <div
        role="radiogroup"
        aria-label="Choose"
        className="mt-5 grid grid-cols-2 gap-1 rounded-full bg-ink/[0.05] p-1"
      >
        {(["in", "up"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => {
              setMode(m);
              setError(null);
            }}
            className={`min-h-10 rounded-full text-label font-medium transition ${
              mode === m ? "bg-white text-[#141226] shadow" : "text-muted hover:text-ink"
            }`}
          >
            {COPY[m].title}
          </button>
        ))}
      </div>

      <button type="button" onClick={google} disabled={busy} className={`${btn.soft} mt-5 w-full`}>
        <GoogleMark /> Continue with Google
      </button>

      <p className="my-4 flex items-center gap-3 text-caption text-muted" aria-hidden="true">
        <span className="h-px flex-1 bg-line" /> or with email <span className="h-px flex-1 bg-line" />
      </p>

      <form onSubmit={submit} className="space-y-3" noValidate>
        {mode === "up" && (
          <label htmlFor="auth-name" className="block text-label text-ink">
            Your name <span className="text-muted">(optional)</span>
            <input
              id="auth-name"
              className={`${input} mt-1`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              maxLength={40}
            />
          </label>
        )}
        <label htmlFor="auth-email" className="block text-label text-ink">
          Email
          <input
            id="auth-email"
            className={`${input} mt-1`}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            inputMode="email"
            required
          />
        </label>
        <div>
          <label htmlFor="auth-password" className="block text-label text-ink">
            Password
          </label>
          <div className="relative mt-1">
            <input
              id="auth-password"
              className={`${input} pr-12`}
              type={show ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "in" ? "current-password" : "new-password"}
              minLength={6}
              required
              aria-describedby={mode === "up" ? "auth-password-hint" : undefined}
            />
            <button
              type="button"
              onClick={() => setShow(!show)}
              aria-label={show ? "Hide password" : "Show password"}
              aria-pressed={show}
              className="absolute right-1 top-1/2 inline-grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full text-muted hover:text-ink"
            >
              {show ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
          {mode === "up" && (
            <p id="auth-password-hint" className="mt-1 text-caption text-muted">
              At least 6 characters.
            </p>
          )}
        </div>

        {error && (
          <p role="alert" className="rounded-2xl bg-bad/10 px-4 py-2 text-label text-bad">
            {error}
          </p>
        )}
        {note && (
          <p role="status" className="rounded-2xl bg-good/10 px-4 py-2 text-label text-ink">
            {note}
          </p>
        )}

        <button type="submit" disabled={busy} className={`${btn.primary} w-full`}>
          {busy ? copy.busy : copy.submit}
        </button>
      </form>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-label">
        {mode === "in" ? (
          <button
            type="button"
            onClick={forgot}
            disabled={busy}
            className="text-muted underline hover:text-ink"
          >
            Forgot password?
          </button>
        ) : (
          <span />
        )}
        <Link href={next} className="font-medium text-ink underline">
          Continue as a guest
        </Link>
      </div>
      <p className="mt-4 text-caption text-muted">
        As a guest, trips stay in this browser. Sign in to see them on your phone and laptop.
      </p>
    </div>
  );
}
