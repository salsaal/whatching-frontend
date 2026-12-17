import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ContactPackOffer } from "@/client-api/types/organizations.type";

const getContactPackOffer = vi.fn();
const startContactPacks = vi.fn();
const removeContactPacks = vi.fn();
const syncContactPacks = vi.fn();
const getContactLimit = vi.fn();
vi.mock("@/client-api/functions/organizations", () => ({
  getContactPackOffer: (quantity?: number) => getContactPackOffer(quantity),
  startContactPacks: (quantity: number) => startContactPacks(quantity),
  removeContactPacks: () => removeContactPacks(),
  syncContactPacks: () => syncContactPacks()
}));
vi.mock("@/client-api/functions/subscribers", () => ({
  getContactLimit: () => getContactLimit(),
  bulkContactAction: vi.fn()
}));
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({ isOwner: true, isLoading: false })
}));
const invoiceDetails = vi.hoisted(() => ({ open: false }));
vi.mock("@/components/billing/InvoiceDetails", () => ({
  InvoiceDetailsDialog: ({ open }: { open: boolean }) => {
    invoiceDetails.open = open;
    return open ? <div>Invoice details</div> : null;
  }
}));

const { ContactPacksDialog, ContactPacksRow } = await import(
  "@/components/billing/ContactPacks"
);
const { useOrganizationStore } = await import("@/stores/organizationStore");
const { useContactPacksPicker } = await import("@/hooks/useContactPacks");

const offer = (
  overrides: Partial<ContactPackOffer> = {}
): ContactPackOffer => ({
  packSize: 5000,
  priceLabel: "₹499/month incl. GST",
  pricePaise: 49900,
  max: 2,
  inForce: 0,
  renewing: 0,
  renewsAt: "2027-01-09T06:00:00.000Z",
  endsAt: null,
  pendingCheckout: null,
  granted: null,
  canBuy: true,
  message: null,
  needsBillingProfile: false,
  ...overrides
});

const offerReply = (
  base: Partial<ContactPackOffer>,
  summaries: Record<number, string> = {}
) =>
  getContactPackOffer.mockImplementation((quantity?: number) =>
    Promise.resolve({
      status: "success",
      data: {
        ...offer(base),
        ...(typeof quantity === "number" && summaries[quantity]
          ? {
              quote: {
                quantity,
                currentPacks: base.inForce || 0,
                todayPaise: 0,
                monthlyPaise: quantity * 49900,
                startsAt: "2027-01-09T06:00:00.000Z",
                summary: summaries[quantity]
              }
            }
          : {})
      }
    })
  );

const renderBilling = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ContactPacksRow />
      <ContactPacksDialog />
    </QueryClientProvider>
  );

beforeEach(() => {
  [
    getContactPackOffer,
    startContactPacks,
    removeContactPacks,
    syncContactPacks,
    getContactLimit
  ].forEach((mock) => mock.mockReset());
  invoiceDetails.open = false;
  useContactPacksPicker.setState({ isOpen: false });
  useOrganizationStore.setState({
    activeOrganization: { _id: "org-1", name: "Linen House", planTier: "basic" }
  } as never);
  getContactLimit.mockResolvedValue({
    data: {
      contactLimit: {
        limit: 20000,
        counted: 18000,
        roomLeft: 2000,
        over: 0,
        setAside: 0,
        setAsideReady: 0,
        setAsideWaitDays: 15,
        lists: { make_room: 0, offers_off: 0, not_on_whatsapp: 0, inactive: 0 },
        state: "near",
        overSince: null,
        stopsAt: null
      }
    }
  });
});
afterEach(cleanup);

