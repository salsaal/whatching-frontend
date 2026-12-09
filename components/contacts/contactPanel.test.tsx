import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Subscriber } from "@/client-api/types/subscribers.type";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

vi.mock("@/client-api/functions/campaigns", () => ({
  getSubscriberCampaignTouches: () =>
    Promise.resolve({ data: { campaignSources: [], touches: [] } })
}));
vi.mock("@/client-api/functions/chat", () => ({
  getConversations: () => Promise.resolve({ data: { conversations: [] } })
}));
vi.mock("@/client-api/functions/subscribers", () => ({
  getSubscriberById: () => new Promise(() => undefined),
  updateSubscriber: vi.fn(),
  addSubscriberTags: vi.fn(),
  removeSubscriberTag: vi.fn(),
  updateSubscriberBroadcastEligibility: vi.fn(),
  getTagEffects: () => Promise.resolve({ data: { tags: {} } })
}));
vi.mock("@/client-api/functions/drips", () => ({
  listContactDrips: () => Promise.resolve([]),
  removeDripContact: vi.fn()
}));
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({ can: () => true, isOwnerOrAdmin: true })
}));
vi.mock("@/components/billing/PlansLink", () => ({
  PlansLink: () => null
}));

const { ContactPanel } = await import("@/components/contacts/ContactPanel");

afterEach(cleanup);

const contact = {
  _id: "s1",
  orgId: "org-1",
  firstName: "Asha",
  phoneNumber: "919800000000",
  isOptedIn: true,
  tags: ["VIP"],
  broadcastStatus: { state: "included", text: "Gets broadcasts and drips." },
  createdAt: "2026-12-03T10:00:00.000Z",
  updatedAt: ""
} as unknown as Subscriber;

describe("the contact panel", () => {
  it("edits from the pencil, deletes from the ⋯ menu, in the shared order", async () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ContactPanel
          contact={contact}
          open
          onOpenChange={vi.fn()}
          tags={[]}
          canManage
          onEdit={onEdit}
          onDelete={onDelete}
        />
      </QueryClientProvider>
    );
    fireEvent.click(screen.getByLabelText("Edit contact"));
    expect(onEdit).toHaveBeenCalledWith(contact);
    expect(screen.queryByText("Delete")).toBeNull();

    const headings = screen
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual([
      "Note",
      "Tags",
      "Broadcasts and drips",
      "Details"
    ]);
    expect(screen.getByText("Gets broadcasts and drips.")).toBeTruthy();
    expect(screen.getByText("Added")).toBeTruthy();
    expect(screen.getByText("3 Dec 2026")).toBeTruthy();

    fireEvent.pointerDown(screen.getByLabelText("More"), {
      button: 0,
      ctrlKey: false
    });
    await waitFor(() =>
      expect(screen.getByText("Delete contact")).toBeTruthy()
    );
    // Set aside lives here now, with its one-line hint.
    expect(screen.getByText("Set aside")).toBeTruthy();
    expect(
      screen.getByText("Stops broadcasts and drips. Keeps the chat.")
    ).toBeTruthy();
    fireEvent.click(screen.getByText("Delete contact"));
    expect(onDelete).toHaveBeenCalledWith(contact);
  });
});
