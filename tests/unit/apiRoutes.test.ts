// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as AskModule from "@/lib/ai/ask";

vi.mock("@/lib/ai/ask", async (orig) => ({
  ...(await orig<typeof AskModule>()),
  askJson: vi.fn(),
}));

vi.mock("@/lib/ai/tripChat", () => ({
  answerTripQuestion: vi.fn(async () => ({ text: "Riya owes A1 ₹500.", source: "rules" })),
}));

const { askJson } = await import("@/lib/ai/ask");
const { answerTripQuestion } = await import("@/lib/ai/tripChat");
const chat = await import("@/app/api/ai/chat/route");
const parse = await import("@/app/api/ai/parse/route");
const receipt = await import("@/app/api/ai/receipt/route");
const suggest = await import("@/app/api/ai/suggest/route");
const fx = await import("@/app/api/fx/route");
const geocode = await import("@/app/api/geocode/route");
const sights = await import("@/app/api/sights/route");

let ip = 0;
/** Each request comes from its own address, so rate limits only bite where a test means them to. */
const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://localhost${url}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      host: "localhost",
      "x-forwarded-for": `10.0.0.${++ip}`,
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const get = (url: string) =>
  new Request(`http://localhost${url}`, { headers: { "x-forwarded-for": `10.1.0.${++ip}` } });

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.mocked(askJson).mockReset();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const okJson = (data: unknown) => new Response(JSON.stringify(data), { status: 200 });
const members = [{ uid: "u1", name: "Aman" }];

describe("request guards (shared by every POST route)", () => {
  it("rejects cross-origin, wrong content type, oversized and malformed bodies", async () => {
    const cross = await parse.POST(post("/api/ai/parse", {}, { origin: "https://evil.example" }));
    expect(cross.status).toBe(403);

    const text = await parse.POST(post("/api/ai/parse", "{}", { "content-type": "text/plain" }));
    expect(text.status).toBe(415);

    const big = await parse.POST(post("/api/ai/parse", { text: "x".repeat(20_000) }));
    expect(big.status).toBe(413);

    const bad = await parse.POST(post("/api/ai/parse", "{not json"));
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: "Malformed JSON." });
    expect(bad.headers.get("cache-control")).toBe("no-store");
  });

  it("returns the first zod issue as a 400 without internals", async () => {
    const res = await parse.POST(post("/api/ai/parse", { text: "", meUid: "u1", members, stops: [] }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/^Invalid request: text /);
  });

  it("asks for a valid Firebase token when accounts are on", async () => {
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "demo-project");
    const none = await parse.POST(post("/api/ai/parse", { text: "x", meUid: "u1", members, stops: [] }));
    expect(none.status).toBe(401);
    const forged = await parse.POST(
      post(
        "/api/ai/parse",
        { text: "x", meUid: "u1", members, stops: [] },
        { authorization: "Bearer not.a.jwt" },
      ),
    );
    expect(forged.status).toBe(401);
  });

  it("rate-limits one client to 12 AI calls a minute", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 14; i++) {
      const res = await parse.POST(
        post(
          "/api/ai/parse",
          { text: "dinner 400", meUid: "u1", members, stops: [] },
          { "x-forwarded-for": "9.9.9.9" },
        ),
      );
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 12).every((s) => s === 200)).toBe(true);
    expect(statuses.slice(12)).toEqual([429, 429]);
  });
});

const ROUTES = [
  { name: "parse", handler: parse.POST, body: { text: "tea 40", meUid: "u1", members, stops: [] } },
  { name: "receipt", handler: receipt.POST, body: { image: "A".repeat(200), mimeType: "image/jpeg" } },
  { name: "suggest", handler: suggest.POST, body: { place: "Goa" } },
  { name: "chat", handler: chat.POST, body: { question: "who owes whom?", facts: "A1 paid 1000" } },
] as const;

describe.each(ROUTES)("POST /api/ai/$name guards", ({ name, handler, body }) => {
  it("needs JSON, a valid body and a signed-in caller", async () => {
    expect((await handler(post(`/api/ai/${name}`, "x", { "content-type": "text/plain" }))).status).toBe(415);
    expect((await handler(post(`/api/ai/${name}`, { nope: 1 }))).status).toBe(400);
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "demo-project");
    expect((await handler(post(`/api/ai/${name}`, body))).status).toBe(401);
  });

  it("shares the AI rate limit", async () => {
    let last = 0;
    for (let i = 0; i < 13; i++)
      last = (
        await handler(post(`/api/ai/${name}`, { nope: 1 }, { "x-forwarded-for": `8.8.8.${name.length}` }))
      ).status;
    expect(last).toBe(429);
  });
});

