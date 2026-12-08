import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { scenario } from "../fixtures";
import { LocalRepo } from "@/lib/data/localRepo";
import { setRepo } from "@/lib/data";
import { analyse } from "@/lib/engine/analysis";
import { legsOf, orderStops } from "@/lib/engine/route";
import { TripContext } from "@/components/trip/TripContext";
import { TransferRow } from "@/components/settle/TransferRow";
import { ExpenseSheet } from "@/components/expense/ExpenseSheet";
import { ChatMessage } from "@/components/ai/chat/ChatMessage";
import { HomeView } from "@/components/home/HomeView";
import { TripCard } from "@/components/home/TripCards";
import { PlanTripWidget } from "@/components/home/PlanTripWidget";
import { LegPrices } from "@/components/route/LegPrices";
import { Segmented } from "@/components/ui/Segmented";
import { Dialog } from "@/components/ui/Dialog";
import { CountUp } from "@/components/ui/CountUp";
import { ToastProvider, useToast } from "@/components/ui/Toast";
import { AuthCard } from "@/components/auth/AuthCard";
import { accountsEnabled } from "@/lib/firebase/auth";
import type * as AuthModule from "@/lib/firebase/auth";
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/" }));
vi.mock("@/lib/firebase/auth", async (orig) => ({
  ...(await orig<typeof AuthModule>()),
  useAccount: () => null,
  accountsEnabled: vi.fn(() => true),
  signInWithEmail: vi.fn().mockRejectedValue({ code: "auth/invalid-credential" }),
}));
let repo: LocalRepo;
let b: ReturnType<typeof scenario>;
beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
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
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
function mount(node: ReactNode, uid = "aman") {
  return render(
    <ToastProvider>
      <TripContext.Provider
        value={{
          bundle: b,
          me: { uid, name: "Aman" },
          admin: uid === "aman",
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
it("offers the original destination when accounts are off", () => {
  vi.mocked(accountsEnabled).mockReturnValueOnce(false);
  render(<AuthCard next="/join/ABC234" />);
  expect(screen.getByText(/Accounts are off/)).toBeVisible();
  expect(screen.getByRole("link")).toHaveAttribute("href", "/join/ABC234");
});
it("switches modes, reveals a password and translates rejected credentials", async () => {
  render(<AuthCard next="/t/demo" />);
  expect(screen.getByRole("link", { name: /guest/ })).toHaveAttribute("href", "/t/demo");
  const modes = screen.getAllByRole("radio");
  fireEvent.click(modes[1]!);
  expect(screen.getByRole("heading")).toHaveTextContent("Create an account");
  fireEvent.click(modes[0]!);
  const password = screen.getByLabelText("Password");
  fireEvent.click(screen.getByLabelText("Show password"));
  expect(password).toHaveAttribute("type", "text");
  fireEvent.click(screen.getByLabelText("Hide password"));
  expect(password).toHaveAttribute("type", "password");
  fireEvent.submit(password.closest("form")!);
  expect(await screen.findByText(/email and password don’t match/)).toBeVisible();
});
it("wraps arrow navigation and focuses the chosen radio", () => {
  const change = vi.fn();
  render(
    <Segmented
      label="Mode"
      value="a"
      options={[
        { value: "a", label: "Train" },
        { value: "b", label: "Car" },
      ]}
      onChange={change}
    />,
  );
  fireEvent.keyDown(screen.getByRole("radio", { name: "Train" }), { key: "ArrowLeft" });
  expect(change).toHaveBeenCalledWith("b");
  expect(screen.getByRole("radio", { name: "Car" })).toHaveFocus();
});
it("forwards native dialog cancellation to its owner", () => {
  const close = vi.fn();
  // jsdom has no modal dialogs; stand in for the browser's showModal and close.
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
  render(
    <Dialog title="Edit" open onClose={close}>
      Details
    </Dialog>,
  );
  const dialog = screen.getByRole("dialog");
  fireEvent(dialog, new Event("cancel", { cancelable: true }));
  expect(close).toHaveBeenCalled();
});
function Notice() {
  const notify = useToast();
  return <button onClick={() => notify("Saved")}>Notify</button>;
}
it("announces a toast then clears it", () => {
  vi.useFakeTimers();
  render(
    <ToastProvider>
      <Notice />
    </ToastProvider>,
  );
  fireEvent.click(screen.getByText("Notify"));
  expect(screen.getByRole("status")).toHaveTextContent("Saved");
  act(() => vi.advanceTimersByTime(3200));
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});
it("shows the final count immediately with reduced motion", () => {
  const view = render(<CountUp value={1} format={String} />);
  view.rerender(<CountUp value={12600} format={String} />);
  expect(view.container.firstChild).toHaveTextContent("12600");
});
it.each([
  ["INR", "aman@upi", true],
  ["INR", "", false],
  ["USD", "aman@upi", false],
] as const)("checks UPI eligibility for %s and %s", (currency, upi, eligible) => {
  b.trip.currency = currency;
  b.members.find((m) => m.uid === "aman")!.upi = upi;
  mount(<TransferRow t={{ from: "guest_neha", to: "aman", amount: 30000 }} />, "guest_neha");
  const link = screen.queryByRole("link", { name: "Pay with UPI" });
  if (eligible) expect(link).toHaveAttribute("href", expect.stringMatching(/^upi:\/\/pay/));
  else expect(link).toBeNull();
});
it.each([
  ["trip", "Your trip data"],
  ["ai", "Live from Google Search"],
] as const)("labels %s answers", (source, label) => {
  render(
    <ChatMessage
      tripId="trip1"
      turn={{ id: 1, question: "Total?", reply: { source, text: "Dinner was ₹600." } }}
    />,
  );
  expect(screen.getByText(label, { exact: false })).toBeVisible();
  expect(screen.getByText(/Dinner was/)).toBeVisible();
});
it("offers four splits and explains missing fields", () => {
  mount(<ExpenseSheet onDone={vi.fn()} />);
  for (const name of ["Exact", "Shares", "%", "Equally"]) {
    const button = screen.getByRole("radio", { name });
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-checked", "true");
  }
  fireEvent.submit(screen.getByLabelText("Amount").closest("form")!);
  expect(screen.getByText(/Add a short title/)).toBeVisible();
});
it("surfaces a closed trip rejection from saveExpense", async () => {
  b.trip.status = "closed";
  const done = vi.fn();
  mount(<ExpenseSheet existing={b.expenses[0]!} onDone={done} />);
  fireEvent.submit(screen.getByLabelText("Amount").closest("form")!);
  expect(await screen.findByText(/This trip is closed/)).toBeVisible();
  expect(done).not.toHaveBeenCalled();
});
it("distinguishes estimates and saves a user-entered fare through LocalRepo", async () => {
  const saved = vi.spyOn(repo, "addPrice");
  mount(
    <LegPrices
      tripId={b.trip.id}
      leg={legsOf(orderStops(b.stops)).at(-1)!}
      members={b.members}
      currency="INR"
      timeZone={b.trip.timeZone}
    />,
  );
  fireEvent.click(screen.getByText("Compare all ways"));
  expect(screen.getAllByText(/Our estimate · not a live fare/).length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole("radio", { name: "Log fare" }));
  fireEvent.change(screen.getByLabelText("Log a fare you saw: price for one person"), {
    target: { value: "700" },
  });
  fireEvent.click(screen.getByText("Save fare"));
  await waitFor(() =>
    expect(saved).toHaveBeenCalledWith(b.trip.id, expect.objectContaining({ perPerson: 70000 })),
  );
});
it("links to the stored trip", () => {
  render(<TripCard trip={b.trip} />);
  expect(screen.getByRole("link")).toHaveAttribute("href", "/t/trip1");
});
it("rejects missing endpoints", () => {
  render(<PlanTripWidget defaultName="Aman" onCreate={vi.fn()} />);
  fireEvent.submit(screen.getByText("Plan this trip").closest("form")!);
  expect(screen.getByText(/Add where you start/)).toBeVisible();
});
it("offers a demo and a planner on an empty home screen", async () => {
  localStorage.clear();
  render(<HomeView />);
  expect(await screen.findByText("Try the demo")).toBeVisible();
  expect(screen.queryByText("Your trips")).toBeNull();
  expect(screen.getAllByText("Plan this trip")[0]).toBeVisible();
});
