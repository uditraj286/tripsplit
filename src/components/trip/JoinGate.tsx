"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { joinTrip } from "@/lib/data/actions";
import { useMe } from "@/lib/data/hooks";
import { btn, input } from "@/components/ui/buttons";
import { ErrorNote } from "@/components/ui/States";
import { messageOf } from "@/components/ui/Toast";

/** Shown when you open a trip you're not in: join with the code from the invite. */
export function JoinGate({ tripId, code: initialCode = "" }: { tripId?: string; code?: string }) {
  const { me, setName } = useMe();
  const router = useRouter();
  const [code, setCode] = useState(initialCode);
  const [name, setNameText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const shownName = name || me?.name || "";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shownName.trim()) return setError("Tell the group your name.");
    if (!/^[A-Za-z0-9]{6}$/.test(code.trim()))
      return setError("The join code has 6 letters and numbers, like K7QF3M.");
    setBusy(true);
    setError(null);
    try {
      const who = await setName(shownName);
      const id = await joinTrip(code, who);
      router.push(`/t/${id}`);
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };

  return (
    <main id="main" className="mx-auto max-w-md py-16 sm:py-24">
      <h1 className="text-display">Join the trip</h1>
      <p className="mt-3 text-muted">
        {tripId ? "You’re not in this trip yet. " : ""}You’ll be added from now on, so you’re only charged for
        expenses from when you join.
      </p>
      <form onSubmit={submit} className="mt-8 space-y-4">
        <div>
          <label htmlFor="join-name" className="mb-1 block text-label font-medium">
            Your name
          </label>
          <input
            id="join-name"
            className={input}
            autoComplete="given-name"
            maxLength={40}
            value={shownName}
            onChange={(e) => setNameText(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="join-code" className="mb-1 block text-label font-medium">
            Join code
          </label>
          <input
            id="join-code"
            className={`${input} font-mono uppercase tracking-[0.3em]`}
            maxLength={6}
            autoComplete="off"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <button type="submit" disabled={busy} className={`${btn.primary} w-full`}>
          {busy ? "Joining…" : "Join trip"}
        </button>
        <Link href="/" className={`${btn.ghost} w-full`}>
          Back to my trips
        </Link>
      </form>
    </main>
  );
}
