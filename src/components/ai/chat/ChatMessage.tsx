"use client";

import Link from "next/link";
import { ArrowRight, Check, CircleAlert, Copy, Loader2 } from "lucide-react";
import { ChatOrb } from "@/components/ai/chat/ChatOrb";
import { CompareAnswer, FormattedText } from "@/components/ai/chat/ChatAnswer";
import type { ActionState, Turn } from "@/components/ai/chat/useTripChat";
import type { ChatAction } from "@/lib/ai/chatActions";
import { tripHref } from "@/components/layout/nav";
import { btn } from "@/components/ui/buttons";
import { useToast } from "@/components/ui/Toast";
import type { ChatReply } from "@/lib/ai/chat";
import { runInBackground } from "@/lib/async";

const SOURCES: Record<ChatReply["source"], string> = {
  trip: "Your trip data",
  ai: "Live from Google Search · check before you go",
  model: "From the AI model · check before you go",
  curated: "TripSplit travel notes",
  assistant: "",
};
const LINKS: Record<NonNullable<ChatReply["link"]>, string> = {
  balances: "View balances",
  expenses: "View expenses",
  route: "View route",
  settle: "View settlement",
};

const STATE_ICON = { busy: Loader2, done: Check, error: CircleAlert } as const;
const STATE_CLS = { busy: "text-muted", done: "text-good", error: "text-bad" } as const;

/** The changes a reply proposes, one button each. Nothing is saved until one is tapped (ADR-0019). */
function ActionButtons({
  actions,
  acted,
  onAct,
}: {
  actions: readonly ChatAction[];
  acted: Turn["acted"];
  onAct: (index: number) => void;
}) {
  return (
    <ul className="mt-3 grid gap-2" aria-label="Changes you can make">
      {actions.map((a, i) => {
        const state: ActionState | undefined = acted?.[i];
        if (!state)
          return (
            <li key={a.label}>
              <button
                type="button"
                className={`${btn.soft} min-h-10 w-full justify-start text-left`}
                onClick={() => onAct(i)}
              >
                {a.label}
              </button>
            </li>
          );
        const Icon = STATE_ICON[state.status];
        return (
          <li
            key={a.label}
            className={`flex items-start gap-2 rounded-2xl px-3 py-2 text-label ${STATE_CLS[state.status]}`}
          >
            <Icon
              size={16}
              aria-hidden="true"
              className={`mt-0.5 shrink-0 ${state.status === "busy" ? "motion-safe:animate-spin" : ""}`}
            />
            <span role="status">
              <span className="sr-only">{a.label}: </span>
              {state.note}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function ChatMessage({
  turn,
  tripId,
  onAct,
}: {
  turn: Turn;
  tripId: string;
  onAct?: (index: number) => void;
}) {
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
        <article className="chat-reply min-w-0">
          <p
            className="mb-1.5 flex items-center gap-2 text-caption font-semibold text-muted"
            aria-hidden="true"
          >
            <ChatOrb size="avatar" />
            TripSplit
          </p>
          <div className="min-w-0">
            <div className="text-[0.95rem] leading-6 text-ink [overflow-wrap:anywhere]">
              <span className="sr-only">TripSplit: </span>
              {reply.compare ? (
                <CompareAnswer compare={reply.compare} />
              ) : (
                <FormattedText text={reply.text} />
              )}
            </div>
            {reply.actions && onAct && (
              <ActionButtons actions={reply.actions} acted={turn.acted} onAct={onAct} />
            )}
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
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
