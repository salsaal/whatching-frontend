import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/router", () => ({
  useRouter: () => ({ push: vi.fn(), pathname: "/plans" })
}));
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({ isOwner: true, isLoading: false })
}));

const { PlansLink } = await import("@/components/billing/PlansLink");
const { PaymentFailedNotice } = await import(
  "@/components/billing/PaymentFailedNotice"
);
const { useOrganizationStore } = await import("@/stores/organizationStore");

const setOrganization = (extra: object) =>
  useOrganizationStore.setState({
    activeOrganization: {
      _id: "org-1",
      name: "Asha's Shop",
      planTier: "basic",
      effectivePlanTier: "basic",
      subscriptionStatus: "active",
      ...extra
    }
  } as never);

const shopifyBilled = {
  billingProvider: "shopify",
  shopifyBilling: {
    shopDomain: "asha-store.myshopify.com",
    status: "ACTIVE",
    currentPeriodEnd: "2026-12-28T10:00:00Z"
  }
};

beforeEach(() => {
  setOrganization({});
  vi.stubEnv("NEXT_PUBLIC_SHOPIFY_API_KEY", "testclientid");
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("a workspace Shopify bills", () => {
  it("sends a free workspace linked to Shopify to choose its plan there", () => {
    // Free from Whatching: nothing is billed, so not "Manage in Shopify".
    setOrganization({
      billingProvider: "shopify",
      planTier: "pro",
      shopifyBilling: { shopDomain: "asha-store.myshopify.com", status: null },
      complimentaryPlan: {
        tier: "pro",
        until: new Date(Date.now() + 200 * 86_400_000).toISOString()
      }
    });
    render(<PlansLink>View plans</PlansLink>);
    expect(
      screen
        .getByRole("link", { name: "Choose a plan in Shopify" })
        .getAttribute("href")
    ).toBe("https://admin.shopify.com/store/asha-store/apps/testclientid");
  });

  it("is sent to Shopify by plan prompts, others to the Plans page", () => {
    render(<PlansLink>View plans</PlansLink>);
    expect(
      screen.getByRole("link", { name: "View plans" }).getAttribute("href")
    ).toBe("/plans");
    cleanup();

    setOrganization(shopifyBilled);
    render(<PlansLink>View plans</PlansLink>);
    expect(
      screen
        .getByRole("link", { name: "Manage in Shopify" })
        .getAttribute("href")
    ).toBe("https://admin.shopify.com/store/asha-store/apps/testclientid");
  });

  it("reads Shopify's unpaid bill, not our retry", () => {
    setOrganization({
      ...shopifyBilled,
      subscriptionStatus: "past_due",
      paymentGraceUntil: new Date(Date.now() + 2 * 86_400_000).toISOString(),
      shopifyBilling: { ...shopifyBilled.shopifyBilling, status: "FROZEN" }
    });
    render(<PaymentFailedNotice variant="card" />);
    expect(
      screen.getByText(/Your Shopify bill is unpaid, so Shopify has paused/)
    ).toBeTruthy();
    expect(screen.queryByText(/Razorpay/)).toBe(null);
    expect(
      screen.getByRole("button", { name: "Manage in Shopify" })
    ).toBeTruthy();
  });
});
