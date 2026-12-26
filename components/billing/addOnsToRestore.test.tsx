import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// After Resume: offer back the Store add-on and contact packs the cancel
// stopped.

const api = vi.hoisted(() => ({
  dismissAddOnsToRestore: vi.fn(),
  getStoreAddonOffer: vi.fn(),
  startStoreAddon: vi.fn(),
  cancelStoreAddon: vi.fn(),
  syncStoreAddon: vi.fn()
}));
const membership = vi.hoisted(() => ({ isOwner: true, isLoading: false }));
vi.mock("@/client-api/functions/organizations", () => api);
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => membership
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() }
}));

const { AddOnsToRestore } = await import(
  "@/components/billing/AddOnsToRestore"
);
const { useContactPacksPicker } = await import("@/hooks/useContactPacks");
const { useOrganizationStore } = await import("@/stores/organizationStore");

const setRestore = (addOnsToRestore: object | null, extra: object = {}) =>
  useOrganizationStore.setState({
    activeOrganization: {
      _id: "org-1",
      name: "Linen House",
      planTier: "pro",
      subscriptionStatus: "active",
      billingProvider: "razorpay",
      addOnsToRestore,
      ...extra
    }
  } as never);

const renderCard = () =>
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
      <AddOnsToRestore />
    </QueryClientProvider>
  );

const stoppedAt = "2026-12-20T10:00:00Z";

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  api.getStoreAddonOffer.mockResolvedValue({
    data: {
      canBuy: true,
      message: null,
      needsBillingProfile: false,
      startsAt: "2027-01-05T00:00:00Z",
      todayPaise: 0,
      monthlyPaise: 49900,
      withPlan: true,
      summary: "Nothing today, then ₹499 a month with your plan from 5 Jan."
    }
  });
  membership.isOwner = true;
  useContactPacksPicker.setState({ isOpen: false, add: null });
});
afterEach(cleanup);

describe("adding back what cancelling stopped", () => {
  it("offers both, with the Store add-on's price line", async () => {
    setRestore({ storeAddon: true, contactPacks: 2, stoppedAt });
    renderCard();
    expect(
      screen.getByText(
        "Your Store add-on and 2 contact packs stopped when you cancelled. Add them back?"
      )
    ).toBeTruthy();
    expect(
      await screen.findByText(
        "Nothing today, then ₹499 a month with your plan from 5 Jan."
      )
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Add Store add-on" })
    ).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: "Add 2 contact packs" })
    );
    expect(useContactPacksPicker.getState()).toMatchObject({
      isOpen: true,
      add: 2
    });
  });

  it("words it for one thing", () => {
    setRestore({ storeAddon: false, contactPacks: 1, stoppedAt });
    renderCard();
    expect(
      screen.getByText(
        "Your contact pack stopped when you cancelled. Add it back?"
      )
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Add contact pack" })
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Add Store add-on" })
    ).toBeNull();
  });

  it("Not now hides it", async () => {
    api.dismissAddOnsToRestore.mockResolvedValue({
      status: "success",
      data: { addOnsToRestore: null }
    });
    setRestore({ storeAddon: true, contactPacks: 0, stoppedAt });
    renderCard();
    expect(
      screen.getByText(
        "Your Store add-on stopped when you cancelled. Add it back?"
      )
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    await waitFor(() =>
      expect(screen.queryByText(/stopped when you cancelled/)).toBeNull()
    );
    expect(api.dismissAddOnsToRestore).toHaveBeenCalledTimes(1);
    expect(
      useOrganizationStore.getState().activeOrganization?.addOnsToRestore
    ).toBeNull();
  });

  it("isn't shown to anyone but the owner, on Shopify, or with nothing to add", () => {
    membership.isOwner = false;
    setRestore({ storeAddon: true, contactPacks: 2, stoppedAt });
    const { container, unmount } = renderCard();
    expect(container.textContent).toBe("");
    unmount();

    membership.isOwner = true;
    setRestore(
      { storeAddon: true, contactPacks: 2, stoppedAt },
      { billingProvider: "shopify" }
    );
    const shopify = renderCard();
    expect(shopify.container.textContent).toBe("");
    shopify.unmount();

    setRestore(null);
    expect(renderCard().container.textContent).toBe("");
  });
});
