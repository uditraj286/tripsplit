"use client";

import { Camera } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AiThinking } from "@/components/ai/AiThinking";
import { useTripCtx } from "@/components/trip/TripContext";
import { postAi } from "@/lib/ai/client";
import type { ReceiptDraft } from "@/lib/ai/receipt";
import { messageOf, useToast } from "@/components/ui/Toast";
import { btn } from "@/components/ui/buttons";
import { runInBackground } from "@/lib/async";

/** Shrink the photo in the browser (max 1280 px, JPEG) so uploads stay small and fast. */
async function shrink(file: File): Promise<{ data: string; mimeType: "image/jpeg" }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const url = canvas.toDataURL("image/jpeg", 0.82);
  return { data: url.slice(url.indexOf(",") + 1), mimeType: "image/jpeg" };
}

/** Snap a bill: the AI reads the title, total, date and category, and the expense form opens pre-filled to check. */
export function ReceiptButton() {
  const { addExpense } = useTripCtx();
  const toast = useToast();
  const ref = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const [retryFile, setRetryFile] = useState<File | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const onFile = async (file: File | undefined) => {
    if (!file || request.current) return;
    setRetryFile(null);
    const controller = new AbortController();
    request.current = controller;
    setStatus("Preparing the photo");
    try {
      const { data, mimeType } = await shrink(file);
      if (controller.signal.aborted) return;
      setStatus("Reading the receipt");
      const d = await postAi<ReceiptDraft>("/api/ai/receipt", { image: data, mimeType }, controller.signal);
      if (controller.signal.aborted) return;
      addExpense({
        title: d.title ?? undefined,
        amount: d.amount ?? undefined,
        currency: d.currency ?? undefined,
        occurredAt: d.occurredAt ?? undefined,
        category: d.category ?? undefined,
        note: "Scanned from a bill",
      });
      toast(
        d.amount ? "Bill read. Check the details and save." : "Couldn't read the total. Please type it in.",
      );
    } catch (err) {
      if (!controller.signal.aborted) {
        setRetryFile(file);
        toast(messageOf(err), "error");
      }
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setStatus(null);
      if (ref.current) ref.current.value = "";
    }
  };
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => runInBackground(onFile(e.target.files?.[0]))}
      />
      {status ? (
        <AiThinking compact label={status} />
      ) : (
        <>
          <button type="button" onClick={() => ref.current?.click()} className={btn.soft}>
            <Camera size={17} aria-hidden="true" /> Scan receipt
          </button>
          {retryFile && (
            <button type="button" className={btn.ghost} onClick={() => runInBackground(onFile(retryFile))}>
              Retry receipt
            </button>
          )}
        </>
      )}
    </>
  );
}
