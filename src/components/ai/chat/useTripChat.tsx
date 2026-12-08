"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTripCtx } from "@/components/trip/TripContext";
import { CHAT_FALLBACK, planChat, travelReply, type ChatReply } from "@/lib/ai/chat";
import { chatFacts, hideNames, restoreNames } from "@/lib/ai/chatFacts";
import { postAi } from "@/lib/ai/client";
import { chatAnswerSchema, type TravelIdeas } from "@/lib/ai/schemas";
import { getTravelIdeas } from "@/lib/ai/travelClient";
import { runInBackground } from "@/lib/async";
import type { Stop } from "@/lib/domain/types";
import { orderStops } from "@/lib/engine/route";
import { messageOf } from "@/components/ui/Toast";
import { runAction } from "@/components/ai/chat/runAction";

/** Per action button on a reply: running, done (with what happened) or failed (with why). */
export type ActionState = { status: "busy" | "done" | "error"; note: string };
export type Turn = {
  id: number;
  question: string;
  stopId?: string;
  reply?: ChatReply;
  acted?: Record<number, ActionState>;
};

export interface TripChatState {
  turns: Turn[];
  /** What the assistant is doing right now, e.g. "Checking live info". Null when idle. */
  working: string | null;
  /** Starter chips for an empty chat. */
  starters: string[];
  /** Follow-up chips after the latest reply. */
  followUps: string[];
  ask: (question: string) => void;
  /** Carry out action `index` of a reply, after the person tapped its button. */
  act: (turnId: number, index: number) => void;
  stop: () => void;
  reset: () => void;
  /** Whether the floating panel is open. */
  panelOpen: boolean;
  /** Open the floating panel, asking `question` first when given (used by "Ask why" on tips). */
  openPanel: (question?: string) => void;
  closePanel: () => void;
}

const TripChatContext = createContext<TripChatState | null>(null);

function stayDays(stop: Stop): number {
  if (stop.arriveAt === null || stop.departAt === null) return 1;
  return Math.min(30, Math.max(1, Math.ceil((stop.departAt - stop.arriveAt) / 86_400_000)));
}

/** The first stop still ahead, else the last one: the place people are most likely to ask about. */
function focusStop(stops: Stop[], now: number): Stop | undefined {
  return stops.find((s) => s.arriveAt !== null && s.arriveAt > now) ?? stops.at(-1);
}

