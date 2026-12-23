import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Settings → Webhooks.

vi.mock("next/router", () => ({
  useRouter: () => ({
    pathname: "/settings/webhooks",
    query: {},
    push: vi.fn()
  })
}));
vi.mock("@/layouts/AppLayout", () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>
}));
const member = vi.hoisted(() => ({ isOwnerOrAdmin: true }));
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({
    isOwnerOrAdmin: member.isOwnerOrAdmin,
    isLoading: false
  })
}));
vi.mock("@/components/billing/PlansLink", () => ({
  PlansLink: ({ children }: { children: ReactNode }) => (
    <a href="https://whatching.test/plans">{children}</a>
  )
}));
const api = vi.hoisted(() => ({
  listDeveloperWebhooks: vi.fn(),
  createDeveloperWebhook: vi.fn(),
  updateDeveloperWebhook: vi.fn(),
  deleteDeveloperWebhook: vi.fn(),
  rotateDeveloperWebhookSecret: vi.fn(),
  testDeveloperWebhook: vi.fn(),
  listDeveloperWebhookDeliveries: vi.fn()
}));
vi.mock("@/client-api/functions/developerWebhooks", () => api);

const { default: WebhooksPage } = await import("@/pages/settings/webhooks");
const { useOrganizationStore } = await import("@/stores/organizationStore");

const events = [
  { name: "message.received", description: "A customer sent a message" },
  { name: "contact.created", description: "A new contact" }
];
const hook = (changes: Record<string, unknown> = {}) => ({
  id: "w1",
  url: "https://example.com/hooks",
  events: ["message.received"],
  status: "active",
  disabledReason: null,
  lastSuccessAt: null,
  lastFailureAt: null,
  lastError: null,
  createdAt: "2026-12-01T10:00:00Z",
  ...changes
});
const listReply = (webhooks: unknown[], allowed = true) => ({
  status: "success",
  data: { webhooks, events, allowed }
});

const renderPage = () =>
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
      <WebhooksPage />
    </QueryClientProvider>
  );

// Radix measures the ticks and the switch.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as never;

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  member.isOwnerOrAdmin = true;
  useOrganizationStore.setState({
    activeOrganization: { _id: "org", name: "Linen House" }
  } as never);
});
afterEach(cleanup);

