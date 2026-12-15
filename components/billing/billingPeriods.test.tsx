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

import type { BillingPlan } from "@/client-api/types/organizations.type";

// Paying quarterly or yearly (Phase 3) on Plans and Checkout.

const router = vi.hoisted(() => ({
  isReady: true,
  query: {} as Record<string, string>,
  push: vi.fn()
}));
const billing = vi.hoisted(() => ({ plans: [] as BillingPlan[] }));
const api = vi.hoisted(() => ({
  purchaseSubscription: vi.fn(),
  changeSubscriptionPlan: vi.fn(),
  getBillingSummary: vi.fn(),
  syncBillingSubscription: vi.fn(),
  previewPlanChange: vi.fn()
}));
const razorpay = vi.hoisted(() => ({
  options: [] as Array<Record<string, unknown>>
}));

vi.mock("next/router", () => ({ useRouter: () => router }));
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
vi.mock("@/hooks/usePlanActions", () => ({
  usePlanActions: () => ({
    resume: vi.fn(),
    keepCurrent: vi.fn(),
    isBusy: false
  })
}));
vi.mock("@/hooks/useBillingPlans", () => ({
  useBillingPlans: () => ({
    plans: billing.plans,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
    storeAddon: null,
    planFor: (tier?: string | null) =>
      billing.plans.find((plan) => plan.tier === tier)
  })
}));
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
  getBillingSummary: api.getBillingSummary,
  syncBillingSubscription: api.syncBillingSubscription,
  previewPlanChange: api.previewPlanChange,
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

const { default: PlansPage } = await import("@/pages/plans");
const { default: CheckoutPage } = await import("@/pages/checkout");
const { ApproveByCardButton } = await import(
  "@/components/billing/ApproveByCardButton"
);
const { CARD_ONLY_CHECKOUT, YEARLY_BY_CARD } = await import(
  "@/lib/billingPeriods"
);
const { useOrganizationStore } = await import("@/stores/organizationStore");

const period = (
  name: "monthly" | "quarterly" | "yearly",
  months: number,
  perMonthPaise: number,
  savingPaise: number
) => ({
  period: name,
  months,
  perMonthPaise,
  pricePaise: perMonthPaise * months,
  chargePaise: Math.round(perMonthPaise * months * 1.18),
  savingPaise,
  cardOnly: name === "yearly"
});

const plan = (
  tier: "basic" | "pro",
  monthly: number,
  periods: ReturnType<typeof period>[]
) =>
  ({
    tier,
    name: tier === "basic" ? "Basic" : "Pro",
    byRequest: false,
    pricePaise: monthly,
    chargePaise: Math.round(monthly * 1.18),
    gstPercent: 18,
    periods,
    limits: {
      broadcastContacts: tier === "basic" ? 10000 : 25000,
      whatsappNumbers: tier === "basic" ? 1 : 2,
      teamMembers: tier === "basic" ? 2 : 5,
      aiTokensPerMonth: 1000000
    },
    features: {
      broadcastsAndDrips: true,
      aiReplies: true,
      flowBuilder: true,
      instagram: tier === "pro",
      forms: false,
      storeIncluded: false,
      api: tier === "pro"
    }
  }) as BillingPlan;

const allPeriods = [
  plan("basic", 249900, [
    period("monthly", 1, 249900, 0),
    period("quarterly", 3, 229900, 60000),
    period("yearly", 12, 209900, 480000)
  ]),
  plan("pro", 399900, [
    period("monthly", 1, 399900, 0),
    period("quarterly", 3, 369900, 90000),
    period("yearly", 12, 339900, 720000)
  ])
];
const monthlyOnly = [
  plan("basic", 249900, [period("monthly", 1, 249900, 0)]),
  plan("pro", 399900, [period("monthly", 1, 399900, 0)])
];

const setOrganization = (extra: object = {}) =>
  useOrganizationStore.setState({
    activeOrganization: {
      _id: "org-1",
      name: "Linen House",
      planTier: "basic",
      subscriptionStatus: "active",
      razorpaySubscriptionId: "sub_1",
      billingPeriod: "monthly",
      subscriptionCurrentPeriodEnd: "2027-01-05T10:00:00Z",
      billingProvider: "razorpay",
      ...extra
    }
  } as never);

