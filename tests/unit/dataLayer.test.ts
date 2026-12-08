import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LocalRepo } from "@/lib/data/localRepo";
import { ConflictError, NotAllowedError, type Me, type TripPrices } from "@/lib/data/repo";
import { getRepo, setRepo, storageMode } from "@/lib/data";
import * as A from "@/lib/data/actions";
import { newId, newJoinCode } from "@/lib/ids";
import type { Expense, TripBundle } from "@/lib/domain/types";

const flush = () => new Promise((r) => setTimeout(r, 0));

let repo: LocalRepo;
const admin: Me = { uid: "u_admin", name: "Aman" };
const friend: Me = { uid: "u_friend", name: "Riya" };

async function bundle(id: string): Promise<TripBundle> {
  let got: TripBundle | null = null;
  const off = repo.subscribeTrip(id, (b) => (got = b));
  await flush();
  off();
  if (!got) throw new Error("trip missing");
  return got;
}

async function newTrip(): Promise<string> {
  return A.createTrip(
    {
      name: "Goa",
      origin: "Delhi",
      destination: "Goa",
      startDate: "2026-12-01",
      endDate: "2026-12-05",
      currency: "INR",
      mode: "flight",
    },
    admin,
  );
}

const draft = (b: TripBundle, over: Partial<A.ExpenseDraft> = {}): A.ExpenseDraft => ({
  title: " Dinner ",
  amount: 120_000,
  currency: "INR",
  fxRate: 1,
  category: "food",
  occurredAt: Date.parse("2026-12-02T20:00:00+05:30"),
  paidBy: admin.uid,
  split: { type: "equal", participants: b.members.map((m) => m.uid) },
  fixed: false,
  stopId: null,
  note: "",
  ...over,
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  repo = new LocalRepo();
  setRepo(repo);
});
afterEach(() => setRepo(null));

describe("ids", () => {
  it("makes 20-char ids and 6-char unambiguous join codes", () => {
    expect(newId()).toMatch(/^[0-9a-z]{20}$/);
    const code = newJoinCode();
    expect(code).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
    expect(newId()).not.toBe(newId());
  });
});

describe("repo selection", () => {
  it("uses the local adapter when Firebase is not configured", () => {
    expect(storageMode()).toBe("local");
    setRepo(null);
    expect(getRepo().mode).toBe("local");
    expect(getRepo()).toBe(getRepo());
  });
});

describe("LocalRepo identity", () => {
  it("creates a stable per-tab identity and renames it", async () => {
    const me = await repo.me();
    expect(me.uid).toMatch(/^local_/);
    expect((await repo.me()).uid).toBe(me.uid);
    expect((await repo.setMyName("Neha")).name).toBe("Neha");
    expect((await repo.me()).name).toBe("Neha");
  });

  it("ignores corrupt stored data", async () => {
    sessionStorage.setItem("tripsplit.local.me", JSON.stringify({ nope: 1 }));
    expect((await repo.me()).uid).toMatch(/^local_/);
    localStorage.setItem("tripsplit.local.index", JSON.stringify({ bad: true }));
    localStorage.setItem("tripsplit.local.trip.x", JSON.stringify({ trip: 1 }));
    const seen: unknown[] = [];
    repo.subscribeMyTrips((t) => seen.push(t));
    await flush();
    await flush();
    expect(seen.at(-1)).toEqual([]);
    expect(await repo.findTripByCode("ABCDEF")).toBeNull();
  });
});

