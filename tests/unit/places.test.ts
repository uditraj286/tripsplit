import { describe, expect, it } from "vitest";
import { estimateLeg, findPlace } from "@/lib/places";
import { legsOf } from "@/lib/engine/route";
import type { Stop } from "@/lib/domain/types";

describe("findPlace", () => {
  it("matches names case-insensitively, with a region suffix or an old name", () => {
    expect(findPlace("Jaipur")?.name).toBe("Jaipur");
    expect(findPlace("jaipur, Rajasthan")?.name).toBe("Jaipur");
    expect(findPlace("New Delhi")?.name).toBe("Delhi");
    expect(findPlace("Bangalore (KA)")?.name).toBe("Bengaluru");
  });
  it("returns null for places it does not know", () => {
    expect(findPlace("Atlantis")).toBeNull();
    expect(findPlace("")).toBeNull();
  });
});

describe("estimateLeg", () => {
  it("agrees with the route engine for the same two places and mode", () => {
    const stop = (id: string, name: string, lat: number, lon: number): Stop => ({
      id,
      name,
      lat,
      lon,
      orderKey: id,
      modeIn: "train",
      arriveAt: null,
      departAt: null,
      notes: "",
      rev: 0,
    });
    const [leg] = legsOf([stop("a", "Delhi", 28.6139, 77.209), stop("b", "Jaipur", 26.9124, 75.7873)]);
    expect(estimateLeg("Delhi", "Jaipur", "train")).toEqual({ km: leg?.km, minutes: leg?.minutes });
  });
  it("is null when either end is unknown", () => {
    expect(estimateLeg("Delhi", "Nowhere", "car")).toBeNull();
  });
});
