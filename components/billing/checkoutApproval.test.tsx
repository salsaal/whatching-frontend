import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BillingPlan } from "@/client-api/types/organizations.type";

// Razorpay can't change most plans in place (UPI, bank autopay, cards), so
// a change goes through approving a new autopay, which takes a refundable
// ₹5; so does an autopay that starts later (subscribing during a trial).

const router = vi.hoisted(() => ({
  isReady: true,
  query: {} as Record<string, string>,
  push: vi.fn()
}));
const api = vi.hoisted(() => ({
  purchaseSubscription: vi.fn(),
  changeSubscriptionPlan: vi.fn()
}));
const toasts = vi.hoisted(() => ({
  info: vi.fn(),
  success: vi.fn(),
  error: vi.fn()
}));
const razorpay = vi.hoisted(() => ({
  options: [] as Array<Record<string, unknown>>
}));

vi.mock("next/router", () => ({ useRouter: () => router }));
vi.mock("sonner", () => ({ toast: toasts }));
vi.mock("@/layouts/AppLayout", () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>
}));
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({ isOwner: true, isLoading: false })
}));
vi.mock("@/hooks/useTrialAvailability", () => ({
  useTrialAvailability: () => ({
    unavailable: false,
    message: null,
    isLoading: false
  })
}));
vi.mock("@/hooks/useHasUsedFreeTrial", () => ({
  useHasUsedFreeTrial: () => ({ hasUsedTrial: true })
}));
// The real helpers stay; only the plans come from here.
vi.mock("@/hooks/useBillingPlans", async (importOriginal) => {
  const plan = (tier: "basic" | "pro", pricePaise: number) =>
    ({
      tier,
      name: tier === "basic" ? "Basic" : "Pro",
      byRequest: false,
      pricePaise,
      chargePaise: Math.round(pricePaise * 1.18),
      gstPercent: 18,
      limits: {
        broadcastContacts: 10000,
        whatsappNumbers: 1,
        teamMembers: tier === "basic" ? 2 : 5,
        aiTokensPerMonth: 1000000
      },
      features: {}
    }) as BillingPlan;
  const plans = [plan("basic", 249900), plan("pro", 399900)];
  return {
    ...(await importOriginal<object>()),
    useBillingPlans: () => ({
      plans,
      isLoading: false,
      isError: false,
      planFor: (tier?: string | null) =>
        plans.find((item) => item.tier === tier)
    })
  };
});
vi.mock("@/components/billing/InvoiceDetails", () => ({
  useInvoiceDetails: () => ({
    isLoading: false,
    isComplete: true,
    profile: { legalName: "Linen House", billingEmail: "a@linen.test" }
  }),
  InvoiceDetailsLine: () => null
}));
vi.mock("@/components/billing/BillingProfileForm", () => ({
  default: () => null
}));
vi.mock("@/client-api/functions/organizations", () => ({
  purchaseSubscription: api.purchaseSubscription,
  changeSubscriptionPlan: api.changeSubscriptionPlan,
  getTeam: vi.fn(async () => ({ data: { team: [] } })),
  startFreeTrial: vi.fn()
}));
vi.mock("@/client-api/functions/subscribers", () => ({
  getContactLimit: vi.fn(async () => ({
    data: { contactLimit: { counted: 0 } }
  }))
}));
vi.mock("@/lib/razorpayCheckout", () => ({
  loadRazorpayCheckout: async () => {
    window.Razorpay = class {
      constructor(options: Record<string, unknown>) {
        razorpay.options.push(options);
      }
      open() {}
    } as never;
  }
}));

const { default: CheckoutPage } = await import("@/pages/checkout");
const { useOrganizationStore } = await import("@/stores/organizationStore");

const setOrganization = (extra: object = {}) =>
  useOrganizationStore.setState({
    activeOrganization: {
      _id: "org-1",
      name: "Linen House",
      planTier: "pro",
      subscriptionStatus: "active",
      razorpaySubscriptionId: "sub_1",
      subscriptionCurrentPeriodEnd: "2027-01-05T10:00:00Z",
      billingProvider: "razorpay",
      ...extra
    }
  } as never);

const renderCheckout = () =>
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
      <CheckoutPage />
    </QueryClientProvider>
  );

beforeEach(() => {
  router.query = {};
  razorpay.options = [];
  api.purchaseSubscription.mockReset();
  api.changeSubscriptionPlan.mockReset();
  toasts.info.mockReset();
  setOrganization();
});
afterEach(() => cleanup());

describe("approving a new autopay", () => {
  it("moving to Basic says the approval and its refundable ₹5 come first", async () => {
    router.query = { tier: "basic" };
    api.changeSubscriptionPlan.mockResolvedValue({
      data: {
        outcome: "replacement_requires_authorization",
        replacementSubscriptionId: "sub_basic",
        key: "rzp_test_key",
        requiresAuthorization: true,
        paymentMethodReplacement: true,
        appliesImmediately: false,
        upfrontAmountPaise: null,
        effectiveAt: "2027-01-05T10:00:00Z"
      }
    });
    renderCheckout();
    expect(
      screen.getByText("Approve the new autopay (a refundable ₹5).")
    ).toBeTruthy();
    expect(screen.queryByText("Nothing to pay.")).toBe(null);

    const button = await screen.findByRole("button", {
      name: "Continue to approve"
    });
    await waitFor(() => expect(button.hasAttribute("disabled")).toBe(false));
    // Once the team is counted, the button is on and says a window follows.
    expect(
      screen.getByText("A secure payment window opens to finish.")
    ).toBeTruthy();
    fireEvent.click(button);
    fireEvent.click(
      await screen.findByRole("button", { name: "Move to Basic" })
    );

    await waitFor(() => expect(razorpay.options).toHaveLength(1));
    expect(razorpay.options[0].subscription_id).toBe("sub_basic");
    const message = String(toasts.info.mock.calls[0]?.[0]);
    expect(message).toBe(
      "Approve the new autopay now (a refundable ₹5). Your new plan is charged from 5 Jan 2027."
    );
    expect(message).not.toMatch(/upgrade/i);
  });

  it("upgrading says a new autopay is approved, for any way of paying", () => {
    setOrganization({ planTier: "basic" });
    router.query = { tier: "pro" };
    renderCheckout();
    expect(
      screen.getByText(
        "You'll approve a new autopay for Pro and see today's amount before you pay."
      )
    ).toBeTruthy();
    expect(screen.queryByText(/UPI/)).toBe(null);
  });

  it("subscribing during a trial mentions the refundable ₹5", () => {
    setOrganization({
      planTier: "basic",
      subscriptionStatus: "trialing",
      razorpaySubscriptionId: undefined,
      trialEndsAt: "2027-01-05T10:00:00Z"
    });
    router.query = { tier: "basic", intent: "subscribe" };
    renderCheckout();
    expect(
      screen.getByText("A refundable ₹5 to approve the autopay.")
    ).toBeTruthy();
    expect(screen.queryByText("Nothing to pay.")).toBe(null);
  });
});