describe("trip lifecycle through the actions", () => {
  it("creates a trip with an admin, two stops and a log entry", async () => {
    const id = await newTrip();
    const b = await bundle(id);
    expect(b.trip.status).toBe("open");
    expect(b.members).toHaveLength(1);
    expect(b.members[0]?.role).toBe("admin");
    expect(b.stops.map((s) => s.name)).toEqual(["Delhi", "Goa"]);
    expect(b.stops[1]?.modeIn).toBe("flight");
    expect(b.activity[0]?.text).toBe("created the trip");
    expect(A.isAdmin(b, admin.uid)).toBe(true);
    expect(A.nameOf(b, "nobody")).toBe("Someone");
  });

  it("refuses a trip that ends before it starts", async () => {
    await expect(
      A.createTrip(
        {
          name: "x",
          origin: "a",
          destination: "b",
          startDate: "2026-12-05",
          endDate: "2026-12-01",
          currency: "INR",
        },
        admin,
      ),
    ).rejects.toThrow("can't end before");
  });

  it("lists my trips and lets a friend join with the code, once", async () => {
    const id = await newTrip();
    const mine: unknown[] = [];
    const off = repo.subscribeMyTrips((t) => mine.push(t));
    await flush();
    await flush();
    off();
    // The tab identity is not the admin uid, so this tab sees none of them.
    expect(mine.at(-1)).toEqual([]);

    const b = await bundle(id);
    await expect(A.joinTrip("ZZZZZZ", friend)).rejects.toBeInstanceOf(NotAllowedError);
    expect(await A.joinTrip(` ${b.trip.joinCode.toLowerCase()} `, friend)).toBe(id);
    await A.joinTrip(b.trip.joinCode, friend);
    await flush();
    const after = await bundle(id);
    expect(after.members.map((m) => m.uid)).toEqual([admin.uid, friend.uid]);
    await expect(repo.join(id, "WRONG1", { ...after.members[1]!, uid: "x" })).rejects.toThrow(
      "doesn't match",
    );
  });

  it("shows trips where this tab is a member", async () => {
    const me = await repo.setMyName("Udit");
    const id = await A.createTrip(
      {
        name: "Mine",
        origin: "Delhi",
        destination: "Agra",
        startDate: "2026-12-01",
        endDate: "2026-12-02",
        currency: "INR",
      },
      me,
    );
    const lists: { id: string }[][] = [];
    repo.subscribeMyTrips((t) => lists.push(t));
    await flush();
    await flush();
    expect(lists.at(-1)?.map((t) => t.id)).toEqual([id]);
  });

  it("creates the demo trip from the problem statement", async () => {
    const id = await A.createDemoTrip({ uid: "u_demo", name: "" });
    const b = await bundle(id);
    expect(b.members.map((m) => m.name)).toContain("Aman");
    expect(b.expenses.length).toBeGreaterThan(2);
  });

  it("manages members: guests, left and back, roles, profiles", async () => {
    const id = await newTrip();
    let b = await bundle(id);
    await A.addGuest(b, admin, "  Karan ", Date.now());
    b = await bundle(id);
    const karan = b.members.find((m) => m.name === "Karan")!;
    expect(karan.uid).toMatch(/^guest_/);
    expect(karan.color).toBe(1);

    await A.setLeft(b, admin, karan, Date.now());
    b = await bundle(id);
    await A.setRejoined(
      b,
      admin,
      b.members.find((m) => m.uid === karan.uid)!,
      Date.now() + 1000,
    );
    b = await bundle(id);
    expect(b.members.find((m) => m.uid === karan.uid)?.intervals.length).toBe(2);

    await A.setRole(b, admin, karan, "admin");
    b = await bundle(id);
    await A.setRole(
      b,
      admin,
      b.members.find((m) => m.uid === karan.uid)!,
      "member",
    );
    b = await bundle(id);
    const me = b.members.find((m) => m.uid === admin.uid)!;
    await expect(A.setRole(b, admin, me, "member")).rejects.toThrow("at least one admin");

    await A.updateProfile(b, admin, me, { upi: "aman@ok" });
    b = await bundle(id);
    expect(b.members.find((m) => m.uid === admin.uid)?.upi).toBe("aman@ok");

    // A member may edit only themselves.
    await expect(A.addGuest(b, friend, "X", Date.now())).rejects.toThrow("Only a trip admin");
    await expect(A.updateProfile(b, friend, me, { name: "Hacked" })).rejects.toBeInstanceOf(NotAllowedError);
  });

  it("edits the route: insert, update, move, remove", async () => {
    const id = await newTrip();
    let b = await bundle(id);
    const stopDraft = {
      name: "Pune",
      lat: null,
      lon: null,
      modeIn: "car" as const,
      arriveAt: null,
      departAt: null,
      notes: "",
    };
    await A.insertStop(b, admin, 1, stopDraft);
    await flush();
    b = await bundle(id);
    expect(b.activity.some((a) => a.text === "added Pune between Delhi and Goa")).toBe(true);

    await A.insertStop(b, admin, 9, { ...stopDraft, name: "Panaji" });
    await flush();
    b = await bundle(id);
    expect(b.activity.some((a) => a.text === "added Panaji to the route")).toBe(true);

    const pune = b.stops.find((s) => s.name === "Pune")!;
    await A.updateStop(b, admin, pune, { modeIn: "train" });
    await A.updateStop(
      await bundle(id),
      admin,
      (await bundle(id)).stops.find((s) => s.name === "Pune")!,
      { notes: "x" },
    );
    b = await bundle(id);
    // Saving with an old revision is a conflict, not a silent overwrite.
    await expect(A.updateStop(b, admin, pune, { notes: "old" })).rejects.toBeInstanceOf(ConflictError);

    await A.moveStop(b, admin, 1, 1);
    await A.moveStop(b, admin, 99, 0);
    await A.moveStop(b, admin, 1, 0);
    b = await bundle(id);
    await A.removeStop(
      b,
      admin,
      b.stops.find((s) => s.name === "Panaji")!,
    );
    b = await bundle(id);
    await A.removeStop(
      b,
      admin,
      b.stops.find((s) => s.name === "Pune")!,
    );
    b = await bundle(id);
    await expect(A.removeStop(b, admin, b.stops[0]!)).rejects.toThrow("start and an end");
    await expect(repo.saveStop(id, { ...b.stops[0]!, id: "missing" }, 3)).rejects.toBeInstanceOf(
      ConflictError,
    );
  });

  it("saves, edits and deletes expenses with validation", async () => {
    const id = await newTrip();
    let b = await bundle(id);
    const e = await A.saveExpense(b, admin, draft(b));
    expect(e.title).toBe("Dinner");
    expect(e.baseAmount).toBe(120_000);

    const usd = await A.saveExpense(b, admin, draft(b, { currency: "USD", fxRate: 84, amount: 1000 }));
    expect(usd.baseAmount).toBe(84_000);

    await expect(A.saveExpense(b, admin, draft(b, { currency: "XYZ" as "INR" }))).rejects.toThrow(
      "Unsupported",
    );
    await expect(
      A.saveExpense(
        b,
        admin,
        draft(b, { split: { type: "exact", participants: [admin.uid], amounts: { [admin.uid]: 1 } } }),
      ),
    ).rejects.toThrow();
    await expect(A.saveExpense(b, admin, draft(b, { paidBy: "ghost" }))).rejects.toThrow("Pick who paid");

    b = await bundle(id);
    const saved = b.expenses.find((x) => x.id === e.id)!;
    const edited = await A.saveExpense(b, admin, draft(b, { title: "Late dinner" }), saved);
    expect(edited.id).toBe(e.id);
    await expect(A.saveExpense(b, admin, draft(b), saved)).rejects.toBeInstanceOf(ConflictError);

    b = await bundle(id);
    await A.deleteExpense(
      b,
      admin,
      b.expenses.find((x) => x.id === usd.id)!,
    );
    b = await bundle(id);
    expect(b.expenses.map((x) => x.title)).toEqual(["Late dinner"]);
  });

  it("only lets an admin charge someone who was not on the trip yet", async () => {
    const id = await newTrip();
    let b = await bundle(id);
    // The guest joins in the far future, so a December expense is before their time.
    await A.addGuest(b, admin, "Neha", Date.parse("2030-01-01"));
    await A.joinTrip(b.trip.joinCode, friend);
    b = await bundle(id);
    const everyone = draft(b, { paidBy: friend.uid });
    await expect(A.saveExpense(b, friend, everyone)).rejects.toThrow("Only an admin can include them");
    const e = await A.saveExpense(b, admin, everyone);
    const neha = b.members.find((m) => m.name === "Neha")!.uid;
    expect(e.adminIncluded).toContain(neha);
  });

  it("settles up, closes, reopens and protects a closed trip", async () => {
    const id = await newTrip();
    let b = await bundle(id);
    await A.joinTrip(b.trip.joinCode, friend);
    b = await bundle(id);
    await A.recordPayment(b, friend, { from: friend.uid, to: admin.uid, amount: 5000 }, "upi");
    b = await bundle(id);
    expect(b.payments).toHaveLength(1);
    await A.undoPayment(b, friend, b.payments[0]!.id);
    b = await bundle(id);
    expect(b.payments).toHaveLength(0);

    await expect(A.closeTrip(b, friend)).rejects.toBeInstanceOf(NotAllowedError);
    await A.closeTrip(b, admin);
    b = await bundle(id);
    expect(b.trip.status).toBe("closed");
    await expect(A.saveExpense(b, admin, draft(b))).rejects.toThrow("closed");
    await expect(
      A.insertStop(b, admin, 1, {
        name: "x",
        lat: null,
        lon: null,
        modeIn: "car",
        arriveAt: null,
        departAt: null,
        notes: "",
      }),
    ).rejects.toThrow("closed");
    await expect(repo.saveExpense(id, {} as Expense, null)).rejects.toThrow("closed");
    await expect(repo.deleteExpense(id, "x")).rejects.toThrow("closed");

    await A.reopenTrip(b, admin);
    b = await bundle(id);
    expect(b.trip.status).toBe("open");
    await A.updateTripSettings(b, admin, { name: "Goa 2026" });
    b = await bundle(id);
    expect(b.trip.name).toBe("Goa 2026");
    // A stale settings revision is a conflict.
    await expect(repo.updateTrip(id, { name: "x" }, 0)).rejects.toBeInstanceOf(ConflictError);
  });

  it("turns the family link on and off", async () => {
    const id = await newTrip();
    let b = await bundle(id);
    const token = await A.enableFamilyLink(b, admin);
    b = await bundle(id);
    expect(b.trip.familyToken).toBe(token);
    expect(await A.enableFamilyLink(b, admin)).toBe(token);

    const views: unknown[] = [];
    const off = repo.subscribeFamily(token, (v) => views.push(v));
    await flush();
    expect(views.at(-1)).toMatchObject({ stops: expect.any(Array) });

    await A.disableFamilyLink(b, admin);
    await flush();
    off();
    expect(views.at(-1)).toBeNull();
    b = await bundle(id);
    expect(b.trip.familyToken ?? null).toBeNull();
    await A.disableFamilyLink(b, admin);
  });

  it("keeps the activity feed to the latest 100 entries", async () => {
    const id = await newTrip();
    for (let i = 0; i < 105; i++)
      await repo.log(id, { id: `a${i}`, actor: admin.uid, text: `t${i}`, at: i + 1 });
    const b = await bundle(id);
    expect(b.activity).toHaveLength(100);
    expect(b.activity[0]?.text).toBe("t104");
  });

  it("refuses writes to a trip that is not on this device", async () => {
    await expect(repo.deleteStop("nope", "x")).rejects.toThrow("no longer exists");
    await expect(
      repo.addPrice("nope", {
        id: "p",
        legKey: "a>b",
        source: "x",
        mode: "car",
        perPerson: 1,
        at: 1,
        by: "seen",
      }),
    ).rejects.toThrow("isn't on this device");
    await expect(
      repo.setTarget("nope", { id: "t", legKey: "a>b", kind: "target", perPerson: 1, at: 1 }),
    ).rejects.toThrow("isn't on this device");
  });
});