const renderPage = (page: ReactNode) =>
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
      {page}
    </QueryClientProvider>
  );

beforeEach(() => {
  billing.plans = allPeriods;
  router.query = {};
  razorpay.options = [];
  api.purchaseSubscription.mockReset();
  api.changeSubscriptionPlan.mockReset();
  api.getBillingSummary.mockReset();
  api.syncBillingSubscription.mockReset();
  api.previewPlanChange.mockReset();
  setOrganization();
});
afterEach(() => cleanup());

describe("the Plans page", () => {
  it("has no switch with monthly only, and reads as before", () => {
    billing.plans = monthlyOnly;
    renderPage(<PlansPage />);
    expect(screen.queryByRole("radiogroup")).toBe(null);
    expect(screen.getAllByText("₹2,499/month").length).toBeGreaterThan(0);
    expect(
      screen.getAllByText("+ GST (₹2,948.82 a month in all)").length
    ).toBeGreaterThan(0);
  });

  it("lists the API and WhatsApp login codes, on Pro only", () => {
    billing.plans = monthlyOnly;
    renderPage(<PlansPage />);
    const row = screen.getAllByText("API and WhatsApp login codes")[0];
    expect(row).toBeTruthy();
    const cells = row.closest("tr") ?? row.parentElement?.parentElement;
    expect(cells?.querySelector('[aria-label="Included"]')).toBeTruthy();
    expect(cells?.querySelector('[aria-label="Not included"]')).toBeTruthy();
  });

  it("has no switch for a workspace Shopify bills", () => {
    setOrganization({ billingProvider: "shopify" });
    renderPage(<PlansPage />);
    expect(screen.queryByRole("radiogroup")).toBe(null);
  });

  it("opens on Yearly for a new buyer, and shows each period's price", () => {
    // No plan paid yet: the owner wants Yearly first (11 Dec).
    setOrganization({
      planTier: "none",
      subscriptionStatus: "none",
      razorpaySubscriptionId: undefined
    });
    renderPage(<PlansPage />);
    expect(
      screen
        .getByRole("radio", { name: "Yearly, save 15%" })
        .getAttribute("aria-checked")
    ).toBe("true");
    expect(screen.getAllByText("₹2,099/month").length).toBeGreaterThan(0);
    expect(
      screen.getAllByText("₹25,188 billed yearly + GST").length
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("Save ₹4,800").length).toBeGreaterThan(0);
    expect(screen.getByText(YEARLY_BY_CARD)).toBeTruthy();

    fireEvent.click(screen.getByRole("radio", { name: "Quarterly, save 7%" }));
    expect(
      screen.getAllByText("₹6,897 billed quarterly + GST").length
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("Save ₹600").length).toBeGreaterThan(0);
    expect(screen.queryByText(/every 3 months/i)).toBe(null);

    fireEvent.click(screen.getByRole("radio", { name: "Monthly" }));
    expect(screen.getAllByText("₹2,499/month").length).toBeGreaterThan(0);
    expect(screen.queryByText(YEARLY_BY_CARD)).toBe(null);
  });

  it("opens a paying workspace on its own period, and marks its plan", () => {
    renderPage(<PlansPage />);
    expect(
      screen
        .getByRole("radio", { name: "Monthly" })
        .getAttribute("aria-checked")
    ).toBe("true");
    expect(
      screen.getAllByRole("button", { name: "Current plan" }).length
    ).toBeGreaterThan(0);
    // Another period: still "Your plan", with a way to pay it differently.
    fireEvent.click(screen.getByRole("radio", { name: "Yearly, save 15%" }));
    expect(screen.getByText("Your plan")).toBeTruthy();
    expect(
      screen.getAllByRole("link", { name: "Pay yearly" }).length
    ).toBeGreaterThan(0);
  });

  it("opens the phone tabs on the workspace's own plan", () => {
    renderPage(<PlansPage />);
    expect(
      screen
        .getByRole("tab", { name: "Basic (yours)" })
        .getAttribute("aria-selected")
    ).toBe("true");
  });

  it("says what quarterly and yearly save, as the smaller of the two plans", () => {
    setOrganization({
      planTier: "none",
      subscriptionStatus: "none",
      razorpaySubscriptionId: undefined
    });
    renderPage(<PlansPage />);
    const switcher = screen.getByRole("radiogroup", {
      name: "How often to pay"
    });
    // Basic saves 8.0% quarterly and Pro 7.5%: 7%. Yearly 16.0% and 15.0%: 15%.
    expect(within(switcher).getByText("Save 7%")).toBeTruthy();
    expect(within(switcher).getByText("Save 15%")).toBeTruthy();
    expect(
      within(switcher).getByRole("radio", { name: "Monthly" }).textContent
    ).toBe("Monthly");
    // The rupees stay on each plan.
    expect(screen.getAllByText("Save ₹4,800").length).toBeGreaterThan(0);
  });

  it("has no percent when a period saves nothing", () => {
    billing.plans = [
      plan("basic", 249900, [
        period("monthly", 1, 249900, 0),
        period("quarterly", 3, 249900, 0)
      ])
    ];
    renderPage(<PlansPage />);
    const quarterly = screen.getByRole("radio", { name: "Quarterly" });
    expect(quarterly.textContent).toBe("Quarterly");
  });

  it("offers the same plan paid differently, from the renewal", () => {
    renderPage(<PlansPage />);
    fireEvent.click(screen.getByRole("radio", { name: "Yearly, save 15%" }));
    const pay = screen.getAllByRole("link", { name: "Pay yearly" })[0];
    expect(pay.getAttribute("href")).toBe("/checkout?tier=basic&period=yearly");
    expect(
      screen.getAllByText("Starts on 5 Jan 2027, when this period ends.").length
    ).toBeGreaterThan(0);
  });

  it("has nothing to undo once a change is approved", () => {
    setOrganization({
      scheduledPlanTier: "basic",
      scheduledBillingPeriod: "quarterly",
      scheduledPlanChangeAt: "2027-01-05T10:00:00Z",
      pendingRazorpaySubscriptionId: "sub_next",
      pendingRazorpaySubscriptionTier: "basic",
      pendingRazorpaySubscriptionStatus: "authenticated",
      pendingRazorpaySubscriptionStartsAt: "2027-01-05T10:00:00Z"
    });
    renderPage(<PlansPage />);
    expect(screen.queryByRole("button", { name: "Keep my current plan" })).toBe(
      null
    );
    // It opens on the period paid now, monthly.
    expect(
      screen.getAllByRole("button", { name: "Current plan" }).length
    ).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Keep my current plan" })).toBe(
      null
    );
    fireEvent.click(screen.getByRole("radio", { name: "Quarterly, save 7%" }));
    expect(
      screen.getAllByRole("button", { name: "From 5 Jan 2027" }).length
    ).toBeGreaterThan(0);
  });

  it("opens on Yearly for a yearly plan", () => {
    setOrganization({ billingPeriod: "yearly" });
    renderPage(<PlansPage />);
    expect(
      screen
        .getByRole("radio", { name: "Yearly, save 15%" })
        .getAttribute("aria-checked")
    ).toBe("true");
    expect(screen.getByText(/, paid yearly\./)).toBeTruthy();
  });
});

