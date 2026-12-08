"use client";

import type { ChatReply, CompareRow } from "@/lib/ai/chat";
import { Lightbulb } from "lucide-react";
import { MODE_ICON } from "@/components/route/ModeIcon";
import { layoutAnswer, type LayoutItem, type LayoutNode } from "@/lib/ai/answerLayout";

function Item({ item }: { item: LayoutItem }) {
  if (!item.label) return <li className="chat-row">{item.value}</li>;
  return (
    <li className="chat-row chat-row--pair">
      <span className="text-muted">{item.label}</span>
      <span className="font-semibold text-ink">{item.value}</span>
    </li>
  );
}

function Node({ node }: { node: LayoutNode }) {
  switch (node.kind) {
    case "lead":
      return <p className="text-[1.02rem] font-medium leading-snug text-ink">{node.text}</p>;
    case "para":
      return <p>{node.text}</p>;
    case "tip":
      return (
        <p className="chat-tip">
          <Lightbulb size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
          <span>
            <b className="font-semibold text-ink">Tip: </b>
            {node.text}
          </span>
        </p>
      );
    case "section":
      return (
        <section className="chat-section">
          {node.title && <h3 className="chat-section__title">{node.title}</h3>}
          <ul className="chat-rows">
            {node.items.map((item, i) => (
              <Item key={i} item={item} />
            ))}
          </ul>
        </section>
      );
  }
}

/**
 * Plain-text answers laid out for easy reading: the answer first, then titled sections of "Label: value" rows and
 * a tip box. The wording is untouched; only the layout changes.
 */
export function FormattedText({ text }: { text: string }) {
  const nodes = layoutAnswer(text);
  return (
    <div className="chat-prose">
      {nodes.map((node, i) => (
        <Node key={i} node={node} />
      ))}
    </div>
  );
}

const TAG_CLS: Record<CompareRow["tags"][number], string> = {
  Planned: "bg-ink/10 text-ink",
  Cheapest: "bg-good/15 text-good",
  Fastest: "bg-accent/15 text-accent",
  Greenest: "bg-good/15 text-good",
};

/** A transport comparison: the verdict in a sentence, then one card per option. */
export function CompareAnswer({ compare }: { compare: NonNullable<ChatReply["compare"]> }) {
  return (
    <div className="chat-prose">
      <p className="font-medium text-ink">{compare.verdict}</p>
      <div>
        <p className="mb-2 text-caption font-semibold uppercase tracking-wide text-muted">{compare.title}</p>
        <ul className="grid gap-2" aria-label="Travel options">
          {compare.rows.map((r) => {
            const Icon = MODE_ICON[r.mode];
            const planned = r.tags.includes("Planned");
            return (
              <li
                key={r.mode}
                className={`flex items-center gap-3 rounded-2xl border px-3 py-2.5 ${
                  planned ? "border-accent/50 bg-accent/[0.07]" : "border-line bg-ink/[0.03]"
                }`}
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink/[0.06] text-accent">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-ink">{r.label}</span>
                    {r.tags.map((t) => (
                      <span
                        key={t}
                        className={`rounded-full px-2 py-0.5 text-[0.7rem] font-semibold ${TAG_CLS[t]}`}
                      >
                        {t}
                      </span>
                    ))}
                  </span>
                  <span className="block text-caption text-muted">
                    {r.time} · {r.co2}
                  </span>
                </span>
                {r.cost && <span className="shrink-0 font-semibold tabular-nums text-ink">{r.cost}</span>}
              </li>
            );
          })}
        </ul>
      </div>
      <p className="text-caption text-muted">{compare.note}</p>
    </div>
  );
}
