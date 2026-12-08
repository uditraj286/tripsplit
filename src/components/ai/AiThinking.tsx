import { Sparkles } from "lucide-react";

export function AiMark({ active = false, compact = false }: { active?: boolean; compact?: boolean }) {
  return (
    <span aria-hidden="true" className={`ai-mark ${compact ? "size-8" : "size-11"}`} data-active={active}>
      <Sparkles size={compact ? 15 : 20} strokeWidth={1.8} />
    </span>
  );
}

/** One status for the real task. The motion is decorative and never delays the message. */
export function AiThinking({ label, compact = false }: { label: string; compact?: boolean }) {
  return (
    <div role="status" className="ai-status flex min-w-0 items-center gap-3">
      <AiMark active compact={compact} />
      <span className="min-w-0 text-label font-medium text-ink">{label}</span>
      <span className="ai-pulse ml-auto shrink-0" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
    </div>
  );
}
