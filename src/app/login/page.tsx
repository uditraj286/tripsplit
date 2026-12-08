import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/AuthCard";
import { Logo } from "@/components/ui/Logo";
import { safeNext } from "@/lib/safeNext";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <div className="grid min-h-dvh place-items-center px-4 py-10">
      <main id="main" className="w-full max-w-md">
        <Link href="/" className="mb-6 inline-flex" aria-label="TripSplit home">
          <Logo />
        </Link>
        <AuthCard next={safeNext(next)} />
      </main>
    </div>
  );
}
