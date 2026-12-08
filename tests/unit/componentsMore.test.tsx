import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { scenario } from "../fixtures";
import { LocalRepo } from "@/lib/data/localRepo";
import { setRepo } from "@/lib/data";
import { analyse } from "@/lib/engine/analysis";
import { familyViewOf } from "@/lib/engine/family";
import { TripContext } from "@/components/trip/TripContext";
import { ToastProvider } from "@/components/ui/Toast";
import { JoinGate } from "@/components/trip/JoinGate";
import { FxRate } from "@/components/expense/FxRate";
import { StopForm } from "@/components/route/StopForm";
import { FamilyPage } from "@/components/family/FamilyPage";
import { DailyTrend, ExpenseCount, PeopleSpend } from "@/components/overview/SmallCards";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: push, back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/",
}));

let repo: LocalRepo;
let b: ReturnType<typeof scenario>;
beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  push.mockReset();
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(readonly callback: ResizeObserverCallback) {}
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("BroadcastChannel", undefined);
  repo = new LocalRepo();
  setRepo(repo);
  b = scenario();
  sessionStorage.setItem("tripsplit.local.me", JSON.stringify({ uid: "aman", name: "Aman" }));
  await repo.createTrip(b);
});
afterEach(() => {
  cleanup();
  setRepo(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const field = (id: string) => document.getElementById(id) as HTMLInputElement;

function inTrip(node: ReactNode) {
  return render(
    <ToastProvider>
      <TripContext.Provider
        value={{
          bundle: b,
          me: { uid: "aman", name: "Aman" },
          admin: true,
          analysis: analyse(b),
          addExpense: vi.fn(),
          editExpense: vi.fn(),
        }}
      >
        {node}
      </TripContext.Provider>
    </ToastProvider>,
  );
}

describe("join screen", () => {
  it("asks for a valid code in plain words before calling the database", async () => {
    render(<JoinGate tripId="trip1" />);
    await waitFor(() => expect(field("join-name").value).toBe("Aman"));
    expect(screen.getByText(/not in this trip yet/)).toBeInTheDocument();
    fireEvent.change(field("join-code"), { target: { value: "x1" } });
    fireEvent.click(screen.getByRole("button", { name: "Join trip" }));
    expect(await screen.findByText(/6 letters and numbers/)).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("joins with a pasted lowercase code and opens the trip", async () => {
    render(<JoinGate code="abc234" />);
    await waitFor(() => expect(field("join-name").value).toBe("Aman"));
    expect(field("join-code").value).toBe("abc234");
    fireEvent.change(field("join-code"), { target: { value: "abc23" } });
    fireEvent.change(field("join-code"), { target: { value: "abc234" } });
    expect(field("join-code").value).toBe("ABC234");
    fireEvent.click(screen.getByRole("button", { name: "Join trip" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/t/trip1"));
  });

  it("shows the database's reason when the code is unknown", async () => {
    render(<JoinGate code="ZZZ999" />);
    await waitFor(() => expect(field("join-name").value).toBe("Aman"));
    fireEvent.click(screen.getByRole("button", { name: "Join trip" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });
});

describe("exchange rate field", () => {
  it("fills in today's rate, and falls back to typing when the service is down", async () => {
    const onChange = vi.fn();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ rate: 88.4 })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: "down" }), { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<FxRate from="EUR" to="INR" value="" onChange={onChange} />);
    expect(screen.getByLabelText("1 EUR = ? INR")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /today/ }));
    expect(await screen.findByText(/rate is locked when you save/)).toBeInTheDocument();
    expect(onChange).toHaveBeenCalledWith("88.4");
    expect(fetchMock.mock.calls[0]![0]).toBe("/api/fx?from=EUR&to=INR");
    fireEvent.click(screen.getByRole("button", { name: /today/ }));
    expect(await screen.findByText(/Type the rate from your bank/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("1 EUR = ? INR"), { target: { value: "90" } });
    expect(onChange).toHaveBeenLastCalledWith("90");
  });
});

describe("stop form", () => {
  it("needs a name, suggests places, and saves the picked place with its coordinates", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              places: [{ name: "Jaipur", label: "Jaipur, Rajasthan", lat: 26.9, lon: 75.8 }],
            }),
          ),
      ),
    );
    const onSave = vi.fn();
    render(<StopForm first={false} onSave={onSave} busy={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Add stop" }));
    expect(await screen.findByText("Give the stop a name.")).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.change(field("stop-name"), { target: { value: "Jaip" } });
    fireEvent.click(await screen.findByRole("button", { name: "Jaipur, Rajasthan" }, { timeout: 2000 }));
    fireEvent.change(field("stop-notes"), { target: { value: "Hotel near the fort" } });
    fireEvent.click(screen.getByRole("button", { name: "Add stop" }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Jaipur", lat: 26.9, lon: 75.8, notes: "Hotel near the fort" }),
    );
  });

  it("refuses a departure before the arrival", async () => {
    const onSave = vi.fn();
    render(
      <StopForm
        first={false}
        busy={false}
        onSave={onSave}
        stop={{ ...b.stops[1]!, arriveAt: Date.UTC(2026, 11, 11, 10), departAt: Date.UTC(2026, 11, 11, 8) }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Save stop" }));
    expect(await screen.findByText("Departure must be after arrival.")).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe("family page", () => {
  it("explains a missing link, and shows the route without money for a shared one", async () => {
    const { unmount } = render(<FamilyPage token={null} />);
    expect(screen.getByText(/read only/)).toBeInTheDocument();
    unmount();

    await repo.publishFamily("family-link-for-tests", { ...familyViewOf(b), updatedAt: 1 });
    render(<FamilyPage token="family-link-for-tests" />);
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/₹/);
  });
});

describe("overview cards", () => {
  it("label each chart in words, not colour alone", () => {
    inTrip(
      <>
        <DailyTrend />
        <ExpenseCount />
        <PeopleSpend />
      </>,
    );
    expect(screen.getByText("Daily spend")).toBeInTheDocument();
    expect(screen.getByText("Expenses")).toBeInTheDocument();
    expect(screen.getByText("Paid by people")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See spending by day" })).toHaveAttribute(
      "href",
      "/t/trip1/insights",
    );
  });
});
