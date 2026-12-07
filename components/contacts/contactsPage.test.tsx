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

import type { Subscriber } from "@/client-api/types/subscribers.type";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
globalThis.IntersectionObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof IntersectionObserver;
Element.prototype.scrollIntoView ??= () => undefined;

vi.mock("next/router", () => ({
  useRouter: () => ({ pathname: "/contacts", query: {}, push: vi.fn() })
}));
vi.mock("@/layouts/AppLayout", () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>
}));
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({
    can: () => true,
    isOwner: true,
    isLoading: false,
    permissionSchema: null
  })
}));
vi.mock("@/hooks/usePlanPrompt", () => ({
  usePlanPrompt: () => ({ open: vi.fn(), label: (text: string) => text })
}));
vi.mock("@/components/whatsapp/WhatsAppNumberSwitcher", () => ({
  useWhatsAppNumberContext: () => ({ numbers: [] })
}));
vi.mock("@/client-api/functions/chat", () => ({
  getConversations: () =>
    Promise.resolve({ data: { conversations: [] }, pagination: { total: 0 } })
}));
vi.mock("@/client-api/functions/campaigns", () => ({
  getSubscriberCampaignTouches: () =>
    Promise.resolve({ data: { campaignSources: [], touches: [] } })
}));

const api = {
  getAllSubscribers: vi.fn(),
  getTags: vi.fn(),
  bulkContactAction: vi.fn(),
  exportContacts: vi.fn()
};
vi.mock("@/client-api/functions/subscribers", () => ({
  getAllSubscribers: (params: unknown) => api.getAllSubscribers(params),
  getTags: (options: unknown) => api.getTags(options),
  bulkContactAction: (payload: unknown) => api.bulkContactAction(payload),
  exportContacts: (params: unknown) => api.exportContacts(params),
  addSubscriberTags: vi.fn(),
  removeSubscriberTag: vi.fn(),
  createTag: vi.fn(),
  deleteTag: vi.fn(),
  updateTag: vi.fn(),
  updateSubscriber: vi.fn(),
  importSubscribers: vi.fn(),
  updateSubscriberBroadcastEligibility: vi.fn()
}));

const { default: ContactsPage } = await import("@/pages/contacts");
const { useOrganizationStore } = await import("@/stores/organizationStore");

const person = (id: string, extra: Partial<Subscriber> = {}): Subscriber =>
  ({
    _id: id,
    orgId: "org",
    tags: [],
    isOptedIn: true,
    phoneNumber: `+4477009001${id.padStart(2, "0")}`,
    broadcastEligibility: "eligible",
    broadcastEligibilityMode: "auto",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...extra
  }) as Subscriber;

const listReply = (contacts: Subscriber[], total = contacts.length) => ({
  status: "success",
  results: contacts.length,
  pagination: { page: 1, limit: 50, total, totalPages: Math.ceil(total / 50) },
  data: {
    subscribers: contacts,
    summary: {
      total: 300,
      whatsapp: 290,
      instagram: 10,
      optedIn: 280,
      optedOut: 20,
      both: 0,
      broadcastEligible: 250
    }
  }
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
      <ContactsPage />
    </QueryClientProvider>
  );

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  api.getTags.mockResolvedValue({
    data: {
      tags: [
        {
          id: "t1",
          name: "General",
          addedByWhatching: true,
          about: "Everyone gets this when they first message.",
          contactCount: 300
        },
        { id: "t2", name: "VIP", contactCount: 240 }
      ]
    }
  });
  useOrganizationStore.setState({
    activeOrganization: { _id: "org", name: "Linen House", planTier: "pro" }
  } as never);
});
afterEach(cleanup);

