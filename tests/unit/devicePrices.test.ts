import { beforeEach, describe, expect, it } from "vitest";
import {
  devicePricesView,
  isPermissionError,
  readDevicePrices,
  saveDevicePrice,
  saveDeviceTarget,
} from "@/lib/data/devicePrices";

const fare = (id: string, at: number, perPerson = 900) => ({
  id,
  legKey: "jodhpur>pushkar",
  source: "MakeMyTrip",
  mode: "flight" as const,
  perPerson,
  at,
  by: "seen" as const,
});

beforeEach(() => localStorage.clear());

describe("prices kept on this device when the database refuses them", () => {
  it("saves fares newest first and replaces a fare with the same id", () => {
    saveDevicePrice("t1", fare("a", 1));
    saveDevicePrice("t1", fare("b", 2));
    saveDevicePrice("t1", fare("a", 3, 800));
    const view = devicePricesView("t1");
    expect(view.deviceOnly).toBe(true);
    expect(view.prices.map((p) => [p.id, p.perPerson])).toEqual([
      ["a", 800],
      ["b", 900],
    ]);
    expect(readDevicePrices("t2").prices).toEqual([]);
  });

  it("keeps one alert per leg", () => {
    const target = {
      id: "target_x",
      legKey: "jodhpur>pushkar",
      kind: "target" as const,
      perPerson: 700,
      at: 1,
    };
    saveDeviceTarget("t1", target);
    saveDeviceTarget("t1", { ...target, perPerson: 650, at: 2 });
    expect(readDevicePrices("t1").targets.map((t) => t.perPerson)).toEqual([650]);
  });

  it("rejects bad data and ignores a corrupted store", () => {
    expect(() => saveDevicePrice("t1", fare("a", 1, -5))).toThrow();
    localStorage.setItem("tripsplit.devicePrices.t1", "{not json");
    expect(readDevicePrices("t1")).toEqual({ prices: [], targets: [] });
    localStorage.setItem("tripsplit.devicePrices.t1", JSON.stringify({ prices: [{ id: 1 }] }));
    expect(readDevicePrices("t1")).toEqual({ prices: [], targets: [] });
  });

  it("recognises Firestore's permission error only", () => {
    expect(isPermissionError(new Error("Missing or insufficient permissions."))).toBe(true);
    expect(isPermissionError("PERMISSION_DENIED")).toBe(true);
    expect(isPermissionError(new Error("unavailable"))).toBe(false);
  });
});
