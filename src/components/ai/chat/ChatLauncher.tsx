"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { ChatCard } from "@/components/ai/chat/ChatCard";
import { ChatOrb } from "@/components/ai/chat/ChatOrb";
import { useTripChat } from "@/components/ai/chat/useTripChat";

/** A floating orb on every trip page that opens the assistant as a panel (a full sheet on phones). */
export function ChatLauncher() {
  const pathname = usePathname();
  const { panelOpen: open, openPanel, closePanel: close } = useTripChat();
  const button = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  // Hand focus back to the orb once the panel has closed (it is hidden while the panel is open).
  useEffect(() => {
    if (wasOpen.current && !open) button.current?.focus();
    wasOpen.current = open;
  }, [open]);
  if (pathname.endsWith("/assistant")) return null;
  return (
    <div className="no-print">
      {open && (
        <div
          role="dialog"
          aria-label="Ask TripSplit"
          className="chat-panel"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              close();
            }
          }}
        >
          <ChatCard onClose={close} autoFocus />
        </div>
      )}
      <button
        ref={button}
        type="button"
        aria-label="Ask TripSplit"
        aria-expanded={open}
        title="Ask TripSplit"
        className="chat-launcher"
        data-open={open}
        onClick={() => (open ? close() : openPanel())}
      >
        <ChatOrb size="launcher" />
      </button>
    </div>
  );
}
