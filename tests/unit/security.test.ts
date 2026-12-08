// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { API_CSP, buildCsp, makeNonce } from "@/lib/security/csp";
import { RateLimiter, clientKey } from "@/lib/security/rateLimit";
import { enforceRateLimit, jsonError, readJson, RECEIPT_BODY_BYTES } from "@/lib/security/http";
import { verifyCaller } from "@/lib/security/idToken";
import { errorMessage, logError, logWarn } from "@/lib/log";
import { proxy, config } from "@/proxy";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Content-Security-Policy", () => {
  it("allows scripts only with the nonce: no unsafe-inline, no eval in production", () => {
    const csp = buildCsp("abc123");
    const script = csp.split("; ").find((d) => d.startsWith("script-src"))!;
    expect(script).toContain("'nonce-abc123'");
    expect(script).toContain("'strict-dynamic'");
    expect(script).not.toContain("unsafe-inline");
    expect(script).not.toContain("unsafe-eval");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
  });

  it("adds eval only in development and wasm only for the photoreal map", () => {
    const dev = buildCsp("n", true);
    expect(dev).toContain("'unsafe-eval'");
    expect(dev).not.toContain("upgrade-insecure-requests");
    const photo = buildCsp("n", false, true);
    expect(photo).toContain("'wasm-unsafe-eval'");
    expect(photo).toContain("https://tile.googleapis.com");
    expect(buildCsp("n")).not.toContain("tile.googleapis.com");
  });

  it("makes a fresh nonce each time and denies everything on API responses", () => {
    expect(makeNonce()).not.toBe(makeNonce());
    expect(API_CSP).toBe("default-src 'none'; frame-ancestors 'none'");
  });

  it("the proxy sets the same nonce on the request and the policy on the response", () => {
    const res = proxy(new NextRequest("http://localhost/"));
    const csp = res.headers.get("content-security-policy")!;
    expect(csp).toMatch(/'nonce-[A-Za-z0-9+/=]+'/);
    expect(res.headers.get("x-middleware-request-x-nonce")).toBe(csp.match(/'nonce-([^']+)'/)?.[1]);
    expect(config.matcher[0]?.source).toContain("api");
  });
});

describe("RateLimiter", () => {
  it("counts per key in a fixed window and resets after it", () => {
    let t = 0;
    const rl = new RateLimiter(2, 10_000, () => t);
    expect(rl.check("a")).toEqual({ ok: true, retryAfterSec: 0, remaining: 1 });
    expect(rl.check("a").ok).toBe(true);
    expect(rl.check("a")).toEqual({ ok: false, retryAfterSec: 10, remaining: 0 });
    expect(rl.check("b").ok).toBe(true);
    t = 10_000;
    expect(rl.check("a").ok).toBe(true);
  });

  it("blocks everything when the limit is zero", () => {
    expect(new RateLimiter(0, 60_000).check("a")).toEqual({ ok: false, retryAfterSec: 60, remaining: 0 });
  });

  it("stays bounded: expired keys are pruned, and a flood clears the table", () => {
    let t = 0;
    const rl = new RateLimiter(1, 1000, () => t, 2);
    rl.check("a");
    rl.check("b");
    t = 2000;
    rl.check("c"); // a and b expired: pruned
    rl.check("d");
    rl.check("e"); // full of live keys: cleared
    expect(rl.check("c").ok).toBe(true);
  });

  it("identifies the client from proxy headers", () => {
    expect(clientKey(new Headers({ "x-forwarded-for": " 1.2.3.4 , 5.6.7.8" }))).toBe("1.2.3.4");
    expect(clientKey(new Headers({ "x-real-ip": "9.9.9.9" }))).toBe("9.9.9.9");
    expect(clientKey(new Headers())).toBe("anonymous");
  });

  it("answers 429 with Retry-After", async () => {
    const rl = new RateLimiter(0, 30_000);
    const res = enforceRateLimit(rl, new Request("http://x/"))!;
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("30");
  });
});

describe("readJson", () => {
  const req = (body: string, headers: Record<string, string> = {}) =>
    new Request("http://localhost/api", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body,
    });

  it("accepts same-origin JSON and a larger cap when asked", async () => {
    const ok = await readJson(req('{"a":1}', { origin: "http://localhost", host: "localhost" }));
    expect(ok).toEqual({ ok: true, data: { a: 1 } });
    const photo = await readJson(req(JSON.stringify({ i: "x".repeat(100_000) })), RECEIPT_BODY_BYTES);
    expect(photo.ok).toBe(true);
  });

  it("counts bytes, not characters", async () => {
    const res = await readJson(req(JSON.stringify("₹".repeat(6000))));
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.res.status).toBe(413);
  });

  it("shapes errors the same way everywhere", async () => {
    const res = jsonError(418, "No.", { "X-Test": "1" });
    expect(await res.json()).toEqual({ error: "No." });
    expect(res.headers.get("x-test")).toBe("1");
  });
});

describe("verifyCaller", () => {
  it("lets callers through in local mode, where there are no accounts", async () => {
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "");
    expect(await verifyCaller(new Request("http://x/"))).toBe("local");
  });

  it("rejects a missing or forged token", async () => {
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "demo");
    expect(await verifyCaller(new Request("http://x/"))).toBeNull();
    const forged = new Request("http://x/", {
      headers: { authorization: "Bearer eyJhbGciOiJub25lIn0.e30." },
    });
    expect(await verifyCaller(forged)).toBeNull();
  });
});

describe("log", () => {
  it("is silent in tests and trims long messages elsewhere", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    logWarn("t", "quiet");
    expect(warn).not.toHaveBeenCalled();
    vi.stubEnv("NODE_ENV", "production");
    logWarn("t", "x".repeat(500));
    logError("t", "boom");
    expect(warn.mock.calls[0]?.[0]).toHaveLength("[tripsplit:t] ".length + 160);
    expect(error).toHaveBeenCalledWith("[tripsplit:t] boom");
    expect(errorMessage(new Error("e"))).toBe("e");
    expect(errorMessage(42)).toBe("42");
  });
});
