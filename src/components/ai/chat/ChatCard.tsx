"use client";

import Link from "next/link";
import {
  ArrowLeftRight,
  ArrowUp,
  CloudSun,
  MapPin,
  Route,
  Sparkles,
  Square,
  SquarePen,
  Utensils,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ChatMessage } from "@/components/ai/chat/ChatMessage";
import { ChatOrb } from "@/components/ai/chat/ChatOrb";
import { useTripChat } from "@/components/ai/chat/useTripChat";
import { tripHref } from "@/components/layout/nav";
import { useTripCtx } from "@/components/trip/TripContext";
import { btn } from "@/components/ui/buttons";

/** An icon that says what a suggested question is about. */
function chipIcon(question: string): LucideIcon {
  if (/weather|pack/i.test(question)) return CloudSun;
  if (/owe|pays|balance|settle/i.test(question)) return ArrowLeftRight;
  if (/spent|spend|cost/i.test(question)) return Wallet;
  if (/eat|food/i.test(question)) return Utensils;
  if (/route/i.test(question)) return Route;
  return MapPin;
}

function Chips({ items, onAsk, label }: { items: string[]; onAsk: (q: string) => void; label: string }) {
  if (!items.length) return null;
  return (
    <ul aria-label={label} className="flex flex-wrap justify-center gap-2">
      {items.map((question) => {
        const Icon = chipIcon(question);
        return (
          <li key={question} className="min-w-0 max-w-full">
            <button type="button" className="chat-chip" onClick={() => onAsk(question)}>
              <Icon size={17} aria-hidden="true" className="shrink-0 text-accent" />
              <span className="min-w-0 truncate">{question}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Welcome({
  tripName,
  onAsk,
  starters,
}: {
  tripName: string;
  onAsk: (q: string) => void;
  starters: string[];
}) {
  return (
    <div className="flex min-h-full flex-col items-center px-5 pb-4 pt-2 text-center">
      <h2 className="chat-title">
        Your <span className="text-accent">trip help</span> for every stop
      </h2>
      <div className="chat-stage">
        <ChatOrb />
      </div>
      <p className="mb-4 text-[1.05rem] text-ink/80">How can I help with {tripName}?</p>
      <Chips items={starters} onAsk={onAsk} label="Suggested questions" />
    </div>
  );
}

/**
 * The trip assistant, styled after a floating help card: a headline, a glowing orb, suggestion chips and a
 * pill composer. `onClose` makes it a panel; without it the close button returns to the trip overview.
 */
export function ChatCard({ onClose, autoFocus = false }: { onClose?: () => void; autoFocus?: boolean }) {
  const { bundle } = useTripCtx();
  const { turns, working, starters, followUps, ask, act, stop, reset } = useTripChat();
  const [text, setText] = useState("");
  const transcript = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const tripId = bundle.trip.id;

  useEffect(() => {
    if (autoFocus) input.current?.focus();
  }, [autoFocus]);
  useEffect(() => {
    const node = transcript.current;
    // Only follow a conversation; the welcome screen stays at the top.
    if (node) node.scrollTop = turns.length ? node.scrollHeight : 0;
  }, [turns, working]);

  const send = (question: string) => {
    if (!question.trim() || working) return;
    ask(question);
    setText("");
    input.current?.focus();
  };
  const closeClass = btn.icon + " chat-icon";

  return (
    <section aria-label="Trip assistant chat" className="chat-card">
      <header className="flex shrink-0 items-center gap-2 px-4 pt-4">
        <p className="chat-pill mr-auto">
          <Sparkles size={15} aria-hidden="true" className="shrink-0" />
          <span className="truncate">{bundle.trip.name}</span>
        </p>
        {turns.length > 0 && (
          <button
            type="button"
            className={closeClass}
            aria-label="New chat"
            title="New chat"
            onClick={() => {
              reset();
              input.current?.focus();
            }}
          >
            <SquarePen size={18} aria-hidden="true" />
          </button>
        )}
        {onClose ? (
          <button type="button" className={closeClass} aria-label="Close chat" onClick={onClose}>
            <X size={20} aria-hidden="true" />
          </button>
        ) : (
          <Link className={closeClass} href={tripHref(tripId, "")} aria-label="Close chat">
            <X size={20} aria-hidden="true" />
          </Link>
        )}
      </header>

      <div ref={transcript} className="chat-scroll min-h-0 flex-1 overflow-y-auto overscroll-y-contain">
        {turns.length === 0 ? (
          <Welcome tripName={bundle.trip.name} onAsk={send} starters={starters} />
        ) : (
          <div className="px-4 pb-4 pt-3">
            <div role="log" aria-label="Conversation">
              <ol className="space-y-5">
                {turns.map((turn) => (
                  <ChatMessage key={turn.id} turn={turn} tripId={tripId} onAct={(i) => act(turn.id, i)} />
                ))}
              </ol>
            </div>
            {working ? (
              <div role="status" className="mt-5 flex items-center gap-2.5 text-label font-medium text-ink">
                <ChatOrb size="avatar" thinking />
                {working}
              </div>
            ) : (
              <div className="mt-5">
                <Chips items={followUps} onAsk={send} label="Follow-up questions" />
              </div>
            )}
          </div>
        )}
      </div>

      <form
        className="flex shrink-0 items-end gap-2.5 px-4 pb-4 pt-2"
        onSubmit={(event) => {
          event.preventDefault();
          send(text);
        }}
      >
        <label className="sr-only" htmlFor="trip-chat-question">
          Ask about this trip
        </label>
        <textarea
          ref={input}
          id="trip-chat-question"
          value={text}
          maxLength={400}
          rows={1}
          placeholder="Ask, or say “Riya paid 600 for dinner”"
          className="chat-input"
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
        {working ? (
          <button type="button" aria-label="Stop response" onClick={stop} className="chat-send">
            <Square size={16} aria-hidden="true" fill="currentColor" />
          </button>
        ) : (
          <button type="submit" aria-label="Send message" disabled={!text.trim()} className="chat-send">
            <ArrowUp size={22} aria-hidden="true" />
          </button>
        )}
      </form>
    </section>
  );
}
