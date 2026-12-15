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

const routerPush = vi.hoisted(() => vi.fn());
vi.mock("next/router", () => ({
  useRouter: () => ({
    pathname: "/contacts",
    query: {},
    push: routerPush,
    replace: vi.fn()
  })
}));
const dripsApi = vi.hoisted(() => ({
  listDrips: vi.fn(),
  previewDripAudience: vi.fn(),
  addDripContacts: vi.fn(),
  startDrip: vi.fn()
}));
vi.mock("@/client-api/functions/drips", () => dripsApi);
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
const numberContext = vi.hoisted(() => ({
  numbers: [] as Array<{ coexistenceEnabled?: boolean }>
}));
vi.mock("@/components/whatsapp/WhatsAppNumberSwitcher", () => ({
  useWhatsAppNumberContext: () => numberContext
}));
vi.mock("@/client-api/functions/chat", () => ({
  getConversations: () =>
    Promise.resolve({ data: { conversations: [] }, pagination: { total: 0 } })
}));
vi.mock("@/client-api/functions/campaigns", () => ({
  getSubscriberCampaignTouches: () =>
    Promise.resolve({ data: { campaignSources: [], touches: [] } }),
  listCampaigns: () => Promise.resolve({ data: { campaigns: [] } })
}));
vi.mock("@/client-api/functions/broadcasts", () => ({
  getAllBroadcasts: () => Promise.resolve({ data: { broadcasts: [] } })
}));

const api = {
  getContactLimit: vi.fn(),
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
  updateSubscriberBroadcastEligibility: vi.fn(),
  getContactLimit: () => api.getContactLimit(),
  getSubscriberById: () => new Promise(() => undefined),
  getTagEffects: () =>
    Promise.resolve({ status: "success", data: { tags: {} } })
}));

