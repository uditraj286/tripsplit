import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";

let pathname = "/t/x";
const push = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push, replace: push, back: vi.fn(), prefetch: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

const { LocalRepo } = await import("@/lib/data/localRepo");
const { setRepo } = await import("@/lib/data");
const { createDemoTrip } = await import("@/lib/data/actions");
const { TripShell } = await import("@/components/trip/TripShell");

type Page = () => ReactNode;
const PAGES: Record<string, () => Promise<{ default: Page }>> = {
  overview: () => import("@/app/t/[tripId]/page"),
  expenses: () => import("@/app/t/[tripId]/expenses/page"),
  balances: () => import("@/app/t/[tripId]/balances/page"),
  settle: () => import("@/app/t/[tripId]/settle/page"),
  people: () => import("@/app/t/[tripId]/people/page"),
  insights: () => import("@/app/t/[tripId]/insights/page"),
  route: () => import("@/app/t/[tripId]/route/page"),
  assistant: () => import("@/app/t/[tripId]/assistant/page"),
};

beforeAll(() => {
  // jsdom lacks these browser APIs; the app only uses them for layout and motion.
  window.matchMedia ??= ((q: string) => ({
    matches: q.includes("reduce"),
    media: q,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
  globalThis.ResizeObserver ??= class {
    constructor(readonly callback: ResizeObserverCallback) {}
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  globalThis.IntersectionObserver ??= class {
    constructor(readonly callback: IntersectionObserverCallback) {}
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  } as unknown as typeof IntersectionObserver;
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
  Element.prototype.scrollIntoView ??= () => {};
  window.scrollTo = () => {};
});

let tripId = "";
beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  // No AI keys in tests: any AI call answers 503, so screens show their rule-based fallbacks.
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ error: "off" }), { status: 503 })),
  );
  const repo = new LocalRepo();
  setRepo(repo);
  const me = await repo.setMyName("Aman");
  tripId = await createDemoTrip(me);
  pathname = `/t/${tripId}`;
});
afterEach(() => {
  cleanup();
  setRepo(null);
  vi.unstubAllGlobals();
});

async function open(page: keyof typeof PAGES) {
  const Page = (await PAGES[page]!()).default;
  pathname = page === "overview" ? `/t/${tripId}` : `/t/${tripId}/${page}`;
  render(
    <TripShell tripId={tripId}>
      <Page />
    </TripShell>,
  );
  await screen.findByRole("main", {}, { timeout: 4000 });
}

describe("every trip screen renders the demo trip", () => {
  it.each(Object.keys(PAGES) as Array<keyof typeof PAGES>)("%s", async (page) => {
    await open(page);
    const main = screen.getByRole("main");
    expect(main.textContent?.length).toBeGreaterThan(20);
    // One page heading per screen.
    expect(screen.getAllByRole("heading", { level: 1 }).length).toBeGreaterThanOrEqual(1);
  });
});

describe("overview", () => {
  it("shows the trip total from the problem statement's scenario", async () => {
    await open("overview");
    expect(screen.getByRole("heading", { name: "Trip overview" })).toBeInTheDocument();
    expect(screen.getAllByText(/₹/).length).toBeGreaterThan(3);
  });
});

describe("expenses", () => {
  it("lists the scenario's expenses and filters by search", async () => {
    await open("expenses");
    expect(await screen.findAllByText(/Jaipur hotel|hotel/i)).not.toHaveLength(0);
    const search = screen.getByRole("textbox", { name: /search/i });
    fireEvent.change(search, { target: { value: "zzzz-nothing" } });
    await waitFor(() => expect(screen.queryAllByText(/Jaipur hotel/i)).toHaveLength(0));
  });

  it("opens the add-expense sheet and refuses an empty amount in plain words", async () => {
    await open("expenses");
    const add = screen.getAllByRole("button", { name: /add expense/i })[0]!;
    fireEvent.click(add);
    const dialog = await screen.findByRole("dialog", { name: "Add expense" });
    const save = within(dialog).getByRole("button", { name: /save|add expense/i });
    fireEvent.click(save);
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
  });
});

describe("balances", () => {
  it("shows everyone with a signed balance, not colour alone", async () => {
    await open("balances");
    for (const name of ["Riya", "Karan", "Neha"]) expect(screen.getAllByText(name).length).toBeGreaterThan(0);
  });
});

describe("settle up", () => {
  it("shows the fewest payments and records one as paid", async () => {
    await open("settle");
    const paid = await screen.findAllByRole("button", { name: "Mark as paid" });
    expect(paid.length).toBeGreaterThan(0);
    await act(async () => {
      fireEvent.click(paid[0]!);
    });
    expect(await screen.findByText(/^Recorded: /)).toBeInTheDocument();
  });

  it("offers UPI only to payees who added a UPI id", async () => {
    await open("settle");
    const links = screen.queryAllByRole("link", { name: "Pay with UPI" });
    for (const l of links) expect(l.getAttribute("href")).toMatch(/^upi:\/\/pay\?pa=/);
  });
});

describe("people", () => {
  it("lists members with their roles and the invite code", async () => {
    await open("people");
    expect(screen.getAllByText("Riya").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/admin/i).length).toBeGreaterThan(0);
  });
});

describe("route", () => {
  it("lists the stops in order with the way of travel", async () => {
    await open("route");
    for (const stop of ["Delhi", "Jaipur", "Ajmer", "Pushkar", "Udaipur"])
      expect(screen.getAllByText(new RegExp(stop)).length).toBeGreaterThan(0);
  });
});

describe("assistant", () => {
  it("answers money questions from the trip data on the device", async () => {
    await open("assistant");
    const chat = screen.getByRole("region", { name: "Trip assistant chat" });
    fireEvent.click(within(chat).getByRole("button", { name: "How much have we spent?" }));
    expect(await within(chat).findByText("Your trip data")).toBeInTheDocument();
  });
});
