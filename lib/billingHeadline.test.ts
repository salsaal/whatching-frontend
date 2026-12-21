import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { describeUpgradePrice } from "@/lib/planChangePreview";
import { getBillingHeadline } from "@/lib/planStatus";
import type { Organization } from "@/stores/organizationStore";

const NOW = new Date("2026-12-14T10:00:00Z").getTime();

// Some helpers read the clock themselves (getPlanStatus as the default plan),
// so pin it too, or these fixtures go stale once their dates pass.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterAll(() => {
  vi.useRealTimers();
});

const org = (extra: Partial<Organization>) =>
  ({
    _id: "org-1",
    name: "Linen House",
    planTier: "pro",
    subscriptionStatus: "active",
    razorpaySubscriptionId: "sub_1",
    subscriptionCurrentPeriodEnd: "2027-01-10T10:00:00Z",
    ...extra
  }) as Organization;

describe("describeUpgradePrice (K)", () => {
  const upgrade = {
    kind: "upgrade" as const,
    period: "monthly" as const,
    todayAmountPaise: 70800,
    renewalAt: "2026-12-26T10:00:00Z",
    renewalAmountPaise: 471882
  };

  it("says today's amount and the renewal in plain words", () => {
    const price = describeUpgradePrice(upgrade, NOW);
    expect(price?.todayText).toBe("₹708");
    expect(price?.renewalText).toBe("₹4,718.82 a month");
    expect(price?.sentence).toMatch(
      /^You pay ₹708 now for the 12 days left, then ₹4,718.82 a month from 26 Dec/
    );
  });

  it("says nothing extra today when the difference is zero", () => {
    const price = describeUpgradePrice(
      { ...upgrade, todayAmountPaise: 0 },
      NOW
    );
    expect(price?.todayText).toBe(null);
    expect(price?.sentence).toMatch(/^Pro starts now with nothing extra/);
  });

  it("leaves out a renewal date that has already passed", () => {
    const price = describeUpgradePrice(
      { ...upgrade, todayAmountPaise: 0, renewalAt: "2026-09-29T10:00:00Z" },
      NOW
    );
    expect(price?.renewalAt).toBe(null);
    expect(price?.sentence).toBe(
      "Pro starts now with nothing extra to pay today, then ₹4,718.82 a month after that."
    );
  });

  it("is null for anything but an upgrade", () => {
    expect(
      describeUpgradePrice({ kind: "new_plan", todayAmountPaise: null }, NOW)
    ).toBe(null);
    expect(
      describeUpgradePrice({ kind: "downgrade", todayAmountPaise: 0 }, NOW)
    ).toBe(null);
  });
});