const { default: ContactsPage } = await import("@/pages/contacts");
const { useOrganizationStore } = await import("@/stores/organizationStore");
const { useAuthStore } = await import("@/stores/authStore");
const { useContactPacksPicker } = await import("@/hooks/useContactPacks");
const { useAudienceHandoffStore } = await import(
  "@/stores/audienceHandoffStore"
);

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
  numberContext.numbers = [];
  api.getContactLimit.mockResolvedValue({
    data: {
      contactLimit: {
        limit: 10000,
        counted: 2310,
        roomLeft: 7690,
        over: 0,
        setAside: 40,
        setAsideReady: 40,
        setAsideWaitDays: 15,
        lists: {
          make_room: 0,
          offers_off: 3,
          not_on_whatsapp: 5,
          inactive: 12
        },
        state: "ok",
        overSince: null,
        stopsAt: null
      }
    }
  });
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
  it("shows every contact the server finds, and the sending list line", async () => {
    api.getAllSubscribers.mockResolvedValue(
      listReply([person("1", { firstName: "Emma", lastName: "Brown" })])
    );
    renderPage();
    expect(await screen.findAllByText("Emma Brown")).toBeTruthy();
    // Under 80%: plain words, no bar, no Make room.
    expect(
      await screen.findByText(/2,310 of 10,000 in your sending list/)
    ).toBeTruthy();
    expect(screen.queryByRole("meter")).toBeNull();
    expect(screen.queryByRole("button", { name: "Make room" })).toBeNull();
    // Nobody on the list stopped offers: no extra line.
    expect(screen.queryByText(/updates only, not offers/)).toBeNull();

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

  it("says how many on the sending list get updates only", async () => {
    const reply = listReply([person("1", { firstName: "Emma" })]);
    api.getAllSubscribers.mockResolvedValue({
      ...reply,
      data: {
        ...reply.data,
        summary: { ...reply.data.summary, broadcastEligibleOffersStopped: 12 }
      }
    });
    renderPage();
    expect(
      await screen.findByText("12 of them get updates only, not offers.")
    ).toBeTruthy();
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
        // The Contacts tab, never the set-aside ones.
        filter: { broadcastEligibilityMode: "auto" },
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

  it("filters from the Filter panel and shows what's on as chips", async () => {
    api.getAllSubscribers.mockResolvedValue(listReply([person("1")]));
    renderPage();
    await screen.findAllByText(/447700900101|7700 900101/);
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    const panel = await screen.findByRole("dialog");
    // Sections start closed, saying what they're set to.
    fireEvent.click(within(panel).getByRole("button", { name: /Activity/ }));
    fireEvent.click(
      within(panel).getByRole("radio", { name: "Never messaged" })
    );
    await waitFor(() =>
      expect(api.getAllSubscribers).toHaveBeenLastCalledWith(
        expect.objectContaining({ activity: "never" })
      )
    );
    fireEvent.click(
      within(panel).getByRole("button", { name: /^(Show \d|Done$)/ })
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("button", { name: "Filter, 1 on" })).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Remove Never messaged" })
    );
    await waitFor(() =>
      expect(api.getAllSubscribers).toHaveBeenLastCalledWith(
        expect.not.objectContaining({ activity: "never" })
      )
    );
  });

  it("offers Use these once a filter is on and nothing is typed", async () => {
    api.getAllSubscribers.mockResolvedValue(listReply([person("1")], 1234));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /^VIP/ }));
    const useThese = await screen.findByRole("button", {
      name: "Use these 1,234"
    });
    // Search text isn't part of an audience: the menu waits for it to go.
    fireEvent.change(screen.getByRole("textbox", { name: "Search contacts" }), {
      target: { value: "Asha" }
    });
    expect(screen.queryByRole("button", { name: /^Use these/ })).toBeNull();
    fireEvent.change(screen.getByRole("textbox", { name: "Search contacts" }), {
      target: { value: "" }
    });
    fireEvent.keyDown(
      await screen.findByRole("button", { name: "Use these 1,234" }),
      { key: "Enter" }
    );
    expect(useThese).toBeTruthy();
    expect(
      (await screen.findAllByRole("menuitem")).map((item) => item.textContent)
    ).toEqual(["Send a broadcast", "Add to a drip", "Export as a file"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Send a broadcast" }));
    expect(useAudienceHandoffStore.getState().filter).toEqual({
      tagsAll: ["VIP"]
    });
    expect(routerPush).toHaveBeenCalledWith("/broadcasts?new=1&from=contacts");
  });

  it("adds the filtered people to a drip, through its Add people", async () => {
    api.getAllSubscribers.mockResolvedValue(listReply([person("1")], 40));
    dripsApi.listDrips.mockResolvedValue({
      drips: [
        { id: "d1", name: "Welcome", status: "active", state: "running" },
        { id: "d2", name: "Old one", status: "archived", state: "ended" }
      ],
      defaults: null
    });
    dripsApi.previewDripAudience.mockResolvedValue({
      matched: 40,
      willJoin: 38,
      stoppedOffers: 0,
      usNumbers: 0,
      cantMessage: 2,
      warnings: []
    });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /^VIP/ }));
    fireEvent.keyDown(
      await screen.findByRole("button", { name: "Use these 40" }),
      { key: "Enter" }
    );
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Add to a drip" })
    );
    // Only drips that can take people now.
    fireEvent.click(await screen.findByRole("button", { name: /Welcome/ }));
    expect(screen.queryByText("Old one")).toBeNull();
    expect(await screen.findByText("Add people to this drip")).toBeTruthy();
    await waitFor(() =>
      expect(dripsApi.previewDripAudience).toHaveBeenCalledWith({
        dripId: "d1",
        audience: { mode: "filter", filter: { tagsAll: ["VIP"] } }
      })
    );
    expect(
      within(screen.getByRole("dialog")).getByText("Has VIP")
    ).toBeTruthy();
  });

  it("asks for a plan before adding contacts", async () => {
    // A plan that ended: the saved contacts are worth mentioning.
    useOrganizationStore.setState({
      activeOrganization: {
        _id: "org",
        name: "Linen House",
        planTier: "none",
        subscriptionStatus: "canceled",
        metaConfig: { status: "ready" }
      }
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

  it("says nothing about saved contacts for a workspace that never had a plan", async () => {
    useOrganizationStore.setState({
      activeOrganization: {
        _id: "org",
        name: "Linen House",
        planTier: "none",
        metaConfig: { status: "ready" }
      }
    } as never);
    api.getAllSubscribers.mockResolvedValue(listReply([person("1")]));
    renderPage();
    await screen.findAllByText(/447700900101|7700 900101/);
    expect(screen.queryByText(/saved contacts and chats are safe/)).toBeNull();
  });

  it("leaves the plan box to the WhatsApp banner while not connected", async () => {
    useOrganizationStore.setState({
      activeOrganization: { _id: "org", name: "Linen House", planTier: "none" }
    } as never);
    api.getAllSubscribers.mockResolvedValue(listReply([person("1")]));
    renderPage();
    await screen.findAllByText(/447700900101|7700 900101/);
    expect(screen.queryByText(/Choose a plan to add contacts\./)).toBeNull();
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
        broadcastEligibility: "all",
        broadcastEligibilityMode: "auto",
        sort: "recent"
      })
    );
  });

  it("stays on Preparing your file… until the download starts", async () => {
    api.getAllSubscribers.mockResolvedValue(listReply([person("1")], 1234));
    let finish: (value: unknown) => void = () => undefined;
    api.exportContacts.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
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
    const preparing = await screen.findByRole("menuitem", {
      name: /Preparing your file…/
    });
    expect(preparing.getAttribute("aria-disabled")).toBe("true");
    finish({ blob: new Blob(["x"]), filename: "c.csv", total: 1234 });
    await waitFor(() =>
      expect(screen.queryByText("Preparing your file…")).toBe(null)
    );
    expect(URL.createObjectURL).toHaveBeenCalled();
  });
});