describe("LocalRepo prices", () => {
  it("adds fares, replaces alerts per leg and reads back", async () => {
    const id = await newTrip();
    const seen: TripPrices[] = [];
    const off = repo.subscribePrices(id, (p) => seen.push(p));
    await flush();
    expect(seen[0]).toEqual({ prices: [], targets: [] });

    const fare = {
      id: "p1",
      legKey: "a>b",
      source: "IRCTC",
      mode: "train" as const,
      perPerson: 90_000,
      at: 1,
      by: "seen" as const,
    };
    await repo.addPrice(id, fare);
    await repo.addPrice(id, { ...fare, perPerson: 80_000 });
    await repo.setTarget(id, { id: "t1", legKey: "a>b", kind: "target", perPerson: 70_000, at: 1 });
    await repo.setTarget(id, { id: "t2", legKey: "a>b", kind: "target", perPerson: 60_000, at: 2 });
    off();
    const last = seen.at(-1)!;
    expect(last.prices).toHaveLength(1);
    expect(last.prices[0]?.perPerson).toBe(80_000);
    expect(last.targets.map((t) => t.id)).toEqual(["t2"]);

    localStorage.setItem(`tripsplit.local.prices.${id}`, '{"prices":5}');
    const again: TripPrices[] = [];
    repo.subscribePrices(id, (p) => again.push(p));
    await flush();
    expect(again[0]).toEqual({ prices: [], targets: [] });
  });

  it("syncs other tabs through BroadcastChannel", async () => {
    const id = await newTrip();
    const other = new LocalRepo();
    const names: string[] = [];
    other.subscribeTrip(id, (b) => b && names.push(b.trip.name));
    await flush();
    const b = await bundle(id);
    await A.updateTripSettings(b, admin, { name: "Synced" });
    await new Promise((r) => setTimeout(r, 30));
    expect(names).toContain("Synced");
  });
});
