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
vi.mock("@/client-api/functions/organizations", () => ({
  startStoreAddon: () => startStoreAddon(),
  cancelStoreAddon: () => cancelStoreAddon(),
  syncStoreAddon: () => syncStoreAddon()
}));

const { StoreAddonCard } = await import("@/components/billing/StoreAddonCard");
const { useOrganizationStore } = await import("@/stores/organizationStore");

let checkout: RazorpayCheckoutOptions | null = null;

const setAccess = (addon: Partial<OrganizationStoreAccess["addon"]> = {}) =>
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

const renderCard = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <StoreAddonCard />
    </QueryClientProvider>
  );

beforeEach(() => {
  startStoreAddon.mockReset();
  cancelStoreAddon.mockReset();
  syncStoreAddon.mockReset();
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

describe("the Store add-on card", () => {
  it("adds the add-on through Razorpay Checkout, then syncs", async () => {
    setAccess();
    startStoreAddon.mockResolvedValue({
      status: "success",
      data: {
        subscriptionId: "sub_1",
        key: "rzp_test_key",
        paymentUrl: "https://rzp.io/i/abc",
        startsAt: null,
        reused: false
      }
    });
    syncStoreAddon.mockResolvedValue({
      status: "success",
      data: { storeAddon: {}, organization: { _id: "org-1" } }
    });
    renderCard();

    expect(screen.getByText("Off.")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Add Store add-on, ₹499/month incl. GST"
      })
    );
    await waitFor(() => expect(checkout).not.toBe(null));
    expect(checkout).toMatchObject({
      key: "rzp_test_key",
      subscription_id: "sub_1",
      description: "Whatching Store add-on"
    });

    checkout?.handler?.({ razorpay_subscription_id: "sub_1" });
    await waitFor(() => expect(syncStoreAddon).toHaveBeenCalled());
  });

  it("asks before cancelling", async () => {
    setAccess({ status: "active", paidThrough: "2026-12-28T10:00:00Z" });
    cancelStoreAddon.mockResolvedValue({
      status: "success",
      message: "The Store add-on won’t renew.",
      data: { storeAddon: {} }
    });
    renderCard();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(
      await screen.findByText(
        "Your store keeps working until 28 Dec 2026; it won't renew."
      )
    ).toBeTruthy();
    expect(cancelStoreAddon).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel add-on" }));
    await waitFor(() => expect(cancelStoreAddon).toHaveBeenCalled());
  });

  it("shows the API message, with a link when the billing profile is missing", async () => {
    setAccess();
    startStoreAddon.mockRejectedValue({
      response: {
        status: 400,
        data: {
          message:
            "Complete your India billing profile first so we can issue GST invoices."
        }
      }
    });
    renderCard();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Add Store add-on, ₹499/month incl. GST"
      })
    );
    expect(
      await screen.findByText(/Complete your India billing profile first/)
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Go to billing profile" })
        .getAttribute("href")
    ).toBe("#billing-profile");
    expect(checkout).toBe(null);
  });

  it("shows the 503 when the add-on can't be bought right now", async () => {
    setAccess();
    startStoreAddon.mockRejectedValue({
      response: {
        status: 503,
        data: {
          message:
            "The Store add-on isn’t available right now. Please contact support."
        }
      }
    });
    renderCard();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Add Store add-on, ₹499/month incl. GST"
      })
    );
    expect(
      await screen.findByText(
        "The Store add-on isn’t available right now. Please contact support."
      )
    ).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Go to billing profile" })).toBe(
      null
    );
    expect(checkout).toBe(null);
  });

  it("has no buttons when the plan includes the store", () => {
    setAccess();
    useOrganizationStore.setState(
      (state) =>
        ({
          activeOrganization: {
            ...state.activeOrganization,
            storeAccess: {
              ...state.activeOrganization!.storeAccess!,
              reason: "plan",
              available: true
            }
          }
        }) as never
    );
    renderCard();
    expect(screen.getByText("Included in your plan.")).toBeTruthy();
    expect(screen.queryByRole("button")).toBe(null);
  });
});
