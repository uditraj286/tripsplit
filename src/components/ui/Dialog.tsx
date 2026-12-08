"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

const sheetClass =
  "m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-[24px] glass-sheet p-0 text-ink backdrop:bg-black/40 sm:m-auto sm:rounded-card";
const fullClass =
  "m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-surface p-0 text-ink backdrop:bg-black/40";

/**
 * Native <dialog> as a modal sheet: focus is trapped and restored by the browser, Escape closes it.
 * Slides up from the bottom on phones (thumb reach), centred on larger screens.
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
  wide = false,
  full = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
  /** Edge to edge on every screen (the full-screen map). Children lay themselves out under the title bar. */
  full?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const width = wide ? "sm:max-w-2xl" : "sm:max-w-lg";
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={full ? fullClass : `${sheetClass} ${width}`}
    >
      {open && (
        <div className={full ? "flex h-full flex-col" : "animate-rise p-5 sm:p-7"}>
          <div
            className={`flex items-center justify-between gap-3 ${full ? "border-b border-line px-4 py-2.5" : "mb-5"}`}
          >
            <h2 className="text-title">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              className="inline-grid h-10 w-10 place-items-center rounded-full border border-line bg-surface hover:bg-subtle"
              aria-label="Close"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