describe("Checkout", () => {
  const noPlan = {
    planTier: "none",
    subscriptionStatus: "none",
    razorpaySubscriptionId: undefined,
    trialConsumedAt: "2026-11-01T00:00:00Z"
  };

  it("subscribes yearly with a card-only payment window", async () => {
    setOrganization(noPlan);
    router.query = { tier: "basic", period: "yearly", intent: "subscribe" };
    api.purchaseSubscription.mockResolvedValue({
      data: { subscriptionId: "sub_new", key: "rzp_test_key" }
    });
    renderPage(<CheckoutPage />);
    expect(
      screen.getByRole("heading", { name: "Subscribe to Basic, paid yearly" })
    ).toBeTruthy();
    expect(
      screen.getByText("₹29,721.84 a year on the same date. Cancel any time.")
    ).toBeTruthy();
    expect(screen.getByText(YEARLY_BY_CARD)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Pay ₹29,721.84" }));
    await waitFor(() => expect(razorpay.options).toHaveLength(1));
    expect(api.purchaseSubscription).toHaveBeenCalledWith({
      tier: "basic",
      period: "yearly"
    });
    expect(razorpay.options[0].subscription_id).toBe("sub_new");
    expect(razorpay.options[0].config).toBe(CARD_ONLY_CHECKOUT);
  });

  it("keeps quarterly open to UPI and bank autopay", async () => {
    setOrganization(noPlan);
    router.query = { tier: "pro", period: "quarterly", intent: "subscribe" };
    api.purchaseSubscription.mockResolvedValue({
      data: { subscriptionId: "sub_new", key: "rzp_test_key" }
    });
    renderPage(<CheckoutPage />);
    fireEvent.click(screen.getByRole("button", { name: "Pay ₹13,094.46" }));
    await waitFor(() => expect(razorpay.options).toHaveLength(1));
    expect(api.purchaseSubscription).toHaveBeenCalledWith({
      tier: "pro",
      period: "quarterly"
    });
    expect(razorpay.options[0].config).toBeUndefined();
  });

  it("sends no period with monthly only, as before", async () => {
    billing.plans = monthlyOnly;
    setOrganization(noPlan);
    router.query = { tier: "basic", period: "yearly", intent: "subscribe" };
    api.purchaseSubscription.mockResolvedValue({
      data: { subscriptionId: "sub_new", key: "rzp_test_key" }
    });
    renderPage(<CheckoutPage />);
    expect(
      screen.getByRole("heading", { name: "Subscribe to Basic" })
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Pay ₹2,948.82" }));
    await waitFor(() => expect(razorpay.options).toHaveLength(1));
    expect(api.purchaseSubscription).toHaveBeenCalledWith({ tier: "basic" });
    expect(razorpay.options[0].config).toBeUndefined();
  });

  it("moves a monthly plan to yearly from the renewal, approved by card", async () => {
    router.query = { tier: "basic", period: "yearly" };
    api.changeSubscriptionPlan.mockResolvedValue({
      message: "Yearly plans are paid by card.",
      data: {
        outcome: "replacement_requires_authorization",
        replacementSubscriptionId: "sub_yearly",
        key: "rzp_test_key",
        requiresAuthorization: true,
        appliesImmediately: false,
        effectiveAt: "2027-01-05T10:00:00Z"
      }
    });
    renderPage(<CheckoutPage />);
    expect(
      screen.getByRole("heading", { name: "Switch to paying yearly" })
    ).toBeTruthy();
    // Razorpay takes a refundable ₹5 to approve the new autopay.
    expect(
      screen.getByText("Approve with your card (a refundable ₹5).")
    ).toBeTruthy();
    expect(screen.queryByText(/nothing is charged/i)).toBe(null);
    expect(screen.getByText("₹29,721.84 a year")).toBeTruthy();
    expect(
      screen.getByText("A secure payment window opens to finish.")
    ).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: "Continue to approve" })
    );
    await waitFor(() => expect(razorpay.options).toHaveLength(1));
    expect(api.changeSubscriptionPlan).toHaveBeenCalledWith({
      tier: "basic",
      period: "yearly"
    });
    expect(razorpay.options[0].subscription_id).toBe("sub_yearly");
    expect(razorpay.options[0].config).toBe(CARD_ONLY_CHECKOUT);
  });

  it("says an approval follows a change of period; shows the message if none does", async () => {
    router.query = { tier: "basic", period: "quarterly" };
    api.changeSubscriptionPlan.mockResolvedValue({
      message:
        "Your Basic plan, paid quarterly, starts on 5 Jan 2027 when this period ends.",
      data: {
        outcome: "period_change_scheduled",
        scheduled: true,
        effectiveAt: "2027-01-05T10:00:00Z"
      }
    });
    renderPage(<CheckoutPage />);
    expect(
      screen.getByText("Approve the new autopay (a refundable ₹5).")
    ).toBeTruthy();
    // The rare card Razorpay can change in place: no window, just the message.
    fireEvent.click(
      screen.getByRole("button", { name: "Continue to approve" })
    );
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    expect(api.changeSubscriptionPlan).toHaveBeenCalledWith({
      tier: "basic",
      period: "quarterly"
    });
    expect(razorpay.options).toHaveLength(0);
  });
});

