import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { formatDate, formatRange, formatWhen, fromLocalInput, timeAgo, toLocalInput } from "@/lib/datetime";
import { CATEGORY_LABEL, MODE_LABEL, netTone, netWords, plural } from "@/lib/labels";
import { HERO_PHOTO, MODE_PHOTO, placePhoto } from "@/lib/imagery";
import { expensesCsv, isUpiId, settlementText, upiLink } from "@/lib/share";
import { runInBackground } from "@/lib/async";
import { PlainTextStream, toPlainText } from "@/lib/ai/plainText";
import { useNow } from "@/lib/useNow";
import { seedDemo } from "@/lib/data/demoSeed";
import type { TripBundle } from "@/lib/domain/types";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const demo = (): TripBundle => {
  let n = 0;
  return seedDemo({
    now: Date.parse("2026-12-08T12:00:00Z"),
    ownerUid: "aman",
    newId: () => `id${++n}`,
    joinCode: "ABCDEF",
  });
};

describe("datetime", () => {
  it("round-trips datetime-local values", () => {
    const ms = new Date(2026, 11, 8, 21, 5).getTime();
    expect(toLocalInput(ms)).toBe("2026-12-08T21:05");
    expect(fromLocalInput("2026-12-08T21:05")).toBe(ms);
    expect(fromLocalInput("")).toBeNull();
    expect(fromLocalInput("nonsense")).toBeNull();
  });

  it("formats dates, ranges and relative times in plain words", () => {
    const ms = Date.parse("2026-12-08T15:30:00Z");
    expect(formatWhen(ms, "Asia/Kolkata")).toMatch(/Tue.*8 Dec.*9:00\s?pm/i);
    expect(formatDate(ms, "Asia/Kolkata")).toBe("8 Dec");
    expect(formatRange("2026-12-08", "2026-12-08")).toBe("8 Dec");
    expect(formatRange("2026-12-08", "2026-12-13")).toBe("8 Dec – 13 Dec");
    const now = ms;
    expect(timeAgo(now - 10_000, now)).toBe("just now");
    expect(timeAgo(now - 5 * 60_000, now)).toBe("5 min ago");
    expect(timeAgo(now - 3 * 3600_000, now)).toBe("3 h ago");
    expect(timeAgo(now - 3 * 86_400_000, now)).toMatch(/Dec/);
  });
});

describe("labels", () => {
  it("never relies on colour alone: words and signs for balances", () => {
    expect(netTone(5)).toBe("text-good");
    expect(netTone(-5)).toBe("text-bad");
    expect(netTone(0)).toBe("text-ink");
    expect(netWords(5)).toBe("is owed by the group");
    expect(netWords(-5)).toBe("owes the group");
    expect(netWords(0)).toBe("is all square");
    expect(plural(1, "expense")).toBe("1 expense");
    expect(plural(3, "expense")).toBe("3 expenses");
    expect(plural(2, "person", "people")).toBe("2 people");
    expect(CATEGORY_LABEL.stay).toBe("Stay");
    expect(MODE_LABEL.bike).toBe("Bike / two-wheeler");
  });
});

describe("imagery", () => {
  it("gives every photo alt text and a small variant", () => {
    for (const p of Object.values(MODE_PHOTO)) {
      expect(p.alt.length).toBeGreaterThan(10);
      expect(p.small).toMatch(/-640\.webp$/);
    }
    expect(HERO_PHOTO.height).toBe(1536);
    expect(placePhoto("Jaipur, Rajasthan")?.src).toBe("/img/places/jaipur.webp");
    expect(placePhoto("Udaipur (City of Lakes)")).not.toBeNull();
    expect(placePhoto("Atlantis")).toBeNull();
  });
});