describe("POST /api/ai/chat", () => {
  it("answers from the facts the browser sent and never caches", async () => {
    const res = await chat.POST(post("/api/ai/chat", { question: "who owes whom?", facts: "A1 paid 1000" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ text: "Riya owes A1 ₹500.", source: "rules" });
    expect(answerTripQuestion).toHaveBeenCalledWith({
      question: "who owes whom?",
      facts: "A1 paid 1000",
      history: [],
    });
  });
});

describe("POST /api/ai/parse", () => {
  it("turns plain words into a draft expense on the server, with no AI call", async () => {
    const res = await parse.POST(
      post("/api/ai/parse", { text: "Dinner 2400 paid by Aman", meUid: "u1", members, stops: [] }),
    );
    const body = await res.json();
    expect(body.kind).toBe("expense");
    expect(body.draft.amount).toBe(240_000);
    expect(askJson).not.toHaveBeenCalled();
  });

  it("points questions to the trip chat", async () => {
    const res = await parse.POST(
      post("/api/ai/parse", { text: "who owes whom?", meUid: "u1", members, stops: [] }),
    );
    expect(await res.json()).toMatchObject({ kind: "answer" });
  });
});

describe("POST /api/ai/receipt", () => {
  const image = "A".repeat(200);

  it("reads the printed total with code, not the model", async () => {
    vi.mocked(askJson).mockResolvedValue({
      data: {
        title: null,
        totalText: "2,400.50",
        currency: "inr",
        date: "2026-12-02",
        category: "food",
        merchant: "Peacock Rooftop",
      },
      source: "groq",
    } as never);
    const res = await receipt.POST(post("/api/ai/receipt", { image, mimeType: "image/jpeg" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      title: "Peacock Rooftop",
      amount: 240_050,
      currency: "INR",
      category: "food",
      occurredAt: Date.parse("2026-12-02T12:00:00"),
    });
  });

  it("keeps unreadable fields empty", async () => {
    vi.mocked(askJson).mockResolvedValue({
      data: {
        title: "Taxi",
        totalText: null,
        currency: "XYZ",
        date: "02/12",
        category: null,
        merchant: null,
      },
      source: "groq",
    } as never);
    const res = await receipt.POST(post("/api/ai/receipt", { image, mimeType: "image/png" }));
    expect(await res.json()).toEqual({
      title: "Taxi",
      amount: null,
      currency: null,
      occurredAt: null,
      category: null,
    });
  });

  it("says so plainly when no model can read it", async () => {
    vi.mocked(askJson).mockResolvedValue(null);
    const res = await receipt.POST(post("/api/ai/receipt", { image, mimeType: "image/webp" }));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/enter the amount manually/);
  });

  it("rejects file types that are not photos", async () => {
    const res = await receipt.POST(post("/api/ai/receipt", { image, mimeType: "application/pdf" }));
    expect(res.status).toBe(400);
  });
});

describe("POST /api/ai/suggest", () => {
  it("falls back to curated notes for a place we don't know", async () => {
    const res = await suggest.POST(post("/api/ai/suggest", { place: "Zzyzx Springs" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ source: "curated" });
    expect(askJson).not.toHaveBeenCalled();
  });

  it("asks the model for a known place and caches privately", async () => {
    vi.mocked(askJson).mockResolvedValue(null);
    const res = await suggest.POST(post("/api/ai/suggest", { place: "Jaipur", days: 2 }));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, max-age=3600");
    expect((await res.json()).data).toBeTruthy();
  });

  it("validates the body", async () => {
    expect((await suggest.POST(post("/api/ai/suggest", { place: "Goa", days: 99 }))).status).toBe(400);
  });
});

describe("GET /api/fx", () => {
  it("returns 1 for the same currency without a network call", async () => {
    const res = await fx.GET(get("/api/fx?from=INR&to=INR"));
    expect(await res.json()).toEqual({ rate: 1, source: "same" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uses the backup host when the first fails, then serves from cache", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response("", { status: 500 }))
      .mockResolvedValueOnce(okJson({ rates: { INR: 84.2 } }));
    const first = await fx.GET(get("/api/fx?from=USD&to=INR"));
    expect(await first.json()).toEqual({ rate: 84.2, source: "ecb" });
    const second = await fx.GET(get("/api/fx?from=USD&to=INR"));
    expect(await second.json()).toEqual({ rate: 84.2, source: "cache" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("asks people to type the rate when no source has it", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(okJson({ rates: {} }));
    const res = await fx.GET(get("/api/fx?from=EUR&to=THB"));
    expect(res.status).toBe(503);
  });

  it("rejects unknown currencies", async () => {
    expect((await fx.GET(get("/api/fx?from=BTC&to=INR"))).status).toBe(400);
  });
});

describe("GET /api/geocode", () => {
  it("labels places and caches by query", async () => {
    fetchMock.mockResolvedValueOnce(
      okJson({
        results: [
          { name: "Pushkar", latitude: 26.49, longitude: 74.55, admin1: "Rajasthan", country: "India" },
        ],
      }),
    );
    const res = await geocode.GET(get("/api/geocode?q=Pushkar"));
    expect(await res.json()).toEqual({
      places: [{ name: "Pushkar", label: "Pushkar, Rajasthan, India", lat: 26.49, lon: 74.55 }],
    });
    await geocode.GET(get("/api/geocode?q=pushkar"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns no places when the provider fails, and validates the query", async () => {
    fetchMock.mockRejectedValueOnce(new Error("down"));
    expect(await (await geocode.GET(get("/api/geocode?q=Nowhere"))).json()).toEqual({ places: [] });
    fetchMock.mockResolvedValueOnce(okJson({}));
    expect(await (await geocode.GET(get("/api/geocode?q=Empty"))).json()).toEqual({ places: [] });
    expect((await geocode.GET(get("/api/geocode?q=x"))).status).toBe(400);
  });
});

describe("GET /api/sights", () => {
  it("rounds coordinates to about 1 km before they leave the server", async () => {
    fetchMock.mockResolvedValueOnce(okJson({ query: { pages: [] } }));
    const res = await sights.GET(get("/api/sights?lat=26.912345&lon=75.787654&name=Jaipur"));
    expect(await res.json()).toEqual({ sights: [] });
    const url = String(fetchMock.mock.calls[0]?.[0]);
    expect(url).toContain("ggscoord=26.91%7C75.79");
    await sights.GET(get("/api/sights?lat=26.91&lon=75.79&name=jaipur"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns no sights when Wikipedia fails, and validates the query", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 503 }));
    expect(await (await sights.GET(get("/api/sights?lat=10&lon=10&name=X"))).json()).toEqual({ sights: [] });
    expect((await sights.GET(get("/api/sights?lat=200&lon=10&name=X"))).status).toBe(400);
  });
});
