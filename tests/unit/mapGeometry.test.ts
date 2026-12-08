import { describe, expect, it } from "vitest";
import { legPath, pointAlong, type LatLon } from "@/lib/mapGeometry";

const delhi: LatLon = [28.6139, 77.209];
const udaipur: LatLon = [24.5854, 73.7125];

describe("legPath", () => {
  it("draws ground legs as a straight line", () => {
    expect(legPath(delhi, udaipur, "train")).toEqual([delhi, udaipur]);
  });
  it("bows flights into an arc that starts and ends at the stops", () => {
    const arc = legPath(delhi, udaipur, "flight", 10);
    expect(arc).toHaveLength(11);
    expect(arc[0]).toEqual(delhi);
    expect(arc[10]?.[0]).toBeCloseTo(udaipur[0]);
    expect(arc[10]?.[1]).toBeCloseTo(udaipur[1]);
    const mid = arc[5] as LatLon;
    const straightMid: LatLon = [(delhi[0] + udaipur[0]) / 2, (delhi[1] + udaipur[1]) / 2];
    expect(Math.hypot(mid[0] - straightMid[0], mid[1] - straightMid[1])).toBeGreaterThan(0.3);
  });
});

describe("pointAlong", () => {
  it("finds the middle of a straight line and clamps the ends", () => {
    expect(
      pointAlong(
        [
          [0, 0],
          [10, 0],
        ],
        0.5,
      ),
    ).toEqual([5, 0]);
    expect(
      pointAlong(
        [
          [0, 0],
          [10, 0],
        ],
        -1,
      ),
    ).toEqual([0, 0]);
    expect(
      pointAlong(
        [
          [0, 0],
          [10, 0],
        ],
        2,
      ),
    ).toEqual([10, 0]);
  });
  it("walks by length across segments", () => {
    expect(
      pointAlong(
        [
          [0, 0],
          [0, 2],
          [2, 2],
        ],
        0.75,
      ),
    ).toEqual([1, 2]);
  });
  it("copes with empty and single-point paths", () => {
    expect(pointAlong([], 0.5)).toEqual([0, 0]);
    expect(pointAlong([[3, 4]], 0.5)).toEqual([3, 4]);
  });
});

describe("bearing, headingAt and travelMs", () => {
  it("points north, east, south and west", async () => {
    const { bearing } = await import("@/lib/mapGeometry");
    expect(bearing([10, 70], [11, 70])).toBeCloseTo(0);
    expect(bearing([10, 70], [10, 71])).toBeCloseTo(90);
    expect(bearing([11, 70], [10, 70])).toBeCloseTo(180);
    expect(bearing([10, 71], [10, 70])).toBeCloseTo(270);
  });
  it("follows a flight's arc: the heading changes along the curve", async () => {
    const { headingAt, legPath } = await import("@/lib/mapGeometry");
    const path = legPath([28.6, 77.2], [27.2, 78.0], "flight");
    expect(Math.abs(headingAt(path, 0.05) - headingAt(path, 0.95))).toBeGreaterThan(5);
  });
  it("keeps the tour pace between limits", async () => {
    const { travelMs } = await import("@/lib/mapGeometry");
    expect(travelMs(null)).toBe(1600);
    expect(travelMs(200)).toBe(1940);
    expect(travelMs(5000)).toBe(4200);
  });
});
