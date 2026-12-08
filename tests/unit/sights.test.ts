import { describe, expect, it } from "vitest";
import { kindOf, parseSights, walkMinutes } from "@/lib/places/sights";

const page = (pageid: number, title: string, description: string, lat: number | null = 26.92) => ({
  pageid,
  title,
  description,
  ...(lat === null ? {} : { coordinates: [{ lat, lon: 75.82 }] }),
});

describe("sights from Wikipedia", () => {
  it("knows a sight from a school or a constituency", () => {
    expect(kindOf("Building in Rajasthan, India City Palace, Jaipur")).toBe("fort");
    expect(kindOf("Hindu temple in Jaipur Moti Dungri")).toBe("temple");
    expect(kindOf("Lok Sabha Constituency in Rajasthan")).toBeNull();
    expect(kindOf("Palace Hotel in Jaipur")).toBeNull();
    expect(kindOf("Main residence")).toBeNull();
  });

  it("keeps sights with coordinates, nearest first", () => {
    const raw = {
      query: {
        pages: [
          page(1, "Albert Hall Museum", "Museum in Jaipur", 26.95),
          page(2, "City Palace, Jaipur", "Building in Rajasthan", 26.926),
          page(3, "St Xavier's School, Jaipur", "Private school"),
          page(4, "Ram Niwas Garden", "Garden in Jaipur", null),
        ],
      },
    };
    const out = parseSights(raw, { lat: 26.92, lon: 75.82 });
    expect(out.map((s) => s.name)).toEqual(["City Palace", "Albert Hall Museum"]);
    expect(out[0]).toMatchObject({ kind: "fort", url: "https://en.wikipedia.org/?curid=2" });
    expect(out[0]?.km).toBeLessThan(1);
  });

  it("handles empty and missing answers", () => {
    expect(parseSights({}, { lat: 0, lon: 0 })).toEqual([]);
    expect(parseSights({ query: {} }, { lat: 0, lon: 0 })).toEqual([]);
  });

  it("turns distance into a walk", () => {
    expect(walkMinutes(0.55)).toBe(7);
    expect(walkMinutes(0)).toBe(1);
  });
});