describe("contact packs on Plan & billing", () => {
  it("adds packs: picks how many, shows the cost, then the payment page", async () => {
    offerReply(
      {},
      {
        1: "₹249.50 today for the added packs until your plan renews on 9 Jan 2027, then ₹499 a month with your plan.",
        2: "₹499 today for the added packs until your plan renews on 9 Jan 2027, then ₹998 a month with your plan."
      }
    );
    startContactPacks.mockResolvedValue({
      status: "success",
      data: {
        reused: false,
        paymentUrl: "https://pay.example/abc",
        quantity: 2,
        summary: "…",
        key: "key"
      }
    });
    syncContactPacks.mockResolvedValue({
      status: "success",
      data: { contactPacks: null, organization: { _id: "org-1" } }
    });
    renderBilling();
    expect(
      await screen.findByText(
        "+5,000 contacts in your sending list, ₹499/month incl. GST."
      )
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add contacts" }));

    const dialog = await screen.findByRole("dialog");
    expect(
      await within(dialog).findByText(/₹249.50 today for the added packs/)
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "2" }));
    expect(
      within(dialog).getByText(/\+10,000 contacts · ₹998\/month/)
    ).toBeTruthy();
    expect(
      await within(dialog).findByText(/₹499 today for the added packs/)
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(startContactPacks).toHaveBeenCalledWith(2));

    const link = await within(dialog).findByRole("link", {
      name: /Open the payment page/
    });
    expect(link.getAttribute("href")).toBe("https://pay.example/abc");
    // Paid: nothing left to pay, so it closes.
    getContactPackOffer.mockResolvedValue({
      status: "success",
      data: offer({ inForce: 2, renewing: 2 })
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "I've paid" }));
    await waitFor(() => expect(syncContactPacks).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("hides contact packs for a workspace linked to Shopify", async () => {
    useOrganizationStore.setState({
      activeOrganization: {
        _id: "org-1",
        name: "Linen House",
        planTier: "basic",
        billingProvider: "shopify"
      }
    } as never);
    offerReply({}, { 1: "₹249.50 today…" });
    renderBilling();
    await waitFor(() => expect(getContactPackOffer).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: "Add contacts" })).toBe(null);
  });

  it("asks for invoice details first when they're missing", async () => {
    offerReply({ needsBillingProfile: true }, { 1: "₹249.50 today…" });
    renderBilling();
    fireEvent.click(
      await screen.findByRole("button", { name: "Add contacts" })
    );
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("₹249.50 today…");
    fireEvent.click(within(dialog).getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Invoice details")).toBeTruthy();
    expect(startContactPacks).not.toHaveBeenCalled();
  });

  it("shows the packs there are, and warns before removing them", async () => {
    offerReply({ inForce: 2, renewing: 2 });
    removeContactPacks.mockResolvedValue({
      status: "success",
      message:
        "Your contact packs won't renew. They keep working until 9 Jan 2027.",
      data: { contactPacks: null }
    });
    renderBilling();
    expect(
      await screen.findByText(
        "2 contact packs · +10,000 contacts · ₹998/month · renews with your plan"
      )
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Change" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    const alert = await screen.findByRole("alertdialog");
    expect(
      await within(alert).findByText(
        "Your sending list has 18,000 contacts; after this it includes 10,000. You'll have 7 days to set aside 8,000."
      )
    ).toBeTruthy();
    fireEvent.click(
      within(alert).getByRole("button", { name: "Remove packs" })
    );
    await waitFor(() => expect(removeContactPacks).toHaveBeenCalled());
  });

  it("says why when they can't be added", async () => {
    offerReply({
      canBuy: false,
      message:
        "Contact packs can be added once your plan starts. Your free trial already has 25,000 contacts."
    });
    renderBilling();
    expect(await screen.findByText(/once your plan starts/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add contacts" })).toBeNull();
  });

  it("isn't shown on a plan without packs", async () => {
    offerReply({
      max: 0,
      canBuy: false,
      message: "Your plan already has a bigger sending list."
    });
    const { container } = renderBilling();
    await waitFor(() => expect(getContactPackOffer).toHaveBeenCalled());
    expect(container.querySelector("#contact-packs")).toBeNull();
  });
});
