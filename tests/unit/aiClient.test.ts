import { afterEach, describe, expect, it, vi } from "vitest";

const signIn = vi.fn();
const auth = { currentUser: null as null | { getIdToken: () => Promise<string> }, authStateReady: vi.fn() };
let configured = true;

vi.mock("firebase/auth", () => ({ signInAnonymously: (...a: unknown[]) => signIn(...a) }));
vi.mock("@/lib/firebase/client", () => ({ getFirebase: () => (configured ? { auth } : null) }));

const { postAi } = await import("@/lib/ai/client");
const { curatedFor } = await import("@/lib/ai/curated");

function mockFetch(status: number, body: unknown) {
  const f = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", f);
  return f;
}
const authHeader = (f: ReturnType<typeof vi.fn>) =>
  (f.mock.calls[0]?.[1] as { headers: Record<string, string> }).headers.Authorization;

afterEach(() => {
  vi.unstubAllGlobals();
  signIn.mockReset();
  auth.currentUser = null;
  configured = true;
});

describe("postAi", () => {
  it("signs in anonymously when nobody is signed in, so AI routes accept the call", async () => {
    signIn.mockResolvedValue({ user: { getIdToken: async () => "anon-token" } });
    const f = mockFetch(200, { ok: 1 });
    await expect(postAi("/api/ai/suggest", { place: "Agra" })).resolves.toEqual({ ok: 1 });
    expect(signIn).toHaveBeenCalledOnce();
    expect(authHeader(f)).toBe("Bearer anon-token");
  });

  it("reuses the signed-in user", async () => {
    auth.currentUser = { getIdToken: async () => "user-token" };
    const f = mockFetch(200, {});
    await postAi("/api/x", {});
    expect(signIn).not.toHaveBeenCalled();
    expect(authHeader(f)).toBe("Bearer user-token");
  });

  it("sends no token without Firebase and surfaces the server's error", async () => {
    configured = false;
    const f = mockFetch(429, { error: "Too many requests" });
    await expect(postAi("/api/x", {})).rejects.toThrow("Too many requests");
    expect(authHeader(f)).toBeUndefined();
  });

  it("still calls the route when anonymous sign-in fails", async () => {
    signIn.mockRejectedValue(new Error("offline"));
    const f = mockFetch(200, {});
    await postAi("/api/x", {});
    expect(authHeader(f)).toBeUndefined();
  });
});

describe("curatedFor", () => {
  it("knows common stops and falls back to generic notes", () => {
    expect(curatedFor("  Agra ").see[0]?.name).toBe("Taj Mahal");
    expect(curatedFor("Atlantis").see.length).toBeGreaterThan(1);
  });
});
