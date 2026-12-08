import { afterEach, describe, expect, it } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { needsWeb } from "@/lib/ai/tripChat";
import { openLeg, resetLegPanel, toggleLeg, useLegOpen } from "@/components/route/legPanel";

describe("questions about today get a 'can't check live sources' note", () => {
  it("spots weather, opening hours and events", () => {
    for (const q of [
      "Is it raining in Jaipur today?",
      "Is Amber Fort open on Monday?",
      "Any festival this week?",
    ]) {
      expect(needsWeb(q), q).toBe(true);
    }
  });
  it("leaves tips, packing and plans alone", () => {
    for (const q of [
      "What should we pack?",
      "Plan a relaxed day in Udaipur",
      "What food is Ajmer known for?",
    ]) {
      expect(needsWeb(q), q).toBe(false);
    }
  });
});

describe("a leg's compare panel", () => {
  afterEach(() => resetLegPanel());

  it("opens and closes through one shared store", () => {
    const { result } = renderHook(() => useLegOpen("a>b"));
    expect(result.current).toBe(false);
    act(() => openLeg("a>b"));
    expect(result.current).toBe(true);
    act(() => toggleLeg("a>b"));
    expect(result.current).toBe(false);
  });
});
