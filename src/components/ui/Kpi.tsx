import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowUpRight, Sparkles, TriangleAlert, TrendingDown, TrendingUp } from "lucide-react";
import type { ReactNode } from "react";
import { btn } from "@/components/ui/buttons";

/** Green / red change chip with an arrow and words, so the colour is never the only signal. */
export function DeltaChip({ up, children, label }: { up: boolean; children: ReactNode; label?: string }) {
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-caption font-semibold ${
        up ? "bg-[#a3e635] text-[#1a2e05]" : "bg-[#ef4444] text-white"
      }`}
    >
      <Icon size={13} aria-hidden="true" />
      {label && <span className="sr-only">{label}</span>}
      {children}
    </span>
  );
}

/**
 * The reference's KPI tile: icon and label, a round ↗ button that opens the detail page, then a big number
 * with a change chip. Text under the number says what the chip compares against.
 */
export function KpiCard({
  icon: Icon,
  label,
  value,
  chip,
  note,
  href,
  linkLabel,
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  chip?: ReactNode;
  note?: ReactNode;
  href: string;
  linkLabel: string;
}) {
  return (
    <section
      className="glass-card print-card flex min-w-0 flex-col rounded-card p-5 sm:p-6"
      aria-label={label}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="flex min-w-0 items-center gap-2 text-[0.95rem] text-muted">
          <Icon size={18} aria-hidden="true" className="shrink-0" />
          <span className="truncate">{label}</span>
        </p>
        <Link href={href} className={btn.corner} aria-label={linkLabel}>
          <ArrowUpRight size={18} aria-hidden="true" />
        </Link>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-3 sm:mt-8">
        <p className="text-stat tabular-nums text-ink">{value}</p>
        {chip}
      </div>
      {note && <p className="mt-2 text-caption text-muted">{note}</p>}
    </section>
  );
}

/** The "AI forecast: …" / "Warning: …" strip at the foot of a card. The facts come from code. */
export function AiNote({ kind = "note", children }: { kind?: "note" | "warning"; children: ReactNode }) {
  const Icon = kind === "warning" ? TriangleAlert : Sparkles;
  return (
    <p className="ai-note mt-5 flex gap-3 rounded-2xl p-3.5 text-label leading-snug text-ink/90">
      <Icon size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
      <span>
        <b className="font-semibold text-ink">{kind === "warning" ? "Heads-up:" : "AI note:"}</b> {children}
      </span>
    </p>
  );
}
