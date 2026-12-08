import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type * as GroqModule from "@/lib/ai/groq";

const first = vi.fn();
const second = vi.fn();
vi.mock("@/lib/ai/groq", async (orig) => ({
  ...(await orig<typeof GroqModule>()),
  groqKeys: () => [
    { apiKey: "k1", name: "key 1" },
    { apiKey: "k2", name: "key 2" },
  ],
  textModels: () => ["m1", "m2"],
  visionModels: () => ["v1"],
  // Each key has its own mock, so a test can make one key fail and the other answer.
  groqChat: (key: { name: string }, req: unknown, signal: AbortSignal) =>
    key.name === "key 1" ? first(req, signal) : second(req, signal),
}));

const { askJson } = await import("@/lib/ai/ask");
const { failureOf, inOrder, noteFailure, resetKeyHealth, retryAfterMs, usable } =
  await import("@/lib/ai/keyHealth");

const schema = z.object({ answer: z.string() });
const ask = () => askJson(schema, { system: "s", parts: [{ text: "q" }] });
const QUOTA = new Error("429 Rate limit reached on tokens per day (TPD)");

beforeEach(() => {
  first.mockReset();
  second.mockReset();
  resetKeyHealth();
});

afterEach(() => vi.useRealTimers());

describe("two Groq keys", () => {
  it("uses just the primary when it replies quickly", async () => {
    vi.useFakeTimers();
    first.mockResolvedValue({ text: '{"answer":"primary"}' });
    expect(await ask()).toMatchObject({ data: { answer: "primary" } });
    await vi.advanceTimersByTimeAsync(3_001);
    expect(second).not.toHaveBeenCalled();
  });

  it("starts the backup after three seconds and aborts the pending primary", async () => {
    vi.useFakeTimers();
    first.mockImplementation(() => new Promise(() => {}));
    second.mockResolvedValue({ text: '{"answer":"backup"}' });
    const pending = ask();
    await vi.advanceTimersByTimeAsync(2_999);
    expect(second).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toMatchObject({ data: { answer: "backup" } });
    expect((first.mock.calls[0]?.[1] as AbortSignal).aborted).toBe(true);
  });

  it("gives both pending attempts the same final deadline", async () => {
    vi.useFakeTimers();
    first.mockImplementation(() => new Promise(() => {}));
    second.mockImplementation(() => new Promise(() => {}));
    const pending = askJson(schema, { system: "s", parts: [{ text: "q" }], deadlineMs: 5_000 });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await pending).toBeNull();
    expect((first.mock.calls[0]?.[1] as AbortSignal).aborted).toBe(true);
    expect((second.mock.calls[0]?.[1] as AbortSignal).aborted).toBe(true);
  });

  it("does not pick an invalid response over a valid backup", async () => {
    first.mockResolvedValue({ text: '{"unrelated":"invalid"}' });
    second.mockResolvedValue({ text: '{"answer":"valid"}' });
    expect(await ask()).toMatchObject({ data: { answer: "valid" } });
  });

  it("answers from the second key at once when the first is overloaded, with the same model", async () => {
    first.mockRejectedValueOnce(new Error("503 UNAVAILABLE: high demand"));
    second.mockResolvedValueOnce({ text: '{"answer":"from key 2"}' });
    const res = await ask();
    expect(res).toMatchObject({ model: "m1", data: { answer: "from key 2" } });
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("tries the key that just failed last on the next question", async () => {
    first.mockRejectedValueOnce(QUOTA);
    second.mockResolvedValue({ text: '{"answer":"ok"}' });
    await ask();
    await ask();
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(2);
  });
});

describe("key health", () => {
  it("waits as long as the provider asks after a limit", () => {
    expect(retryAfterMs("Please try again in 4m55.92s. Need more tokens?")).toBe(295_920);
    expect(retryAfterMs("try again in 2s")).toBe(10_000);
    expect(retryAfterMs("429 quota")).toBeNull();
    const keys = [{ name: "a" }];
    noteFailure("a", "429 Rate limit reached. Please try again in 3m0s.", true, 0);
    expect(usable(keys, true, 179_000)).toEqual([]);
    expect(usable(keys, true, 180_000)).toEqual(keys);
  });

  it("reads the kind of failure from the error", () => {
    expect(failureOf("429 RESOURCE_EXHAUSTED")).toBe("quota");
    expect(failureOf("API key not valid. Please pass a valid API key.")).toBe("bad-key");
    expect(failureOf("Timed out after 8000 ms")).toBe("busy");
  });

  it("keeps plain calls on a key that only ran out of search", () => {
    const keys = [{ name: "a" }, { name: "b" }];
    noteFailure("a", "429 quota", true, 0);
    expect(usable(keys, true, 1).map((k) => k.name)).toEqual(["b"]);
    expect(usable(keys, false, 1).map((k) => k.name)).toEqual(["a", "b"]);
    expect(inOrder(keys, true, 1).map((k) => k.name)).toEqual(["b", "a"]);
    expect(usable(keys, true, 61 * 60_000).map((k) => k.name)).toEqual(["a", "b"]);
  });
});
