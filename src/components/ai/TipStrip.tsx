"use client";

import Link from "next/link";
import { ArrowUpRight, CircleCheck, Lightbulb, MessageCircleQuestion, TriangleAlert } from "lucide-react";
import { useTripChat } from "@/components/ai/chat/useTripChat";
import { useRecommendations } from "@/components/ai/useRecommendations";
import { Card } from "@/components/ui/Card";
import { btn } from "@/components/ui/buttons";
import type { Recommendation, TipPage } from "@/lib/ai/recommend";

const TONE = {
  good: { Icon: CircleCheck, cls: "text-good", label: "Good news" },
  bad: { Icon: TriangleAlert, cls: "text-bad", label: "Heads-up" },
  info: { Icon: Lightbulb, cls: "text-accent", label: "Tip" },
} as const;

function TipAction({ tip }: { tip: Recommendation }) {
  const { openPanel } = useTripChat();
  const cls = `${btn.ghost} min-h-10 shrink-0 px-3 text-accent hover:text-accent`;
  if (tip.action.kind === "link")
    return (
      <Link href={tip.action.href} className={cls}>
        Open <ArrowUpRight size={16} aria-hidden="true" />
      </Link>
    );
  const { prompt } = tip.action;
  if (!prompt) return null;
  return (
    <button type="button" className={cls} onClick={() => openPanel(prompt)}>
      <MessageCircleQuestion size={16} aria-hidden="true" /> Ask why
    </button>
  );
}

/**
 * "Smart tips" for one page: ways to save money and time, worked out by code from the live trip.
 * "Ask why" opens the assistant with a ready question; only then may the AI model explain, using the same numbers.
 */
export function TipStrip({
  page,
  limit = 3,
  title = "Smart tips",
  className = "",
  exclude = [],
}: {
  page: TipPage;
  limit?: number;
  title?: string;
  className?: string;
  /** Tip ids already answered elsewhere on the page. */
  exclude?: string[];
}) {
  const tips = useRecommendations(limit + exclude.length, page)
    .filter((t) => !exclude.includes(t.id))
    .slice(0, limit);
  if (!tips.length) return null;
  return (
    <Card id={`tips-${page}`} title={title} className={`no-print ${className}`}>
      <ul className="-mt-1 divide-y divide-line">
        {tips.map((tip) => {
          const { Icon, cls, label } = TONE[tip.tone];
          return (
            <li
              key={tip.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 first:pt-0 last:pb-0"
            >
              <Icon size={18} aria-label={label} role="img" className={`shrink-0 ${cls}`} />
              <p className="min-w-0 flex-1 basis-52 text-label leading-snug text-ink">{tip.text}</p>
              <TipAction tip={tip} />
            </li>
          );
        })}
      </ul>
      {tips.some((t) => /^(cheaper|faster)-/.test(t.id)) && (
        <p className="mt-3 text-caption text-muted">Fares are typical estimates. Check before you book.</p>
      )}
    </Card>
  );
}