describe("the Webhooks page", () => {
  it("asks agents to talk to an owner or admin", () => {
    member.isOwnerOrAdmin = false;
    renderPage();
    expect(screen.getByText(/don.t have access to Webhooks/)).toBeTruthy();
    expect(api.listDeveloperWebhooks).not.toHaveBeenCalled();
  });

  it("offers the Pro plan when webhooks aren't on the plan", async () => {
    api.listDeveloperWebhooks.mockResolvedValue(listReply([], false));
    renderPage();
    expect(
      await screen.findByText("Webhooks are part of the Pro plan")
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Upgrade" })).toBeTruthy();
    expect(screen.queryByText("Add webhook")).toBeNull();
  });

  it("adds a webhook with every event ticked, then shows the secret once", async () => {
    api.listDeveloperWebhooks.mockResolvedValue(listReply([]));
    api.createDeveloperWebhook.mockResolvedValue({
      status: "success",
      message:
        "Copy the signing secret now. For your safety we won't show it again.",
      data: { webhook: hook(), secret: "whsec_abc" }
    });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Add webhook" }));
    const dialog = await screen.findByRole("dialog");
    // An http address is caught before it's sent.
    fireEvent.change(within(dialog).getByLabelText("Your server's address"), {
      target: { value: "http://example.com/hooks" }
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Add webhook" })
    );
    expect(
      await within(dialog).findByText("The address must start with https://")
    ).toBeTruthy();
    expect(api.createDeveloperWebhook).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText("Your server's address"), {
      target: { value: "https://example.com/hooks" }
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Add webhook" })
    );
    await waitFor(() =>
      expect(api.createDeveloperWebhook.mock.calls[0]?.[0]).toEqual({
        url: "https://example.com/hooks",
        events: ["message.received", "contact.created"]
      })
    );
    expect(
      (await screen.findByLabelText("Signing secret")).getAttribute("value")
    ).toBe("whsec_abc");
    expect(
      screen.getByText(
        "Copy the signing secret now. For your safety we won't show it again."
      )
    ).toBeTruthy();
  });

  it("shows the last result, the events in plain words, and a test's answer", async () => {
    api.listDeveloperWebhooks.mockResolvedValue(
      listReply([
        hook({
          lastFailureAt: "2026-12-14T09:00:00Z",
          lastError: "Your server answered 500."
        })
      ])
    );
    api.testDeveloperWebhook.mockResolvedValue({
      status: "success",
      data: { ok: true, responseStatus: 200, error: null }
    });
    renderPage();
    expect(await screen.findByText("https://example.com/hooks")).toBeTruthy();
    expect(screen.getByText("A customer sent a message")).toBeTruthy();
    expect(screen.getByText(/Last delivery didn't arrive/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Send test" }));
    expect(await screen.findByText("Your server answered 200.")).toBeTruthy();
  });

  it("explains a webhook we turned off, and turns it back on", async () => {
    api.listDeveloperWebhooks.mockResolvedValue(
      listReply([hook({ status: "disabled" })])
    );
    api.updateDeveloperWebhook.mockResolvedValue({
      status: "success",
      data: { webhook: hook() }
    });
    renderPage();
    expect(
      await screen.findByText(/We turned this off after 50 deliveries/)
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Send test" }).hasAttribute("disabled")
    ).toBe(true);
    fireEvent.click(
      screen.getByRole("switch", { name: "Send events to example.com" })
    );
    await waitFor(() =>
      expect(api.updateDeveloperWebhook.mock.calls[0]?.[0]).toEqual({
        id: "w1",
        status: "active"
      })
    );
  });

  it("lists recent deliveries", async () => {
    api.listDeveloperWebhooks.mockResolvedValue(listReply([hook()]));
    api.listDeveloperWebhookDeliveries.mockResolvedValue({
      status: "success",
      data: {
        deliveries: [
          {
            id: "d1",
            event: "message.received",
            status: "failed",
            attempts: 5,
            responseStatus: 500,
            error: "Your server answered 500.",
            createdAt: "2026-12-14T09:00:00Z",
            deliveredAt: null
          }
        ]
      }
    });
    renderPage();
    fireEvent.click(
      await screen.findByRole("button", { name: "Recent deliveries" })
    );
    const dialog = await screen.findByRole("dialog");
    expect(
      await within(dialog).findByText("A customer sent a message")
    ).toBeTruthy();
    expect(within(dialog).getByText("Failed")).toBeTruthy();
    expect(
      within(dialog).getByText("Your server answered 500. · 5 tries")
    ).toBeTruthy();
  });
  it("lists connected apps' webhooks apart, without counting them towards 5", async () => {
    const own = [1, 2, 3, 4].map((n) =>
      hook({ id: `s${n}`, url: `https://example.com/own-${n}` })
    );
    api.listDeveloperWebhooks.mockResolvedValue(
      listReply([
        hook({
          id: "a1",
          url: "https://hooks.zapier.test/1",
          source: "api",
          label: "Zapier"
        }),
        ...own,
        hook({
          id: "a2",
          url: "https://hooks.other.test/2",
          source: "api",
          label: null
        }),
        hook({ id: "a3", url: "https://hooks.make.test/3", source: "api" })
      ])
    );
    renderPage();
    expect(await screen.findByText("Added by Zapier")).toBeTruthy();
    expect(screen.getAllByText("Added by a connected app")).toHaveLength(2);
    // 4 made in Settings (older servers send no source): one more fits.
    expect(screen.getByRole("button", { name: "Add webhook" })).toBeTruthy();
    // Settings' own first, then the "Connected apps" group.
    const order = screen
      .getAllByText(/^https:\/\//)
      .map((node) => node.textContent);
    expect(order.slice(0, 4)).toEqual(own.map((item) => item.url));
    const heading = screen.getByText("Connected apps");
    expect(
      heading.compareDocumentPosition(
        screen.getByText("https://hooks.zapier.test/1")
      ) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    // Their menu has no Edit or new secret: the app manages those.
    const trigger = screen.getByRole("button", {
      name: "More for hooks.zapier.test"
    });
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
    expect(
      await screen.findByRole("menuitem", { name: "Delete" })
    ).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: "Edit" })).toBeNull();
  });

  it("stops adding at 5 made in Settings", async () => {
    api.listDeveloperWebhooks.mockResolvedValue(
      listReply(
        [1, 2, 3, 4, 5].map((n) =>
          hook({ id: `s${n}`, url: `https://example.com/own-${n}` })
        )
      )
    );
    renderPage();
    expect(await screen.findByText("https://example.com/own-1")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add webhook" })).toBeNull();
    expect(screen.getByText(/You can have up to 5 webhooks/)).toBeTruthy();
  });
});
