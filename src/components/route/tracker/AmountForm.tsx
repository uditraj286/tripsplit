import type { FormEvent, ReactNode } from "react";
import { btn, input } from "@/components/ui/buttons";

/** A compact labelled amount field with its button, used for "log a fare" and "set an alert". */
export function AmountForm({
  id,
  title,
  hint,
  value,
  onChange,
  onSubmit,
  action,
  disabled,
  symbol,
  children,
}: {
  symbol: string;
  id: string;
  title: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
  onSubmit: (e: FormEvent) => void;
  action: string;
  disabled: boolean;
  children?: ReactNode;
}) {
  return (
    <form onSubmit={onSubmit} className="grid gap-2" aria-labelledby={`${id}-t`}>
      <div>
        <p id={`${id}-t`} className="text-label font-medium">
          {title}
        </p>
        <p className="text-caption text-muted">{hint}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {children}
        <label className="sr-only" htmlFor={id}>
          {title}: price for one person
        </label>
        <div className="relative min-w-[7rem] flex-1">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
          >
            {symbol}
          </span>
          <input
            id={id}
            className={`${input} pl-8`}
            inputMode="decimal"
            placeholder="per person"
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
        <button type="submit" className={`${btn.primary} shrink-0`} disabled={disabled}>
          {action}
        </button>
      </div>
    </form>
  );
}
