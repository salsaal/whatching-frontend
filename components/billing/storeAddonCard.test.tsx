import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { RazorpayCheckoutOptions } from "@/lib/razorpayCheckout";
import type { OrganizationStoreAccess } from "@/stores/organizationStore";

const startStoreAddon = vi.fn();
const cancelStoreAddon = vi.fn();
const syncStoreAddon = vi.fn();
const getStoreAddonOffer = vi.fn();
vi.mock("@/client-api/functions/organizations", () => ({
  startStoreAddon: () => startStoreAddon(),
  cancelStoreAddon: () => cancelStoreAddon(),
  syncStoreAddon: () => syncStoreAddon(),
  getStoreAddonOffer: () => getStoreAddonOffer()
}));
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({ isOwner: true, isLoading: false })
}));

const { StoreAddonCard } = await import("@/components/billing/StoreAddonCard");
const { useOrganizationStore } = await import("@/stores/organizationStore");

let checkout: RazorpayCheckoutOptions | null = null;
const later = new Date(Date.now() + 18 * 86_400_000).toISOString();

const setAccess = (
  addon: Partial<OrganizationStoreAccess["addon"]> = {},
  extra: Partial<OrganizationStoreAccess> = {}
) =>
  useOrganizationStore.setState({
    activeOrganization: {
      _id: "org-1",
      name: "Asha's Shop",
      planTier: "basic",
      storeAccess: {
        available: false,
        reason: null,
        priceMonthly: 499,
        priceIncludesGst: true,
        gstPercent: 18,
        ...extra,
        addon: {
          status: "none",
          paidThrough: null,
          cancelAtPeriodEnd: false,
          startsAt: null,
          checkoutUrl: null,
          graceUntil: null,
          grantedUntil: null,
          ...addon
        }
      }
    }
  } as never);

const renderRow = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <StoreAddonCard />
    </QueryClientProvider>
  );

beforeEach(() => {
  [
    startStoreAddon,
    cancelStoreAddon,
    syncStoreAddon,
    getStoreAddonOffer
  ].forEach((mock) => mock.mockReset());
  checkout = null;
  window.Razorpay = class {
    constructor(options: RazorpayCheckoutOptions) {
      checkout = options;
    }
    open() {}
  } as never;
});
afterEach(() => {
  cleanup();
  delete window.Razorpay;
});

describe("the Store add-on row on Plan & billing", () => {
  it("sends buying from nothing to the Store page", () => {
    setAccess();
    renderRow();
    expect(screen.getByText("Off. ₹499/month incl. GST.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Add" }).getAttribute("href")).toBe(
      "/store"
    );
    expect(getStoreAddonOffer).not.toHaveBeenCalled();
  });

  it("finishes an unpaid payment here, then checks it", async () => {
    setAccess({ status: "pending", checkoutUrl: "https://rzp.io/i/abc" });
    startStoreAddon.mockResolvedValue({
      message: "₹299.40 today…",
      data: { subscriptionId: "sub_1", key: "rzp_test", paymentUrl: null }
    });
    syncStoreAddon.mockResolvedValue({ data: { organization: {} } });
    renderRow();
    fireEvent.click(screen.getByRole("button", { name: "Finish payment" }));
    await waitFor(() => expect(checkout).not.toBe(null));
    expect(checkout?.subscription_id).toBe("sub_1");
    checkout?.handler?.({});
    await waitFor(() => expect(syncStoreAddon).toHaveBeenCalled());
  });

  it("renews with the plan and asks before cancelling", async () => {
    setAccess(
      { status: "authenticated", startsAt: later, startsWithPlan: true },
      { reason: "addon", available: true }
    );
    cancelStoreAddon.mockResolvedValue({ message: "It won't renew." });
    renderRow();
    expect(screen.getByText(/₹499 · renews with your plan on/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(
      await screen.findByText(
        /Your store keeps working until .*; it won't renew./
      )
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel add-on" }));
    await waitFor(() => expect(cancelStoreAddon).toHaveBeenCalled());
  });

  it("shows the server's words when paying again fails", async () => {
    setAccess(
      { status: "past_due", graceUntil: later },
      { reason: "addon", available: true }
    );
    startStoreAddon.mockRejectedValue({
      response: {
        status: 503,
        data: {
          message:
            "The Store add-on isn’t available yet. Please contact support."
        }
      }
    });
    renderRow();
    fireEvent.click(screen.getByRole("button", { name: "Pay now" }));
    expect(
      await screen.findByText(
        "The Store add-on isn’t available yet. Please contact support."
      )
    ).toBeTruthy();
  });

  it("has no button when the plan includes the store", () => {
    setAccess({}, { reason: "plan", available: true });
    renderRow();
    expect(screen.getByText("Included in your plan.")).toBeTruthy();
    expect(screen.queryByRole("button")).toBe(null);
    expect(screen.queryByRole("link")).toBe(null);
  });
});