describe("upgrading from Basic to Pro (K)", () => {
  it("shows today's amount from the server before approving", async () => {
    billing.plans = monthlyOnly;
    api.previewPlanChange.mockResolvedValue({
      status: "success",
      data: {
        kind: "upgrade",
        period: "monthly",
        todayAmountPaise: 70800,
        todayAmountText: "₹708",
        renewalAt: "2027-01-05T10:00:00Z",
        renewalAmountPaise: 471882,
        renewalAmountText: "₹4,718.82"
      }
    });
    router.query = { tier: "pro" };
    renderPage(<CheckoutPage />);
    expect(await screen.findByText(/^You pay ₹708 now for the/)).toBeTruthy();
    expect(api.previewPlanChange).toHaveBeenCalledWith("pro");
    expect(screen.getByText("₹708")).toBeTruthy();
    expect(screen.getByText("₹4,718.82 a month")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Upgrade and pay ₹708" })
    ).toBeTruthy();
    expect(
      screen.getByText(
        "With an Indian card, you'll approve a new autopay for Pro as you pay."
      )
    ).toBeTruthy();
  });

  it("falls back to the old words when the preview fails", async () => {
    billing.plans = monthlyOnly;
    api.previewPlanChange.mockRejectedValue(new Error("down"));
    router.query = { tier: "pro" };
    renderPage(<CheckoutPage />);
    expect(
      await screen.findByText(
        "The difference for the rest of this billing month."
      )
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Upgrade to Pro" })).toBeTruthy();
  });
});

describe("moving from Pro to Basic", () => {
  it("says the approval and its refundable ₹5 come first", async () => {
    setOrganization({ planTier: "pro" });
    router.query = { tier: "basic" };
    renderPage(<CheckoutPage />);
    expect(screen.getByRole("heading", { name: "Move to Basic" })).toBeTruthy();
    expect(
      screen.getByText("Approve the new autopay (a refundable ₹5).")
    ).toBeTruthy();
    expect(screen.queryByText("Nothing to pay.")).toBe(null);
    expect(
      await screen.findByRole("button", { name: "Continue to approve" })
    ).toBeTruthy();
  });
});

describe("Finish approving your yearly plan", () => {
  const action = {
    kind: "approve_card" as const,
    label: "Finish approving your yearly plan",
    subscriptionId: "sub_yearly",
    description: "Basic plan, paid yearly",
    href: "https://rzp.io/i/yearly"
  };
  const summary = (key?: string) => ({
    data: { upcoming: { billedBy: "whatching", payments: [], next: null }, key }
  });

  it("opens the payment window with cards only", async () => {
    api.getBillingSummary.mockResolvedValue(summary("rzp_test_key"));
    renderPage(<ApproveByCardButton action={action} />);
    const button = await screen.findByRole("button", {
      name: "Finish approving your yearly plan"
    });
    fireEvent.click(button);
    await waitFor(() => expect(razorpay.options).toHaveLength(1));
    expect(razorpay.options[0]).toMatchObject({
      key: "rzp_test_key",
      subscription_id: "sub_yearly",
      description: "Basic plan, paid yearly"
    });
    expect(razorpay.options[0].config).toBe(CARD_ONLY_CHECKOUT);
  });

  it("falls back to Razorpay's own page without the key", async () => {
    api.getBillingSummary.mockResolvedValue(summary());
    renderPage(<ApproveByCardButton action={action} />);
    const link = await screen.findByRole("link", {
      name: "Finish approving your yearly plan"
    });
    expect(link.getAttribute("href")).toBe("https://rzp.io/i/yearly");
  });
});
