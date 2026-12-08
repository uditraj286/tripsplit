import { describe, expect, it } from "vitest";
import {
  availableLooks,
  formatKm,
  isTravelled,
  kmLeft,
  routeFeatures,
  screenHeading,
  spendByStop,
  stopStatuses,
} from "@/lib/map3d";

const NOW = 1_000_000;
const stop = (arriveAt: number | null, departAt: number | null) => ({ arriveAt, departAt });
const leg = (arriveAt: number | null, km: number | null) => ({ to: { arriveAt }, km });

describe("3D route map helpers", () => {
  it("offers the photoreal look only with a Google key", () => {
    expect(availableLooks(false)).toEqual(["satellite", "map"]);
    expect(availableLooks(true)[0]).toBe("photoreal");
  });

  it("knows where the group is on the route", () => {
    const s = [stop(10, 20), stop(NOW - 5, NOW + 5), stop(NOW + 10, null), stop(null, null)];
    expect(stopStatuses(s, NOW)).toEqual(["visited", "here", "next", "later"]);
    expect(stopStatuses([stop(null, null), stop(null, null)], NOW)).toEqual(["next", "later"]);
    expect(stopStatuses([stop(null, 10), stop(NOW - 5, null)], NOW)).toEqual(["visited", "here"]);
  });

  it("counts only legs not yet arrived as left to travel", () => {
    expect(isTravelled({ to: { arriveAt: NOW } }, NOW)).toBe(true);
    expect(isTravelled({ to: { arriveAt: null } }, NOW)).toBe(false);
    expect(kmLeft([leg(NOW - 1, 300), leg(NOW + 1, 120.4), leg(null, null), leg(null, 14)], NOW)).toBe(134);
  });

  it("marks travelled legs in the route features", () => {
    const fc = routeFeatures([{ from: [26.9, 75.8], to: [24.6, 73.7], mode: "car", travelled: true }]);
    expect(fc.features[0]?.properties).toEqual({ mode: "car", travelled: true });
    expect(fc.features[0]?.geometry.coordinates[0]).toEqual([75.8, 26.9]);
  });

  it("adds up spend per stop and skips expenses without a stop", () => {
    const m = spendByStop([
      { stopId: "a", baseAmount: 500 },
      { stopId: "a", baseAmount: 250 },
      { stopId: null, baseAmount: 999 },
    ]);
    expect(m.get("a")).toEqual({ count: 2, minor: 750 });
    expect(m.size).toBe(1);
  });

  it("formats distances and screen headings", () => {
    expect(formatKm(0.55)).toBe("550 m");
    expect(formatKm(12.4)).toBe("12 km");
    expect(screenHeading(10, 30)).toBe(340);
  });
});
