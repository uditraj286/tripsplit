import { describe, expect, it } from "vitest";
import {
  describeNow,
  familyFingerprint,
  familyNow,
  familyViewOf,
  newFamilyToken,
  stopStatuses,
  type FamilyView,
} from "@/lib/engine/family";
import { seedDemo } from "@/lib/data/demoSeed";

const IST = "Asia/Kolkata";
const at = (iso: string) => Date.parse(`${iso}+05:30`);
const fmt = (ms: number) => new Date(ms).toISOString().slice(11, 16);

const view = (over: Partial<FamilyView> = {}): FamilyView => ({
  tripId: "t1",
  name: "Rajasthan Trip",
  origin: "Delhi",
  destination: "Udaipur",
  startDate: "2026-12-10",
  endDate: "2026-12-12",
  timeZone: IST,
  stops: [
    { name: "Delhi", modeIn: "car", arriveAt: null, departAt: at("2026-12-10T07:00:00") },
    {
      name: "Jaipur",
      modeIn: "train",
      arriveAt: at("2026-12-10T12:00:00"),
      departAt: at("2026-12-11T09:00:00"),
    },
    { name: "Udaipur", modeIn: "bus", arriveAt: at("2026-12-11T18:00:00"), departAt: null },
  ],
  travellers: ["Aman", "Riya"],
  updatedAt: 1,
  ...over,
});

describe("family page: where the group is now", () => {
  it("counts down before the trip starts", () => {
    const v = view();
    const now = familyNow(v, at("2026-12-08T10:00:00"));
    expect(now).toEqual({ phase: "before", startsIn: 2 });
    expect(describeNow(v, now, fmt).title).toBe("Trip starts in 2 days");
    expect(describeNow(v, { phase: "before", startsIn: 1 }, fmt).title).toBe("Trip starts in 1 day");
    expect(describeNow(v, { phase: "before", startsIn: 0 }, fmt).title).toBe("Trip starts today");
    expect(stopStatuses(v, now)).toEqual(["later", "later", "later"]);
  });

  it("says the group is at a stop, then on the way, then arrived", () => {
    const v = view();
    const first = familyNow(v, at("2026-12-10T06:00:00"));
    expect(first).toEqual({ phase: "at", index: 0 });
    expect(describeNow(v, first, fmt).detail).toBe("Leaves 01:30 by train for Jaipur.");
    expect(stopStatuses(v, first)).toEqual(["here", "later", "later"]);

    const moving = familyNow(v, at("2026-12-10T08:00:00"));
    expect(moving).toEqual({ phase: "moving", from: 0, to: 1 });
    expect(describeNow(v, moving, fmt)).toEqual({
      title: "On the way to Jaipur",
      detail: "Left Delhi 01:30 by train, arriving about 06:30.",
    });
    expect(stopStatuses(v, moving)).toEqual(["done", "next", "later"]);

    const end = familyNow(v, at("2026-12-12T10:00:00"));
    expect(end).toEqual({ phase: "at", index: 2 });
    expect(describeNow(v, end, fmt)).toEqual({
      title: "Reached Udaipur",
      detail: "The last stop of the trip.",
    });
    expect(stopStatuses(v, end)).toEqual(["done", "done", "here"]);
  });

  it("can start early when the first departure is before the start date", () => {
    const v = view({
      stops: [
        { name: "Delhi", modeIn: "car", arriveAt: null, departAt: at("2026-12-09T23:00:00") },
        view().stops[1]!,
      ],
    });
    expect(familyNow(v, at("2026-12-09T23:30:00"))).toEqual({ phase: "moving", from: 0, to: 1 });
  });

  it("uses only the dates when no stop has a time", () => {
    const v = view({ stops: view().stops.map((s) => ({ ...s, arriveAt: null, departAt: null })) });
    const during = familyNow(v, at("2026-12-11T10:00:00"));
    expect(during).toEqual({ phase: "during", day: 2, days: 3 });
    expect(describeNow(v, during, fmt).title).toBe("On the trip: day 2 of 3");
    expect(stopStatuses(v, during)).toEqual(["later", "later", "later"]);
    const after = familyNow(v, at("2026-12-13T10:00:00"));
    expect(after).toEqual({ phase: "after" });
    expect(describeNow(v, after, fmt).title).toBe("Trip finished");
    expect(stopStatuses(v, after)).toEqual(["done", "done", "done"]);
  });

  it("waits at the start when the trip has begun but no planned time has passed", () => {
    const v = view({
      stops: [
        { name: "Delhi", modeIn: "car", arriveAt: null, departAt: null },
        { name: "Jaipur", modeIn: "car", arriveAt: at("2026-12-10T20:00:00"), departAt: null },
      ],
    });
    const here = familyNow(v, at("2026-12-10T09:00:00"));
    expect(here).toEqual({ phase: "at", index: 0 });
    expect(describeNow(v, here, fmt).detail).toBe("Next by car for Jaipur.");
  });

  it("copes with missing stop details in the wording", () => {
    const v = view({ stops: [] });
    expect(describeNow(v, { phase: "moving", from: 0, to: 1 }, fmt)).toEqual({
      title: "On the way to Udaipur",
      detail: "Left  .",
    });
    expect(describeNow(v, { phase: "at", index: 0 }, fmt).title).toBe("Reached Udaipur");
    const noTimes = view({
      stops: [
        { name: "A", modeIn: "car", arriveAt: null, departAt: null },
        { name: "B", modeIn: "walk", arriveAt: null, departAt: null },
      ],
    });
    expect(describeNow(noTimes, { phase: "moving", from: 0, to: 1 }, fmt).detail).toBe("Left A on foot.");
    expect(
      familyNow(
        view({ stops: [{ name: "A", modeIn: "car", arriveAt: at("2026-12-11T10:00:00"), departAt: null }] }),
        at("2026-12-10T10:00:00"),
      ),
    ).toEqual({ phase: "at", index: 0 });
  });
});

describe("family page: what is shared", () => {
  it("shares the route and first names only, never money", () => {
    let n = 0;
    const b = seedDemo({
      now: Date.now(),
      ownerUid: "aman",
      ownerName: "Aman Gupta",
      newId: () => `i${++n}`,
      joinCode: "ABCDEF",
    });
    const v = familyViewOf(b);
    expect(v.travellers).toContain("Aman");
    expect(v.travellers).not.toContain("Aman Gupta");
    expect(JSON.stringify(v)).not.toMatch(/amount|expense|upi/i);
    expect(familyFingerprint(v)).toBe(familyFingerprint({ ...v, updatedAt: 99 }));
  });

  it("makes long, URL-safe, unguessable tokens", () => {
    const t = newFamilyToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(newFamilyToken()).not.toBe(t);
  });
});