describe("the contact limit on Contacts", () => {
  const over = {
    limit: 10000,
    counted: 10240,
    roomLeft: 0,
    over: 240,
    setAside: 2400,
    setAsideReady: 1200,
    setAsideWaitDays: 15,
    lists: {
      make_room: 240,
      offers_off: 31,
      not_on_whatsapp: 0,
      inactive: 1200
    },
    state: "over_warning",
    overSince: "2026-12-09T00:00:00.000Z",
    stopsAt: "2026-12-16T06:00:00.000Z"
  };

  it("hides the app-contacts note for good when closed", async () => {
    numberContext.numbers = [{ coexistenceEnabled: true }];
    useAuthStore.setState({ user: { _id: "user-1" } } as never);
    window.localStorage.removeItem(
      "whatching:dismissed-phone-contacts-note:user-1"
    );
    api.getAllSubscribers.mockResolvedValue(
      listReply([person("1", { firstName: "Emma", lastName: "Brown" })])
    );
    renderPage();
    expect(await screen.findByText(/come in by themselves/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Hide this note" }));
    expect(screen.queryByText(/come in by themselves/)).toBeNull();
    expect(
      window.localStorage.getItem(
        "whatching:dismissed-phone-contacts-note:user-1"
      )
    ).toBe("1");

    cleanup();
    renderPage();
    expect(await screen.findAllByText("Emma Brown")).toBeTruthy();
    expect(screen.queryByText(/come in by themselves/)).toBeNull();
    window.localStorage.removeItem(
      "whatching:dismissed-phone-contacts-note:user-1"
    );
    useAuthStore.setState({ user: null } as never);
  });

  it("shows set-aside contacts from the line's link, and goes back", async () => {
    api.getContactLimit.mockResolvedValue({ data: { contactLimit: over } });
    api.getAllSubscribers.mockResolvedValue(
      listReply([
        person("1", {
          firstName: "Emma",
          broadcastEligibilityMode: "excluded",
          setAside: {
            at: "2026-12-09T00:00:00.000Z",
            reason: "manual",
            canComeBackAt: "2099-12-24T00:00:00.000Z"
          }
        })
      ])
    );
    renderPage();
    expect(
      await screen.findByText(/10,240 of 10,000 in your sending list/)
    ).toBeTruthy();
    // Over: a bar, and Make room on the line.
    expect(
      screen.getByRole("meter", { name: "Sending list used" })
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Make room" })).toBeTruthy();
    expect(screen.queryByRole("tab")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "2,400 set aside" }));
    await waitFor(() =>
      expect(api.getAllSubscribers).toHaveBeenLastCalledWith(
        expect.objectContaining({ broadcastEligibilityMode: "excluded" })
      )
    );
    expect(
      screen.getByRole("heading", { name: "Set aside · 2,400" })
    ).toBeTruthy();
    expect(
      (await screen.findAllByText("Can come back from 24 Dec")).length
    ).toBeGreaterThan(0);
    // The line's count isn't a link while they're showing.
    expect(
      screen.queryByRole("button", { name: "2,400 set aside" })
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Back to contacts" }));
    await waitFor(() =>
      expect(api.getAllSubscribers).toHaveBeenLastCalledWith(
        expect.objectContaining({ broadcastEligibilityMode: "auto" })
      )
    );
    expect(screen.queryByRole("heading", { name: /Set aside/ })).toBeNull();
  });

  it("sets ticked contacts aside, after saying what it means", async () => {
    api.getAllSubscribers.mockResolvedValue(
      listReply([person("1", { firstName: "Emma" })])
    );
    api.bulkContactAction.mockResolvedValue({
      message: "Set aside 1 contact. You can bring it back from 24 Dec.",
      data: { matched: 1, changed: 1 }
    });
    renderPage();
    fireEvent.click(
      await screen.findByRole("checkbox", { name: "Select everyone shown" })
    );
    fireEvent.click(
      within(
        screen.getByRole("region", { name: "Selected contacts" })
      ).getByRole("button", { name: /Set aside/ })
    );
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Set aside 1 contact?")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Set aside" }));
    await waitFor(() =>
      expect(api.bulkContactAction).toHaveBeenCalledWith({
        action: "set_aside",
        subscriberIds: [person("1")._id]
      })
    );
  });

  it("offers contact packs next to Make room when they can be added", async () => {
    api.getContactLimit.mockResolvedValue({
      data: {
        contactLimit: {
          ...over,
          packs: {
            packSize: 5000,
            priceLabel: "₹499/month incl. GST",
            max: 2,
            inForce: 0,
            renewing: 0,
            canBuy: true,
            message: null
          }
        }
      }
    });
    api.getAllSubscribers.mockResolvedValue(listReply([person("1")]));
    useContactPacksPicker.setState({ isOpen: false });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Make room" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "Add 5,000 contacts (₹499/month)"
      })
    );
    expect(useContactPacksPicker.getState().isOpen).toBe(true);
    useContactPacksPicker.setState({ isOpen: false });
  });

  it("makes room with a ready-made list, confirming the count", async () => {
    api.getContactLimit.mockResolvedValue({ data: { contactLimit: over } });
    api.getAllSubscribers.mockResolvedValue(listReply([person("1")]));
    api.bulkContactAction.mockResolvedValue({
      message: "Set aside 31 contacts.",
      data: { matched: 31, changed: 31 }
    });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Make room" }));
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText("Set aside your 240 least active contacts")
    ).toBeTruthy();
    fireEvent.click(
      within(dialog).getByRole("radio", {
        name: "People who turned off offers or opted out (31)"
      })
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Next" }));
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Set aside 31" })
    );
    await waitFor(() =>
      expect(api.bulkContactAction).toHaveBeenCalledWith({
        action: "set_aside",
        list: "offers_off",
        expectedCount: 31
      })
    );
  });
});
