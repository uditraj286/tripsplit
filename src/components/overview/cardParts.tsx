import type React from "react";

/** Shared look for the overview cards. */
export const cardCls = "glass-card print-card relative min-w-0 rounded-card p-5 sm:p-6";

export const Title = ({ id, children }: { id: string; children: React.ReactNode }) => (
  <h2 id={id} className="text-[1.2rem] font-medium tracking-[-0.01em] text-ink">
    {children}
  </h2>
);
