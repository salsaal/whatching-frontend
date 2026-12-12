import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The bell in the top bar (every page with one).

const push = vi.fn();
vi.mock("next/router", () => ({
  useRouter: () => ({ pathname: "/overview", query: {}, push })
}));
const member = vi.hoisted(() => ({ isOwnerOrAdmin: false }));
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({
    isOwnerOrAdmin: member.isOwnerOrAdmin,
    can: () => true
  })
}));
type Handler = (payload: unknown) => void;
const socket = vi.hoisted(() => {
  const handlers: Record<string, Handler[]> = {};
  return {
    handlers,
    on: (event: string, fn: Handler) => {
      (handlers[event] ||= []).push(fn);
    },
    off: (event: string, fn: Handler) => {
      handlers[event] = (handlers[event] || []).filter((item) => item !== fn);
    },
    emit: (event: string, payload: unknown) =>
      (handlers[event] || []).forEach((fn) => fn(payload))
  };
});
vi.mock("@/components/app/RealtimeProvider", () => ({
  useRealtimeSocket: () => socket
}));
const api = vi.hoisted(() => ({
  getNotifications: vi.fn(),
  markNotificationsRead: vi.fn()
}));
vi.mock("@/client-api/functions/notifications", () => api);

const { NotificationBell } = await import(
  "@/components/notifications/NotificationBell"
);
const { useOrganizationStore } = await import("@/stores/organizationStore");

const entry = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  kind: "new_chat",
  audience: "team",
  title: `New chat ${id}`,
  body: null,
  link: { page: "conversations", conversationId: `c-${id}` },
  createdAt: new Date().toISOString(),
  read: false,
  ...extra
});

const renderBell = () =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false }
          }
        })
      }
    >
      <NotificationBell />
    </QueryClientProvider>
  );

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  push.mockReset();
  member.isOwnerOrAdmin = false;
  Object.keys(socket.handlers).forEach((key) => delete socket.handlers[key]);
  useOrganizationStore.setState({
    activeOrganization: { _id: "org-1" }
  } as never);
});
afterEach(cleanup);

describe("the bell", () => {
  it("shows 99+ for a large count", async () => {
    api.getNotifications.mockResolvedValue({
      data: { notifications: [entry("1")], unreadCount: 140 }
    });
    renderBell();
    expect(await screen.findByText("99+")).toBeTruthy();
  });

  it("adds live entries for me, once, and skips owner alerts for agents", async () => {
    api.getNotifications.mockResolvedValue({
      data: { notifications: [], unreadCount: 0 }
    });
    renderBell();
    await waitFor(() =>
      expect(socket.handlers["notification.created"]).toBeTruthy()
    );

    act(() => {
      socket.emit("notification.created", { notification: entry("2") });
      socket.emit("notification.created", { notification: entry("2") });
      socket.emit("notification.created", {
        notification: entry("3", { audience: "owner", title: "Payment failed" })
      });
    });
    expect(await screen.findByText("1")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Notifications/ }));
    expect(await screen.findByText("New chat 2")).toBeTruthy();
    expect(screen.queryByText("Payment failed")).toBeNull();
  });

  it("opens the chat and marks the entry read", async () => {
    api.getNotifications.mockResolvedValue({
      data: { notifications: [entry("4")], unreadCount: 1 }
    });
    api.markNotificationsRead.mockResolvedValue({ data: { unreadCount: 0 } });
    renderBell();
    fireEvent.click(await screen.findByRole("button", { name: /1 unread/ }));
    fireEvent.click(await screen.findByText("New chat 4"));
    await waitFor(() =>
      expect(api.markNotificationsRead.mock.calls[0][0]).toEqual(["4"])
    );
    expect(push).toHaveBeenCalledWith("/conversations?conversation=c-4");
  });

  it("marks all as read", async () => {
    api.getNotifications.mockResolvedValue({
      data: { notifications: [entry("5"), entry("6")], unreadCount: 2 }
    });
    api.markNotificationsRead.mockResolvedValue({ data: { unreadCount: 0 } });
    renderBell();
    fireEvent.click(await screen.findByRole("button", { name: /2 unread/ }));
    fireEvent.click(await screen.findByText("Mark all as read"));
    await waitFor(() =>
      expect(api.markNotificationsRead).toHaveBeenCalledWith(undefined)
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Notifications" })).toBeTruthy()
    );
  });
});
