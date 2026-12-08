"use client";

import Link from "next/link";
import { ArrowRight, Copy } from "lucide-react";
import { ChatOrb } from "@/components/ai/chat/ChatOrb";
import type { Turn } from "@/components/ai/chat/useTripChat";
import { tripHref } from "@/components/layout/nav";
import { btn } from "@/components/ui/buttons";
import { useToast } from "@/components/ui/Toast";
import type { ChatReply } from "@/lib/ai/chat";
import { runInBackground } from "@/lib/async";

const SOURCES: Record<ChatReply["source"], string> = {
  trip: "Your trip data",
  ai: "Live from Google Search · check before you go",
  curated: "TripSplit travel notes",
  assistant: "",
};
const LINKS: Record<NonNullable<ChatReply["link"]>, string> = {
  balances: "View balances",
  expenses: "View expenses",
  route: "View route",
  settle: "View settlement",
};

export function ChatMessage({ turn, tripId }: { turn: Turn; tripId: string }) {
  const toast = useToast();
  const reply = turn.reply;
  const copy = async () => {
    if (!reply) return;
    try {
      await navigator.clipboard.writeText(reply.text);
      toast("Reply copied");
    } catch {
      toast("Couldn’t copy the reply.", "error");
    }
  };
  return (
    <li className="grid min-w-0 gap-3">
      <p className="chat-bubble justify-self-end whitespace-pre-wrap [overflow-wrap:anywhere]">
        <span className="sr-only">You: </span>
        {turn.question}
      </p>
      {reply && (
        <article className="chat-reply flex min-w-0 items-start gap-2.5">
          <ChatOrb size="avatar" />
          <div className="min-w-0 flex-1">
            <p className="whitespace-pre-wrap text-[0.95rem] leading-6 text-ink [overflow-wrap:anywhere]">
              <span className="sr-only">TripSplit: </span>
              {reply.text}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
              {SOURCES[reply.source] && (
                <span className="text-caption text-muted">{SOURCES[reply.source]}</span>
              )}
              {reply.link && (
                <Link
                  href={tripHref(tripId, reply.link)}
                  className="inline-flex min-h-8 items-center gap-1 rounded text-caption font-semibold text-accent hover:underline"
                >
                  {LINKS[reply.link]} <ArrowRight size={13} aria-hidden="true" />
                </Link>
              )}
              <button
                type="button"
                aria-label="Copy reply"
                className={btn.icon + " ml-auto !size-8 text-muted"}
                onClick={() => runInBackground(copy())}
              >
                <Copy size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        </article>
      )}
    </li>
  );
}
