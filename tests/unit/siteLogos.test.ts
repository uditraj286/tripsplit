import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { siteLogo } from "@/lib/siteLogos";

describe("siteLogo", () => {
  it("finds each booking site's logo by the name we show", () => {
    expect(siteLogo("Google Maps")).toBe("/logos/google-maps.png");
    expect(siteLogo("Google Flights")).toBe("/logos/google.png");
    expect(siteLogo("Trains on Google")).toBe("/logos/google.png");
    expect(siteLogo("redBus")).toBe("/logos/redbus.png");
    expect(siteLogo("IRCTC")).toBe("/logos/irctc.png");
    expect(siteLogo("Ola")).toBe("/logos/ola.png");
    expect(siteLogo("MakeMyTrip")).toBe("/logos/makemytrip.png");
  });

  it("has no logo for unknown sites, and does not match 'ola' inside other words", () => {
    expect(siteLogo("Other")).toBeNull();
    expect(siteLogo("Kolar Travels")).toBeNull();
  });

  it("every logo it names exists in /public", () => {
    const names = [
      "Google Maps",
      "Google",
      "IRCTC",
      "redBus",
      "AbhiBus",
      "ConfirmTkt",
      "Skyscanner",
      "MakeMyTrip",
      "Goibibo",
      "ixigo",
      "Cleartrip",
      "Uber",
      "Ola",
      "Rapido",
    ];
    for (const n of names) {
      const path = siteLogo(n);
      expect(path, n).not.toBeNull();
      expect(existsSync(join(process.cwd(), "public", path ?? "")), n).toBe(true);
    }
  });
});