describe("the Contacts page", () => {
  it("shows every contact the server finds, and the header line", async () => {
    api.getAllSubscribers.mockResolvedValue(
      listReply([person("1", { firstName: "Emma", lastName: "Brown" })])
    );
    renderPage();
    expect(await screen.findAllByText("Emma Brown")).toBeTruthy();
    expect(screen.getByText("300 contacts · 250 get broadcasts")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Search contacts"), {
      target: { value: "Emma Brown" }
    });
    await waitFor(() =>
      expect(api.getAllSubscribers).toHaveBeenLastCalledWith(
        expect.objectContaining({ q: "Emma Brown" })
      )
    );
    // No second filter in the page: the server's match stays on screen.
    expect((await screen.findAllByText("Emma Brown")).length).toBeGreaterThan(
      0
    );
  });

  it("forgets ticked contacts when the search changes", async () => {
    api.getAllSubscribers.mockResolvedValue(
      listReply([
        person("1", { firstName: "Emma" }),
        person("2", { firstName: "Arjun" })
      ])
    );
    renderPage();
    const [box] = await screen.findAllByRole("checkbox", {
      name: "Select Emma"
    });
    fireEvent.click(box);
    expect(await screen.findByText("1 selected")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Search contacts"), {
      target: { value: "Arjun" }
    });
    await waitFor(() => expect(screen.queryByText("1 selected")).toBeNull());
  });

  it("deletes all matching contacts by filter, with the count it saw", async () => {
    api.getAllSubscribers.mockResolvedValue(
      listReply(
        [
          person("1", { firstName: "Emma" }),
          person("2", { firstName: "Arjun" })
        ],
        3066
      )
    );
    api.bulkContactAction.mockResolvedValue({
      message: "Deleted 3,066 contacts.",
      data: { matched: 3066, deleted: 3066 }
    });
    renderPage();
    fireEvent.click(
      await screen.findByRole("checkbox", { name: "Select everyone shown" })
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Select all 3,066 matching" })
    );
    expect(screen.getByText("All 3,066 matching selected")).toBeTruthy();

    fireEvent.click(
      within(
        screen.getByRole("region", { name: "Selected contacts" })
      ).getByRole("button", { name: /Delete/ })
    );
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Delete 3,066 contacts?")).toBeTruthy();
    expect(
      within(dialog).getByText(
        "Their chats go too. They're removed for good after 30 days."
      )
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() =>
      expect(api.bulkContactAction).toHaveBeenCalledWith({
        action: "delete",
        filter: {},
        expectedCount: 3066
      })
    );
  });

  it("marks Whatching's tags and leaves out their edit and delete", async () => {
    api.getAllSubscribers.mockResolvedValue(listReply([person("1")]));
    renderPage();
    expect(
      await screen.findByRole("button", { name: "Options for VIP" })
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Options for General" })
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "About General" }));
    expect(
      await screen.findByText("Everyone gets this when they first message.")
    ).toBeTruthy();
    // Counts on the chips.
    expect(screen.getByText("240")).toBeTruthy();
  });

  it("filters by every picked tag on the server", async () => {
    api.getAllSubscribers.mockResolvedValue(listReply([person("1")]));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /^VIP/ }));
    await waitFor(() =>
      expect(api.getAllSubscribers).toHaveBeenLastCalledWith(
        expect.objectContaining({ tags: ["VIP"] })
      )
    );
  });

  it("asks for a plan before adding contacts", async () => {
    useOrganizationStore.setState({
      activeOrganization: { _id: "org", name: "Linen House", planTier: "none" }
    } as never);
    api.getAllSubscribers.mockResolvedValue(listReply([person("1")]));
    renderPage();
    expect(
      await screen.findByText(
        "Choose a plan to add contacts. Your saved contacts and chats are safe."
      )
    ).toBeTruthy();
    // Locked, and says why.
    expect(
      screen
        .getByRole("button", { name: "Choose a plan to add contacts" })
        .getAttribute("aria-disabled")
    ).toBe("true");
  });

  it("exports what the list shows, made on the server", async () => {
    api.getAllSubscribers.mockResolvedValue(listReply([person("1")], 1234));
    api.exportContacts.mockResolvedValue({
      blob: new Blob(["x"]),
      filename: "contacts-2026-12-08.csv",
      total: 1234
    });
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
    renderPage();
    await screen.findAllByText(/447700900101|7700 900101/);
    fireEvent.keyDown(screen.getByRole("button", { name: "More" }), {
      key: "Enter"
    });
    fireEvent.click(
      await screen.findByRole("menuitem", { name: /Export 1,234 contacts/ })
    );
    await waitFor(() =>
      expect(api.exportContacts).toHaveBeenCalledWith({
        channel: "all",
        q: "",
        tags: [],
        broadcastEligibility: "all",
        sort: "recent"
      })
    );
  });
});