describe("getBillingHeadline (L)", () => {
  it("keeps the plan note when the server has no billingState", () => {
    const status = getBillingHeadline(org({}), undefined, NOW);
    expect(status.headline).toBe(null);
  });

  it("shows only the headline for an active plan", () => {
    const status = getBillingHeadline(
      org({
        billingState: {
          state: "active",
          headline: "Pro, renews on 10 Jan 2027.",
          date: "2027-01-10T10:00:00Z"
        }
      }),
      undefined,
      NOW
    );
    expect(status.headline).toBe("Pro, renews on 10 Jan 2027.");
    expect(status.nextStep).toBe(null);
    expect(status.headlineTone).toBe("neutral");
  });

  it("doesn't repeat Shopify's date under the server's headline", () => {
    const status = getBillingHeadline(
      org({
        billingProvider: "shopify",
        razorpaySubscriptionId: undefined,
        subscriptionStatus: undefined,
        shopifyBilling: {
          status: "ACTIVE",
          product: "pro_store",
          trialEndsAt: "2026-12-24T10:00:00Z",
          currentPeriodEnd: "2027-01-23T10:00:00Z"
        },
        billingState: {
          state: "trial",
          headline: "Free trial of Pro. First charge on 24 Dec 2026.",
          date: "2026-12-24T10:00:00Z"
        }
      }),
      undefined,
      NOW
    );
    expect(status.headline).toBe(
      "Free trial of Pro. First charge on 24 Dec 2026."
    );
    expect(status.nextStep).toBe("Your invoices are in Shopify.");
  });

  it("puts a failed payment in red with one next step", () => {
    const status = getBillingHeadline(
      org({
        subscriptionStatus: "past_due",
        paymentGraceUntil: "2026-12-20T10:00:00Z",
        billingState: {
          state: "payment_problem",
          headline:
            "We couldn't collect your payment. Pro keeps working until 20 Dec 2026.",
          date: "2026-12-20T10:00:00Z"
        }
      }),
      undefined,
      NOW
    );
    expect(status.headlineTone).toBe("red");
    expect(status.nextStep).toBe(
      "We'll try again automatically, or you can pay now."
    );
  });

  it("asks to pay when only the server knows the payment failed", () => {
    const status = getBillingHeadline(
      org({
        paymentGraceUntil: "2026-12-20T10:00:00Z",
        billingState: {
          state: "payment_problem",
          headline:
            "We couldn't collect your payment. Pro keeps working until 20 Dec 2026."
        }
      }),
      undefined,
      NOW
    );
    expect(status.action).toEqual({
      kind: "link",
      label: "Pay now",
      href: "/checkout?tier=pro&intent=subscribe"
    });
  });

  it("keeps the approval step the headline doesn't cover", () => {
    const status = getBillingHeadline(
      org({
        planTier: "basic",
        pendingRazorpaySubscriptionId: "sub_2",
        pendingRazorpaySubscriptionTier: "pro",
        pendingRazorpaySubscriptionStatus: "created",
        pendingRazorpaySubscriptionStartsAt: "2027-01-10T10:00:00Z",
        pendingRazorpaySubscriptionCheckoutUrl: "https://rzp.io/x",
        billingState: {
          state: "active",
          headline: "Basic, renews on 10 Jan 2027."
        }
      } as Partial<Organization>),
      undefined,
      NOW
    );
    expect(status.nextStep).toMatch(/approve the new autopay/);
    expect(status.nextStepTone).toBe("amber");
  });

  it("colours a free plan's end only in its last 7 days", () => {
    const free = (until: string) =>
      getBillingHeadline(
        org({
          razorpaySubscriptionId: undefined,
          freePlan: { tier: "pro", until },
          billingState: {
            state: "ending",
            headline: "Free Pro from the Whatching team until …",
            date: until
          }
        }),
        undefined,
        NOW
      ).headlineTone;
    expect(free("2027-09-10T10:00:00Z")).toBe("neutral");
    expect(free("2026-12-19T10:00:00Z")).toBe("amber");
  });

  it("keeps a paid plan set to end in amber", () => {
    const status = getBillingHeadline(
      org({
        subscriptionCancelAtPeriodEnd: true,
        billingState: {
          state: "ending",
          headline: "Pro ends on 10 Jan 2027. It won't renew.",
          date: "2027-01-10T10:00:00Z"
        }
      }),
      undefined,
      NOW
    );
    expect(status.headlineTone).toBe("amber");
  });

  it("says a trial's days left as the next step", () => {
    const status = getBillingHeadline(
      org({
        subscriptionStatus: "trialing",
        razorpaySubscriptionId: undefined,
        trialEndsAt: "2026-12-16T10:00:00Z",
        billingState: {
          state: "trial",
          headline: "Free trial of Pro until 16 Dec 2026."
        }
      } as Partial<Organization>),
      undefined,
      NOW
    );
    expect(status.nextStep).toBe(
      "2 days left. Subscribe to keep Pro after that."
    );
    expect(status.headlineTone).toBe("amber");
  });

  it("shows the server's words when a new autopay carries the plan on", () => {
    const status = getBillingHeadline(
      org({
        subscriptionCancelAtPeriodEnd: true,
        billingState: {
          state: "active",
          headline: "Pro, renews on 10 Jan 2027."
        }
      }),
      undefined,
      NOW
    );
    expect(status.headline).toBe("Pro, renews on 10 Jan 2027.");
    expect(status.headlineTone).toBe("neutral");
    expect(status.nextStep).toBe(null);
    expect(status.action).toBe(null);
  });
});
