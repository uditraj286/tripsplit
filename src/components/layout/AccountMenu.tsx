"use client";

import Link from "next/link";
import { useTripCtx } from "@/components/trip/TripContext";
import { getRepo } from "@/lib/data";
import { useAccount } from "@/lib/firebase/auth";
import { SignOutButton } from "@/components/auth/AccountButton";
import { usePopover } from "@/components/ui/usePopover";
import { Avatar } from "@/components/ui/Avatar";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

export function AccountMenu() {
  const { bundle, me } = useTripCtx();
  const { open, setOpen, ref } = usePopover();
  const account = useAccount();
  const m = bundle.members.find((x) => x.uid === me.uid);
  const cloud = getRepo().mode === "cloud";
  const signedIn = account && !account.isGuest;
  const loginHref = "/login?next=" + encodeURIComponent("/t/" + bundle.trip.id);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label="Your account"
        className="rounded-full ring-2 ring-accent/60 transition hover:ring-accent"
      >
        <Avatar name={m?.name ?? me.name} color={m?.color ?? 0} size={40} label={false} />
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-64 animate-rise space-y-1 rounded-3xl glass-sheet p-3">
          <p className="px-2 font-medium">{m?.name ?? me.name}</p>
          <p className="px-2 pb-2 text-caption text-muted">
            {m?.role === "admin" ? "Trip admin" : "Member"} ·{" "}
            {cloud ? "synced" : "local mode, this browser only"}
          </p>
          <div className="flex items-center justify-between rounded-2xl px-2 py-1 text-label hover:bg-subtle">
            Dark theme
            <ThemeToggle className="inline-grid h-9 w-9 place-items-center rounded-full bg-subtle" />
          </div>
          {cloud && signedIn && (
            <p className="truncate px-2 text-caption text-muted">
              Signed in as {account.email ?? account.name}
            </p>
          )}
          {cloud && !signedIn && (
            <Link href={loginHref} className="block rounded-2xl px-2 py-2 text-label hover:bg-subtle">
              Sign in to save trips to your account
            </Link>
          )}
          <Link
            href={`/t/${bundle.trip.id}/people`}
            className="block rounded-2xl px-2 py-2 text-label hover:bg-subtle"
          >
            My name and UPI id
          </Link>
          <Link href="/" className="block rounded-2xl px-2 py-2 text-label hover:bg-subtle">
            All my trips
          </Link>
          {cloud && signedIn && <SignOutButton />}
        </div>
      )}
    </div>
  );
}
