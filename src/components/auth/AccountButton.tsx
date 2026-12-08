"use client";

import Link from "next/link";
import { LogOut, UserRound } from "lucide-react";
import { usePathname } from "next/navigation";
import { accountsEnabled, signOutNow, useAccount } from "@/lib/firebase/auth";
import { usePopover } from "@/components/ui/usePopover";
import { btn } from "@/components/ui/buttons";

/** Home app-bar entry: "Sign in" for guests, the account (with Sign out) once signed in. Hidden in local mode. */
export function AccountButton() {
  const account = useAccount();
  const path = usePathname();
  const { open, setOpen, ref } = usePopover();
  // undefined: still checking (and on the server). Local mode has no accounts to sign in to.
  if (account === undefined || !accountsEnabled()) return null;
  if (!account || account.isGuest) {
    return (
      <Link href={`/login?next=${encodeURIComponent(path || "/")}`} className={btn.soft}>
        <UserRound size={16} aria-hidden="true" /> Sign in
      </Link>
    );
  }
  const who = account.email ?? account.name ?? "Your account";
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={`Account: ${who}`}
        className={btn.icon}
      >
        <UserRound size={18} aria-hidden="true" />
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-64 animate-rise space-y-1 rounded-3xl glass-sheet p-3">
          <p className="truncate px-2 font-medium">{who}</p>
          <p className="px-2 pb-1 text-caption text-muted">Signed in · trips synced to your account</p>
          <SignOutButton />
        </div>
      )}
    </div>
  );
}

/** Sign out, then reload home so every screen starts again as a fresh guest. */
export function SignOutButton() {
  return (
    <button
      type="button"
      onClick={() => signOutNow().then(() => window.location.replace("/"))}
      className="flex w-full items-center gap-2 rounded-2xl px-2 py-2 text-left text-label hover:bg-subtle"
    >
      <LogOut size={16} aria-hidden="true" /> Sign out
    </button>
  );
}
