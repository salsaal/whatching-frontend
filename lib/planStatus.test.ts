import { describe, expect, it } from "vitest";

import {
  getComplimentaryNotice,
  getFreePlan,
  getPendingReplacement,
  isAdminGrantedPlan
} from "@/lib/billing";
import {
  getPlanStatus,
  getTrialEndingNotice,
  planMenuLabel
} from "@/lib/planStatus";
import { isShopifyBilled, isShopifyLinked } from "@/lib/shopifyBilling";
import type { Organization } from "@/stores/organizationStore";

const now = new Date("2026-12-08T10:00:00Z").getTime();
const day = (days: number) => new Date(now + days * 86_400_000).toISOString();

const org = (extra: Partial<Organization> = {}) =>
  ({
    _id: "org-1",
    name: "Linen House",
    planTier: "basic",
    subscriptionStatus: "active",
    razorpaySubscriptionId: "sub_1",
    subscriptionCurrentPeriodEnd: day(18),
    billingProvider: "razorpay",
    ...extra
  }) as Organization;

const status = (extra: Partial<Organization> = {}) =>
  getPlanStatus(org(extra), now);

describe("Your plan, state by state", () => {
  it("has no plan: choose one", () => {
    expect(
      status({
        planTier: "none",
        subscriptionStatus: "none",
        razorpaySubscriptionId: undefined
      })
    ).toMatchObject({
      key: "no_plan",
      planName: "No plan",
      note: "Choose a plan to send broadcasts, run the bot and add your team.",
      action: { kind: "link", label: "Choose a plan", href: "/plans" }
    });
  });

  it("is in a trial: days left, nothing charged, subscribe", () => {
    const trial = status({
      subscriptionStatus: "trialing",
      razorpaySubscriptionId: undefined,
      trialEndsAt: day(4)
    });
    expect(trial).toMatchObject({
      key: "trial",
      planName: "Basic",
      tag: "Free trial",
      note: "4 days left. Nothing is charged; it stops on 12 Dec 2026 unless you subscribe.",
      tone: "neutral",
      action: {
        label: "Subscribe to Basic",
        href: "/checkout?tier=basic&intent=subscribe"
      }
    });
    expect(
      status({
        subscriptionStatus: "trialing",
        razorpaySubscriptionId: undefined,
        trialEndsAt: day(2)
      }).tone
    ).toBe("amber");
  });

  it("is active: Change plan", () => {
    expect(status()).toMatchObject({
      key: "active",
      note: null,
      action: { label: "Change plan", href: "/plans" }
    });
  });

  it("is cancelled but paid: Keep Pro", () => {
    expect(
      status({
        planTier: "pro",
        subscriptionStatus: "canceled",
        subscriptionCancelAtPeriodEnd: true,
        subscriptionCurrentPeriodEnd: day(9)
      })
    ).toMatchObject({
      key: "cancelled",
      note: "Cancelled. Pro works until 17 Dec 2026 and won't renew.",
      action: { kind: "resume", label: "Keep Pro" }
    });
  });

  it("failed a payment: we'll try again, Pay now", () => {
    expect(
      status({ subscriptionStatus: "past_due", paymentGraceUntil: day(2) })
    ).toMatchObject({
      key: "grace",
      note: "Your last payment didn't go through. We'll try again automatically; Basic keeps working until 10 Dec 2026.",
      action: {
        label: "Pay now",
        href: "/checkout?tier=basic&intent=subscribe"
      }
    });
    expect(
      status({ subscriptionStatus: "past_due", planTier: "none" })
    ).toMatchObject({
      key: "ended",
      tone: "red",
      action: { label: "Choose a plan" }
    });
  });

  it("waits for an upgrade's approval: the note says so, not the amount", () => {
    expect(
      status({
        scheduledPlanTier: "pro",
        scheduledPlanChangeAt: day(18),
        pendingRazorpaySubscriptionId: "sub_2",
        pendingRazorpaySubscriptionTier: "pro",
        pendingRazorpaySubscriptionStatus: "created",
        pendingRazorpaySubscriptionStartsAt: day(18),
        pendingRazorpaySubscriptionCheckoutUrl: "https://rzp.io/i/x"
      })
    ).toMatchObject({
      key: "upgrade_waiting",
      note: "Pro from 26 Dec 2026 once you approve the new autopay. Until then nothing changes.",
      action: {
        kind: "external",
        label: "Approve payment",
        href: "https://rzp.io/i/x"
      }
    });
  });

  it("moves to Basic later: Keep Pro", () => {
    expect(
      status({
        planTier: "pro",
        scheduledPlanTier: "basic",
        scheduledPlanChangeAt: day(18)
      })
    ).toMatchObject({
      key: "downgrade",
      note: "Moves to Basic on 26 Dec 2026.",
      action: { kind: "keep_current", label: "Keep Pro", tier: "pro" }
    });
  });

  it("is free from Whatching: until when, no button until the last days", () => {
    const free = {
      planTier: "pro",
      razorpaySubscriptionId: undefined,
      complimentaryPlan: { tier: "pro", until: day(20) }
    };
    expect(status(free)).toMatchObject({
      key: "free",
      tag: "Free from Whatching",
      note: "Free until 28 Dec 2026. After that you'll need a plan; we'll help you switch.",
      action: null
    });
    expect(
      status({ ...free, complimentaryPlan: { tier: "pro", until: day(2) } })
    ).toMatchObject({ tone: "amber", action: { label: "Contact us" } });
  });

  it("is Enterprise: set up by the team", () => {
    expect(status({ planTier: "enterprise" })).toMatchObject({
      key: "enterprise",
      action: { label: "Contact us" }
    });
  });
});

