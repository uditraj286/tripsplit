import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { LocalRepo } from "@/lib/data/localRepo";
import { setRepo } from "@/lib/data";
import type { TripRepo } from "@/lib/data/repo";
import { useMe, useMyTrips, useTrip } from "@/lib/data/hooks";
import { createTrip } from "@/lib/data/actions";

let repo: LocalRepo;
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  repo = new LocalRepo();
  setRepo(repo);
});
afterEach(() => {
  setRepo(null);
  vi.useRealTimers();
});

describe("data hooks", () => {
  it("useMe loads the identity and saves a trimmed name", async () => {
    const { result } = renderHook(() => useMe());
    await waitFor(() => expect(result.current.me).not.toBeNull());
    await act(async () => {
      await result.current.setName("  Neha ");
    });
    expect(result.current.me?.name).toBe("Neha");
  });

  it("useMyTrips lists trips this person belongs to and updates live", async () => {
    const me = await repo.setMyName("Udit");
    const { result } = renderHook(() => useMyTrips());
    await waitFor(() => expect(result.current).toEqual([]));
    await act(async () => {
      await createTrip(
        {
          name: "Goa",
          origin: "Delhi",
          destination: "Goa",
          startDate: "2026-12-01",
          endDate: "2026-12-03",
          currency: "INR",
        },
        me,
      );
    });
    await waitFor(() => expect(result.current?.map((t) => t.name)).toEqual(["Goa"]));
  });

  it("useTrip goes loading → ready, and missing for an unknown id", async () => {
    const me = await repo.setMyName("Udit");
    const id = await createTrip(
      {
        name: "Goa",
        origin: "Delhi",
        destination: "Goa",
        startDate: "2026-12-01",
        endDate: "2026-12-03",
        currency: "INR",
      },
      me,
    );
    const { result } = renderHook(() => useTrip(id));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    const missing = renderHook(() => useTrip("nope"));
    await waitFor(() => expect(missing.result.current.status).toBe("missing"));
  });

  it("shares one live subscription per trip and closes it 30 s after the last viewer leaves", async () => {
    vi.useFakeTimers();
    const stop = vi.fn();
    let emit: ((b: null, e?: Error) => void) | undefined;
    const fake = {
      subscribeTrip: vi.fn((_id: string, l: (b: null, e?: Error) => void) => {
        emit = l;
        return stop;
      }),
    } as unknown as TripRepo;
    setRepo(fake);
    const a = renderHook(() => useTrip("shared"));
    const b = renderHook(() => useTrip("shared"));
    expect(fake.subscribeTrip).toHaveBeenCalledTimes(1);
    act(() => emit?.(null, new Error("denied")));
    expect(a.result.current).toMatchObject({ status: "error" });

    a.unmount();
    b.unmount();
    // Remounting within the grace period reuses the open subscription.
    const c = renderHook(() => useTrip("shared"));
    act(() => void vi.advanceTimersByTime(31_000));
    expect(stop).not.toHaveBeenCalled();
    c.unmount();
    act(() => void vi.advanceTimersByTime(31_000));
    expect(stop).toHaveBeenCalledTimes(1);
  });
});
