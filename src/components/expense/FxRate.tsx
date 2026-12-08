"use client";

import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { input } from "@/components/ui/buttons";

/** Exchange-rate field with a "Get today's rate" helper (ECB rates via our /api/fx). Typing a rate always works. */
export function FxRate({
  from,
  to,
  value,
  onChange,
}: {
  from: string;
  to: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const [status, setStatus] = useState<string>("");
  const fetchRate = async () => {
    setStatus("Fetching…");
    try {
      const res = await fetch(`/api/fx?from=${from}&to=${to}`);
      const data = (await res.json()) as { rate?: number; error?: string };
      if (!res.ok || !data.rate) throw new Error(data.error ?? "No rate");
      onChange(String(data.rate));
      setStatus("Today's rate filled in. The rate is locked when you save.");
    } catch {
      setStatus("Couldn't fetch a rate right now. Type the rate from your bank or card app.");
    }
  };
  return (
    <div className="mt-3 flex flex-wrap items-end gap-2">
      <div className="min-w-0 flex-1">
        <label htmlFor="exp-rate" className="mb-1 block text-caption text-muted">
          1 {from} = ? {to}
        </label>
        <input
          id="exp-rate"
          inputMode="decimal"
          className={input}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      <button
        type="button"
        onClick={fetchRate}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full glass-chip px-4 text-label hover:bg-line/60"
      >
        <RefreshCw size={14} aria-hidden="true" /> Get today’s rate
      </button>
      <p className="w-full text-caption text-muted" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