describe("paying every 3 months or yearly from the renewal", () => {
  it("a change of period with the card on file: Cancel change", () => {
    expect(
      status({
        billingPeriod: "monthly",
        scheduledPlanTier: "basic",
        scheduledBillingPeriod: "quarterly",
        scheduledPlanChangeAt: day(18)
      })
    ).toMatchObject({
      key: "period_change",
      note: "Changes to Basic, paid every 3 months, on 26 Dec 2026.",
      action: { kind: "keep_current", label: "Cancel change", tier: "basic" }
    });
  });

  it("yearly still to approve: finish approving with the card", () => {
    expect(
      status({
        billingPeriod: "monthly",
        scheduledPlanTier: "basic",
        scheduledBillingPeriod: "yearly",
        scheduledPlanChangeAt: day(18),
        pendingRazorpaySubscriptionId: "sub_2",
        pendingRazorpaySubscriptionTier: "basic",
        pendingRazorpaySubscriptionStatus: "created",
        pendingRazorpaySubscriptionStartsAt: day(18),
        pendingRazorpaySubscriptionCheckoutUrl: "https://rzp.io/i/y"
      })
    ).toMatchObject({
      key: "upgrade_waiting",
      note: "Your Basic plan, paid yearly, starts on 26 Dec 2026 once you approve it with your card. Until then nothing changes.",
      action: {
        kind: "approve_card",
        label: "Finish approving your yearly plan",
        subscriptionId: "sub_2",
        description: "Basic plan, paid yearly",
        href: "https://rzp.io/i/y"
      }
    });
  });

  it("yearly approved: changes on the renewal, nothing to undo here", () => {
    expect(
      status({
        planTier: "pro",
        billingPeriod: "monthly",
        scheduledPlanTier: "basic",
        scheduledBillingPeriod: "yearly",
        scheduledPlanChangeAt: day(18),
        pendingRazorpaySubscriptionId: "sub_2",
        pendingRazorpaySubscriptionTier: "basic",
        pendingRazorpaySubscriptionStatus: "authenticated",
        pendingRazorpaySubscriptionStartsAt: day(18)
      })
    ).toMatchObject({
      key: "change_scheduled",
      note: "Changes to Basic, paid yearly, on 26 Dec 2026.",
      // The old autopay is stopped once approved; the backend refuses.
      action: null
    });
  });

  it("a change of plan only reads as before, on any period", () => {
    expect(
      status({
        planTier: "pro",
        billingPeriod: "yearly",
        scheduledPlanTier: "basic",
        scheduledBillingPeriod: "yearly",
        scheduledPlanChangeAt: day(18)
      })
    ).toMatchObject({
      key: "downgrade",
      note: "Moves to Basic on 26 Dec 2026.",
      action: { kind: "keep_current", label: "Keep Pro", tier: "pro" }
    });
  });
});