describe("share", () => {
  it("writes a WhatsApp-ready settlement", () => {
    const b = demo();
    const text = settlementText(b, [{ from: "guest_riya", to: "aman", amount: 150_000 }], 1_260_000);
    expect(text).toContain("Riya pays Aman ₹1,500");
    expect(text).toContain("Total spent: ₹12,600");
    expect(settlementText(b, [], 0)).toContain("Everyone is square.");
    expect(settlementText(b, [{ from: "x", to: "y", amount: 1 }], 1)).toContain("Someone pays Someone");
  });

  it("builds a UPI link the person still confirms in their app", () => {
    const link = upiLink("riya@oksbi", "Riya", 150_050, "x".repeat(80));
    const q = new URLSearchParams(link.split("?")[1]);
    expect(link.startsWith("upi://pay?")).toBe(true);
    expect(q.get("am")).toBe("1500.50");
    expect(q.get("cu")).toBe("INR");
    expect(q.get("tn")).toHaveLength(50);
    expect(isUpiId("riya@oksbi")).toBe(true);
    expect(isUpiId("not an id")).toBe(false);
  });

  it("exports a spreadsheet-safe CSV, oldest first", () => {
    const b = demo();
    b.expenses[0] = { ...b.expenses[0]!, title: 'Hotel "Pink", Jaipur' };
    const csv = expensesCsv(b).split("\n");
    expect(csv[0]).toBe(
      "Date,Title,Category,Amount,Currency,Amount (INR),Paid by,Split between,Split type,Fixed cost",
    );
    expect(csv).toHaveLength(b.expenses.length + 1);
    expect(csv.join("\n")).toContain('"Hotel ""Pink"", Jaipur"');
    const dates = csv.slice(1).map((r) => r.slice(0, 24));
    expect([...dates].sort()).toEqual(dates);
  });
});

describe("runInBackground", () => {
  it("swallows failures instead of leaving unhandled rejections", async () => {
    const task = Promise.reject(new Error("boom"));
    runInBackground(task);
    await expect(task).rejects.toThrow("boom");
    runInBackground(Promise.resolve(1));
  });
});

describe("toPlainText", () => {
  it("removes markdown people should never see", () => {
    const md =
      "# Plan\n**Day 1**: see *Amer Fort*\n- item\n> quote\n`code` and [link](https://x.y)\n~~old~~\n---\n\n\n\nend __bold__ _it_";
    const out = toPlainText(md);
    expect(out).toBe(
      "Plan\nDay 1: see Amer Fort\n• item\nquote\ncode and link\nold\n\n\nend bold it".replace(
        "\n\n\n",
        "\n\n",
      ),
    );
    expect(toPlainText("```js\nlet a\n```")).toBe("let a\n");
    expect(toPlainText("# not a heading", { atLineStart: false })).toBe("# not a heading");
  });

  it("streams words as they come without ever showing a stray marker", () => {
    const s = new PlainTextStream();
    let out = "";
    for (const chunk of [
      "Here is **the",
      " plan** for",
      " your trip to Jaipur ",
      "today.\n- Day",
      " one\nDone",
    ]) {
      out += s.push(chunk);
      expect(out).not.toContain("*");
    }
    out += s.flush();
    expect(out).toBe("Here is the plan for your trip to Jaipur today.\n• Day one\nDone");
  });

  it("holds a line start back while it may still become a bullet", () => {
    const s = new PlainTextStream();
    expect(s.push("- ")).toBe("");
    expect(s.push("a long enough first bullet line ")).not.toContain("-");
    expect(s.flush()).not.toContain("-");
  });
});

describe("useNow", () => {
  it("ticks once a minute while something listens", () => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse("2026-12-08T10:00:10Z"));
    const { result, unmount } = renderHook(() => useNow());
    act(() => void vi.advanceTimersByTime(5_000));
    expect(result.current).toBe(Date.parse("2026-12-08T10:00:00Z"));
    act(() => void vi.advanceTimersByTime(20_000));
    expect(result.current).toBe(Date.parse("2026-12-08T10:00:00Z"));
    act(() => void vi.advanceTimersByTime(40_000));
    expect(result.current).toBe(Date.parse("2026-12-08T10:01:00Z"));
    unmount();
  });
});
