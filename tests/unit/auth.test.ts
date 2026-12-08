import { describe, expect, it } from "vitest";
import { authMessage } from "@/lib/firebase/auth";
import { safeNext } from "@/lib/safeNext";

describe("safeNext", () => {
  it("keeps same-site paths", () => {
    expect(safeNext("/t/abc")).toBe("/t/abc");
    expect(safeNext("/t/abc/route?x=1")).toBe("/t/abc/route?x=1");
  });
  it("sends anything else home", () => {
    for (const bad of [
      undefined,
      null,
      "",
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "t/abc",
    ]) {
      expect(safeNext(bad)).toBe("/");
    }
  });
});

describe("authMessage", () => {
  const err = (code: string) => Object.assign(new Error(code), { code });
  it("puts Firebase errors in plain words", () => {
    expect(authMessage(err("auth/invalid-credential"))).toMatch(/don’t match/);
    expect(authMessage(err("auth/email-already-in-use"))).toMatch(/Sign in instead/);
    expect(authMessage(err("auth/weak-password"))).toMatch(/6 characters/);
    expect(authMessage(err("auth/popup-closed-by-user"))).toMatch(/Google window was closed/);
  });
  it("shows our own messages and hides unknown Firebase codes", () => {
    expect(authMessage(new Error("Type your email first."))).toBe("Type your email first.");
    expect(authMessage(err("auth/internal-error"))).toBe("Couldn’t sign in. Try again.");
    expect(authMessage("weird")).toBe("Couldn’t sign in. Try again.");
  });
});