/** One conversation per trip, shared by the floating panel and the Ask TripSplit tab. */
export function TripChatProvider({ children }: { children: ReactNode }) {
  const { bundle, me, analysis } = useTripCtx();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [working, setWorking] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const request = useRef<AbortController | null>(null);
  const previousStop = useRef<string | undefined>(undefined);
  const ideas = useRef(new Map<string, TravelIdeas>());
  const sequence = useRef(0);
  const [now] = useState(() => Date.now());

  useEffect(() => () => request.current?.abort(), []);

  const stops = orderStops(bundle.stops);
  const place = focusStop(stops, now);
  const settled = analysis.settlement.length === 0;
  const starters = [
    settled && place ? `Weather in ${place.name} this week?` : "Who pays whom?",
    "How much have we spent?",
    place ? `Ideas for ${place.name}` : "What’s our route?",
  ];
  const lastStop = stops.find((s) => s.id === turns.findLast((t) => t.stopId)?.stopId);
  const asked = new Set(turns.map((t) => t.question));
  const followUps = (
    lastStop
      ? [
          `Where should we eat in ${lastStop.name}?`,
          `What can we visit in ${lastStop.name}?`,
          `Weather in ${lastStop.name} this week?`,
        ]
      : [
          "Why are our shares different?",
          "Who pays whom?",
          place ? `Ideas for ${place.name}` : "What’s our route?",
        ]
  )
    .filter((q) => !asked.has(q))
    .slice(0, 3);

  const finish = (id: number, reply: ChatReply, stopId?: string) =>
    setTurns((list) => list.map((turn) => (turn.id === id ? { ...turn, reply, stopId } : turn)));

  const run = async (label: string, id: number, task: (signal: AbortSignal) => Promise<void>) => {
    const controller = new AbortController();
    request.current = controller;
    setWorking(label);
    try {
      await task(controller.signal);
    } catch {
      if (!controller.signal.aborted) finish(id, { text: CHAT_FALLBACK, source: "assistant" });
    } finally {
      if (request.current === controller) {
        request.current = null;
        setWorking(null);
      }
    }
  };

  const askLive = (id: number, question: string) =>
    run("Checking live info", id, async (signal) => {
      const facts = chatFacts(bundle, analysis, me.uid);
      const history = turns
        .filter((t) => t.reply)
        .slice(-4)
        .map((t) => ({
          q: hideNames(t.question, bundle).slice(0, 400),
          a: hideNames(t.reply?.text ?? "", bundle).slice(0, 400),
        }));
      const body = { question: hideNames(question, bundle), facts: facts.text, history };
      const res = chatAnswerSchema.parse(await postAi<unknown>("/api/ai/chat", body, signal));
      if (signal.aborted) return;
      finish(id, {
        text: restoreNames(res.answer, facts.aliases),
        source: res.source,
        link: res.link ?? undefined,
      });
    });

  const askIdeas = (id: number, stop: Stop, topic: Parameters<typeof travelReply>[1]) => {
    const key = `${stop.name}|${stayDays(stop)}`;
    const cached = ideas.current.get(key);
    if (cached) return finish(id, travelReply(stop, topic, cached.data, cached.source), stop.id);
    return run(`Finding ideas for ${stop.name}`, id, async (signal) => {
      const result = await getTravelIdeas(stop.name, stayDays(stop), signal);
      if (signal.aborted) return;
      if (result.source === "ai") ideas.current.set(key, result);
      finish(id, travelReply(stop, topic, result.data, result.source), stop.id);
    });
  };

  const ask = (raw: string) => {
    const question = raw.trim().slice(0, 400);
    if (!question || request.current) return;
    const id = ++sequence.current;
    setTurns((list) => [...list, { id, question }]);
    const plan = planChat(question, bundle, analysis, me.uid, previousStop.current);
    if ("reply" in plan) return finish(id, plan.reply);
    if ("ask" in plan) return runInBackground(askLive(id, question));
    previousStop.current = plan.stop.id;
    runInBackground(Promise.resolve(askIdeas(id, plan.stop, plan.topic)));
  };

  const mark = (turnId: number, index: number, state: ActionState) =>
    setTurns((list) =>
      list.map((t) => (t.id === turnId ? { ...t, acted: { ...t.acted, [index]: state } } : t)),
    );

  const act = (turnId: number, index: number) => {
    const turn = turns.find((t) => t.id === turnId);
    const action = turn?.reply?.actions?.[index];
    if (!action || turn?.acted?.[index]) return;
    mark(turnId, index, { status: "busy", note: "Saving…" });
    runInBackground(
      runAction(bundle, me, action)
        .then((note) => mark(turnId, index, { status: "done", note }))
        .catch((e: unknown) => mark(turnId, index, { status: "error", note: messageOf(e) })),
    );
  };

  const cancel = () => {
    request.current?.abort();
    request.current = null;
    setWorking(null);
  };
  const stop = () => {
    cancel();
    finish(sequence.current, {
      source: "assistant",
      text: "Response stopped. You can ask again whenever you’re ready.",
    });
  };
  const reset = () => {
    cancel();
    previousStop.current = undefined;
    setTurns([]);
  };

  const openPanel = (question?: string) => {
    setPanelOpen(true);
    if (question) ask(question);
  };
  const closePanel = () => setPanelOpen(false);

  const value = {
    turns,
    working,
    starters,
    followUps,
    ask,
    act,
    stop,
    reset,
    panelOpen,
    openPanel,
    closePanel,
  };
  return <TripChatContext.Provider value={value}>{children}</TripChatContext.Provider>;
}

export function useTripChat(): TripChatState {
  const chat = useContext(TripChatContext);
  if (!chat) throw new Error("useTripChat must be used inside TripChatProvider");
  return chat;
}

/** The photo behind the chat card: the stop the group is heading to. */
export function useFocusStop(): Stop | undefined {
  const { bundle } = useTripCtx();
  const [now] = useState(() => Date.now());
  return useMemo(() => focusStop(orderStops(bundle.stops), now), [bundle.stops, now]);
}