describe("Shopify", () => {
  const linked = {
    billingProvider: "shopify" as const,
    razorpaySubscriptionId: undefined,
    planTier: "pro",
    shopifyBilling: { shopDomain: "whatching-demo.myshopify.com", status: null }
  };

  it("free from Whatching and linked to Shopify: free wins, nothing billed", () => {
    const demo = org({
      ...linked,
      complimentaryPlan: { tier: "pro", until: "2027-09-10T00:00:00.000Z" },
      storeAccess: {
        available: true,
        reason: "grant",
        priceMonthly: 499,
        gstPercent: 18,
        addon: {
          status: "none",
          paidThrough: null,
          cancelAtPeriodEnd: false,
          startsAt: null,
          checkoutUrl: null,
          graceUntil: null,
          grantedUntil: "2027-09-10T00:00:00.000Z"
        }
      }
    });
    expect(isShopifyLinked(demo)).toBe(true);
    expect(isAdminGrantedPlan(demo, now)).toBe(true);
    expect(isShopifyBilled(demo, now)).toBe(false);
    expect(getPlanStatus(demo, now)).toMatchObject({
      key: "free_shopify",
      tag: "Free from Whatching",
      note: "Free until 10 Sept 2027, with the Store add-on. Nothing is billed; when it ends, you'll choose a plan in Shopify.",
      action: null
    });
    expect(planMenuLabel(demo, now)).toBe("Pro (free)");
  });

  it("billed by Shopify only with a real Shopify subscription", () => {
    const billed = org({
      ...linked,
      shopifyBilling: {
        shopDomain: "linen-house.myshopify.com",
        status: "ACTIVE",
        currentPeriodEnd: day(15)
      }
    });
    expect(isShopifyBilled(billed, now)).toBe(true);
    expect(getPlanStatus(billed, now)).toMatchObject({
      key: "shopify",
      tag: "Billed by Shopify",
      note: "Renews 23 Dec 2026. Your invoices are in Shopify.",
      action: { kind: "external", label: "Manage in Shopify" }
    });
    // Linked, nothing billed, no plan: choose one in Shopify.
    expect(
      getPlanStatus(org({ ...linked, planTier: "none" }), now)
    ).toMatchObject({
      key: "shopify_other",
      action: { label: "Choose a plan in Shopify" }
    });
  });
});

describe("free from Whatching: the backend's freePlan decides", () => {
  // Whatching Official on production: an older grant, so no
  // complimentaryPlan record, linked to Shopify with nothing billed.
  const official = org({
    planTier: "pro",
    razorpaySubscriptionId: undefined,
    billingProvider: "shopify",
    shopifyBilling: {
      shopDomain: "whatching-demo.myshopify.com",
      status: null
    },
    subscriptionCurrentPeriodEnd: "2027-09-10T00:00:00.000Z",
    complimentaryPlan: { tier: null, until: null },
    freePlan: { tier: "pro", until: "2027-09-10T00:00:00.000Z" },
    storeAccess: {
      available: true,
      reason: "grant",
      priceMonthly: 499,
      gstPercent: 18,
      addon: {
        status: "none",
        paidThrough: null,
        cancelAtPeriodEnd: false,
        startsAt: null,
        checkoutUrl: null,
        graceUntil: null,
        grantedUntil: "2027-09-10T00:00:00.000Z"
      }
    }
  });

  it("counts an older grant with no record", () => {
    expect(getFreePlan(official, now)).toEqual({
      tier: "pro",
      until: "2027-09-10T00:00:00.000Z"
    });
    expect(isShopifyBilled(official, now)).toBe(false);
    expect(getPlanStatus(official, now)).toMatchObject({
      key: "free_shopify",
      tag: "Free from Whatching",
      note: "Free until 10 Sept 2027, with the Store add-on. Nothing is billed; when it ends, you'll choose a plan in Shopify.",
      action: null
    });
    expect(planMenuLabel(official, now)).toBe("Pro (free)");
  });

  it("reminds in the last 3 days, older grants too", () => {
    const ending = org({
      razorpaySubscriptionId: undefined,
      complimentaryPlan: { tier: null, until: null },
      freePlan: { tier: "basic", until: day(2) }
    });
    expect(getComplimentaryNotice(ending, now)).toMatchObject({
      kind: "ending",
      planName: "Basic",
      until: day(2)
    });
    expect(getPlanStatus(ending, now)).toMatchObject({
      key: "free",
      tone: "amber",
      action: { label: "Contact us" }
    });
  });

  it("is not free when freePlan is null, whatever the record says", () => {
    const paidElsewhere = org({
      razorpaySubscriptionId: undefined,
      complimentaryPlan: { tier: "basic", until: day(-30) },
      freePlan: null
    });
    expect(getFreePlan(paidElsewhere, now)).toBe(null);
    expect(getPlanStatus(paidElsewhere, now).key).toBe("active");
  });

  it("a plan Shopify pays for is billed by Shopify, even if freePlan says free", () => {
    const shopifyPaid = org({
      razorpaySubscriptionId: undefined,
      billingProvider: "shopify",
      shopifyBilling: {
        shopDomain: "linen-house.myshopify.com",
        product: "pro_store",
        status: "ACTIVE",
        currentPeriodEnd: day(15)
      },
      planTier: "pro",
      freePlan: { tier: "pro", until: day(15) }
    });
    expect(getFreePlan(shopifyPaid, now)).toBe(null);
    expect(getPlanStatus(shopifyPaid, now).key).toBe("shopify");
    // Only the Store add-on through Shopify: the plan is still free.
    const addonOnly = org({
      ...shopifyPaid,
      shopifyBilling: {
        shopDomain: "linen-house.myshopify.com",
        product: "store_addon",
        status: "ACTIVE",
        currentPeriodEnd: day(15)
      }
    });
    expect(getPlanStatus(addonOnly, now).key).toBe("free_shopify");
  });

  it("falls back to complimentaryPlan on older API answers", () => {
    const older = org({
      razorpaySubscriptionId: undefined,
      complimentaryPlan: { tier: "pro", until: day(20) },
      planTier: "pro"
    });
    expect(older.freePlan).toBeUndefined();
    expect(getFreePlan(older, now)).toEqual({ tier: "pro", until: day(20) });
  });
});

