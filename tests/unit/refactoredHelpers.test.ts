import { describe, expect, it } from "vitest";
import { draftOf, stayLabel, stopProblem } from "@/components/route/StopForm";
import { bySource, estimateGuesses, legDeals, siteNamesFor } from "@/components/route/tracker/legDeals";
import { upiFor } from "@/components/settle/TransferRow";
import { sourcesFor } from "@/lib/booking";
import { member, NOW, scenario } from "../fixtures";

const HOUR = 3_600_000;

describe("stop form helpers", () => {
  it("starts empty by car, or copies only the editable fields of a stop", () => {
    expect(draftOf()).toEqual({
      name: "",
      lat: null,
      lon: null,
      modeIn: "car",
      arriveAt: null,
      departAt: null,
      notes: "",
    });
    const stop = scenario().stops[1]!;
    const d = draftOf(stop);
    expect(d).toEqual({
      name: stop.name,
      lat: stop.lat,
      lon: stop.lon,
      modeIn: stop.modeIn,
      arriveAt: stop.arriveAt,
      departAt: stop.departAt,
      notes: stop.notes,
    });
    expect(d).not.toHaveProperty("id");
  });

  it.each([
    [{ name: "  ", arriveAt: null, departAt: null }, "Give the stop a name."],
    [{ name: "Jaipur", arriveAt: 2 * HOUR, departAt: HOUR }, "Departure must be after arrival."],
    [{ name: "Jaipur", arriveAt: HOUR, departAt: 2 * HOUR }, null],
    [{ name: "Jaipur", arriveAt: null, departAt: HOUR }, null],
  ])("explains what blocks saving %o", (d, problem) => {
    expect(stopProblem(d)).toBe(problem);
  });

  it.each([
    [null, HOUR, null],
    [HOUR, HOUR, null],
    [0, 5.5 * HOUR, null],
    [HOUR, 6.5 * HOUR, "5.5 hours"],
    [HOUR, HOUR + 48 * HOUR, "2 days"],
    [HOUR, HOUR + 36 * HOUR, "1.5 days"],
  ])("labels a stay from %s to %s as %s", (arrive, depart, label) => {
    expect(stayLabel(arrive, depart)).toBe(label);
  });
});

describe("price tracker helpers", () => {
  const trainSites = sourcesFor("train", "Delhi", "Jaipur", "2026-12-10");

  it("offers cab apps for road legs and booking sites (never map links) otherwise", () => {
    expect(siteNamesFor("car", trainSites)).toEqual(["Uber", "Ola", "Rapido", "Other"]);
    expect(siteNamesFor("bike", trainSites)).toEqual(["Uber", "Ola", "Rapido", "Other"]);
    const train = siteNamesFor("train", trainSites);
    expect(train.at(-1)).toBe("Other");
    expect(train.some((l) => /maps/i.test(l))).toBe(false);
    expect(train.length).toBeGreaterThan(1);
  });

  it("shows our estimated range per site only until a real fare arrives", () => {
    const none = legDeals([], [], "a|b", 50_000, NOW);
    expect(none.band).not.toBeNull();
    const guesses = estimateGuesses(none, trainSites, 50_000);
    expect(guesses.length).toBeGreaterThan(0);
    for (const g of guesses) {
      expect(g).toMatchObject({ mid: 50_000, low: none.band?.low, high: none.band?.high });
      expect(g.low).toBeLessThan(g.high);
      expect(/maps/i.test(g.source)).toBe(false);
    }
    expect(estimateGuesses(none, trainSites, null)).toEqual([]);
  });

  it("finds a site by name regardless of case, and nothing for no name", () => {
    const list = [{ source: "IRCTC" }, { source: "ixigo" }];
    expect(bySource(list, "irctc")).toBe(list[0]);
    expect(bySource(list, "IXIGO")).toBe(list[1]);
    expect(bySource(list, "Uber")).toBeUndefined();
    expect(bySource(list, null)).toBeUndefined();
  });
});

describe("settle-up UPI link", () => {
  const riya = { ...member("riya"), name: "Riya", upi: "riya@upi" };

  it("builds a upi://pay link only for rupee trips where the payee has a UPI id", () => {
    expect(upiFor(riya, "INR", 30_000, "Trip settle-up")).toMatch(/^upi:\/\/pay\?/);
    expect(upiFor(riya, "USD", 30_000, "Trip settle-up")).toBeNull();
    expect(upiFor({ ...riya, upi: "" }, "INR", 30_000, "Trip settle-up")).toBeNull();
    expect(upiFor(undefined, "INR", 30_000, "Trip settle-up")).toBeNull();
  });
});
