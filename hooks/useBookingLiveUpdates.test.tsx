import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const handlers = vi.hoisted(() => new Map<string, () => void>());
const socket = vi.hoisted(() => ({
  on: (event: string, handler: () => void) => handlers.set(event, handler),
  off: (event: string) => handlers.delete(event),
  io: {
    on: (event: string, handler: () => void) =>
      handlers.set(`io:${event}`, handler),
    off: (event: string) => handlers.delete(`io:${event}`)
  }
}));
vi.mock("@/components/app/RealtimeProvider", () => ({
  useRealtimeSocket: () => socket
}));

const { useBookingLiveUpdates } = await import("@/hooks/useBookingLiveUpdates");

afterEach(() => {
  vi.useRealTimers();
  handlers.clear();
});

describe("useBookingLiveUpdates", () => {
  it("refetches bookings once, a second after a burst of changes", () => {
    vi.useFakeTimers();
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { unmount } = renderHook(() => useBookingLiveUpdates(), { wrapper });

    act(() => {
      handlers.get("booking.changed")?.();
      handlers.get("booking.changed")?.();
    });
    expect(invalidate).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1000));
    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["bookings"] });

    act(() => handlers.get("io:reconnect")?.());
    act(() => vi.advanceTimersByTime(1000));
    expect(invalidate).toHaveBeenCalledTimes(2);

    unmount();
    expect(handlers.has("booking.changed")).toBe(false);
  });
});
