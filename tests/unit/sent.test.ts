import { describe, expect, it, vi } from "vitest";
import { sent } from "@/lib/data/firestoreRepo";

describe("waiting for a write", () => {
  it("finishes as soon as the server accepts the write", async () => {
    await expect(sent(Promise.resolve(), 1000)).resolves.toBeUndefined();
  });

  it("throws a quick rejection, such as a rules error", async () => {
    await expect(sent(Promise.reject(new Error("permission-denied")), 1000)).rejects.toThrow(
      "permission-denied",
    );
  });

  it("moves on after the wait when the server is slow, and does not hang", async () => {
    vi.useFakeTimers();
    let done = false;
    const slow = new Promise<void>(() => undefined);
    const p = sent(slow, 1500).then(() => {
      done = true;
    });
    await vi.advanceTimersByTimeAsync(1499);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await p;
    expect(done).toBe(true);
    vi.useRealTimers();
  });
});
