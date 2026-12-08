import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { AiMark } from "@/components/ai/AiThinking";
import { tripHref } from "@/components/layout/nav";

export function AssistantCard({ tripId }: { tripId: string }) {
  return (
    <Link
      href={tripHref(tripId, "assistant")}
      className="ai-welcome glass-card group flex min-w-0 flex-col justify-between gap-5 rounded-card p-5 transition hover:border-accent/40 sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <AiMark />
        <ArrowUpRight
          size={21}
          aria-hidden="true"
          className="text-accent transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
        />
      </div>
      <div>
        <h2 className="text-title text-ink">Ask TripSplit</h2>
        <p className="mt-1 text-label text-muted">
          Understand your balances or plan what to do at your next stop.
        </p>
      </div>
    </Link>
  );
}