describe("stale plan-change records", () => {
  // The dev workspace in the review (b01): no plan, an approved
  // replacement that "starts on 7 Sept", three months ago.
  const stale = {
    pendingRazorpaySubscriptionId: "sub_old",
    pendingRazorpaySubscriptionTier: "basic" as const,
    pendingRazorpaySubscriptionStatus: "authenticated",
    pendingRazorpaySubscriptionStartsAt: day(-92),
    scheduledPlanTier: "basic" as const,
    scheduledPlanChangeAt: day(-92)
  };

  it("are ignored once their date has passed", () => {
    expect(getPendingReplacement(org(stale), now)).toBe(null);
    expect(
      getPlanStatus(
        org({ ...stale, planTier: "none", subscriptionStatus: "active" }),
        now
      ).key
    ).toBe("no_plan");
    expect(getPlanStatus(org({ ...stale, planTier: "pro" }), now).key).toBe(
      "active"
    );
  });
});

describe("the menu line and the trial banner", () => {
  it("names the plan with its state", () => {
    const trial = org({
      subscriptionStatus: "trialing",
      razorpaySubscriptionId: undefined,
      trialEndsAt: day(4)
    });
    expect(planMenuLabel(trial, now)).toBe("Basic (trial, 4 days left)");
    expect(planMenuLabel(org({ planTier: "pro" }), now)).toBe("Pro");
    expect(
      planMenuLabel(org({ planTier: "none", subscriptionStatus: "none" }), now)
    ).toBe("No plan");
  });

  it("shows the trial banner only in the last 3 days, before subscribing", () => {
    const trial = (extra: Partial<Organization>) =>
      org({
        subscriptionStatus: "trialing",
        razorpaySubscriptionId: undefined,
        ...extra
      });
    expect(getTrialEndingNotice(trial({ trialEndsAt: day(4) }), now)).toBe(
      null
    );
    expect(
      getTrialEndingNotice(trial({ trialEndsAt: day(3) }), now)
    ).toMatchObject({ tier: "basic", planName: "Basic" });
    // Subscribed during the trial: it will be charged, so no "nothing is
    // charged" banner.
    expect(
      getTrialEndingNotice(
        trial({ trialEndsAt: day(2), razorpaySubscriptionId: "sub_1" }),
        now
      )
    ).toBe(null);
  });
});
