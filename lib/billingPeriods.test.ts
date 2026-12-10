import { describe, expect, it } from "vitest";

import type { BillingPlan } from "@/client-api/types/organizations.type";
import type { Organization } from "@/stores/organizationStore";

import {
  CARD_ONLY_CHECKOUT,
  checkoutOptionsFor,
  offeredPeriods,
  paidPeriodText,
  periodPriceText,
  periodSavingPercent,
  planPeriod,
  showsPeriodSwitch,
  waitingPeriodOf
} from "./billingPeriods";

const basePlan = (tier: "basic" | "pro", extra: Partial<BillingPlan> = {}) =>
  ({
    tier,
    name: tier === "basic" ? "Basic" : "Pro",
    byRequest: false,
    pricePaise: tier === "basic" ? 249900 : 399900,
    chargePaise: tier === "basic" ? 294882 : 471882,
    gstPercent: 18,
    limits: {
      broadcastContacts: 10000,
      whatsappNumbers: 1,
      teamMembers: 2,
      aiTokensPerMonth: 1000000
    },
    features: {
      broadcastsAndDrips: true,
      aiReplies: true,
      flowBuilder: true,
      instagram: false,
      forms: false,
      storeIncluded: false
    },
    ...extra
  }) as BillingPlan;

// The backend's dev answer (PHASE3_FRONTEND_SPEC.md).
const basic = basePlan("basic", {
  periods: [
    {
      period: "monthly",
      months: 1,
      perMonthPaise: 249900,
      pricePaise: 249900,
      chargePaise: 294882,
      savingPaise: 0,
      cardOnly: false
    },
    {
      period: "quarterly",
      months: 3,
      perMonthPaise: 229900,
      pricePaise: 689700,
      chargePaise: 813846,
      savingPaise: 60000,
      cardOnly: false
    },
    {
      period: "yearly",
      months: 12,
      perMonthPaise: 209900,
      pricePaise: 2518800,
      chargePaise: 2972184,
      savingPaise: 480000,
      cardOnly: true
    }
  ]
});
const pro = basePlan("pro", {
  periods: [
    {
      period: "monthly",
      months: 1,
      perMonthPaise: 399900,
      pricePaise: 399900,
      chargePaise: 471882,
      savingPaise: 0,
      cardOnly: false
    },
    {
      period: "quarterly",
      months: 3,
      perMonthPaise: 369900,
      pricePaise: 1109700,
      chargePaise: 1309446,
      savingPaise: 90000,
      cardOnly: false
    },
    {
      period: "yearly",
      months: 12,
      perMonthPaise: 339900,
      pricePaise: 4078800,
      chargePaise: 4812984,
      savingPaise: 720000,
      cardOnly: true
    }
  ]
});
// Production today: monthly only.
const monthlyOnly = [
  basePlan("basic", { periods: [basic.periods![0]] }),
  basePlan("pro", { periods: [pro.periods![0]] })
];
const enterprise = {
  ...basePlan("basic"),
  tier: "enterprise",
  name: "Enterprise",
  byRequest: true,
  pricePaise: null,
  chargePaise: null
} as BillingPlan;

const org = (extra: Partial<Organization> = {}) =>
  ({
    _id: "org-1",
    planTier: "basic",
    subscriptionStatus: "active",
    razorpaySubscriptionId: "sub_1",
    ...extra
  }) as Organization;

describe("the Monthly · Quarterly · Yearly switch", () => {
  it("shows when the backend offers more than monthly", () => {
    expect(offeredPeriods([basic, pro, enterprise])).toEqual([
      "monthly",
      "quarterly",
      "yearly"
    ]);
    expect(showsPeriodSwitch([basic, pro, enterprise], org())).toBe(true);
  });

  it("hides with monthly only, as production is today", () => {
    expect(offeredPeriods(monthlyOnly)).toEqual(["monthly"]);
    expect(showsPeriodSwitch(monthlyOnly, org())).toBe(false);
    // Older answers have no periods at all.
    expect(showsPeriodSwitch([basePlan("basic"), basePlan("pro")], org())).toBe(
      false
    );
  });

  it("hides for a workspace Shopify bills", () => {
    expect(
      showsPeriodSwitch([basic, pro], org({ billingProvider: "shopify" }))
    ).toBe(false);
  });
});

describe("the price lines", () => {
  it("reads monthly as before", () => {
    expect(periodPriceText(basic, "monthly")).toEqual({
      price: "₹2,499/month",
      note: "+ GST (₹2,948.82 a month in all)",
      saving: ""
    });
    // An older answer without periods says the same.
    expect(periodPriceText(basePlan("basic"), "monthly")).toEqual(
      periodPriceText(basic, "monthly")
    );
  });

  it("leads with the price a month, then the exact bill, then the saving in rupees", () => {
    expect(periodPriceText(basic, "quarterly")).toEqual({
      price: "₹2,299/month",
      note: "₹6,897 billed quarterly + GST",
      saving: "Save ₹600"
    });
    expect(periodPriceText(basic, "yearly")).toEqual({
      price: "₹2,099/month",
      note: "₹25,188 billed yearly + GST",
      saving: "Save ₹4,800"
    });
    expect(periodPriceText(pro, "quarterly")).toEqual({
      price: "₹3,699/month",
      note: "₹11,097 billed quarterly + GST",
      saving: "Save ₹900"
    });
    expect(periodPriceText(pro, "yearly").price).toBe("₹3,399/month");
    expect(periodPriceText(pro, "yearly").note).toBe(
      "₹40,788 billed yearly + GST"
    );
  });

  it("says quarterly, and the saving in rupees, never as a percentage", () => {
    const text = JSON.stringify([
      periodPriceText(basic, "quarterly"),
      periodPriceText(pro, "yearly")
    ]);
    expect(text).not.toMatch(/every 3 months|%/i);
    expect(text).toMatch(/billed quarterly/);
  });

  it("keeps Enterprise as a custom price", () => {
    expect(periodPriceText(enterprise, "yearly")).toEqual({
      price: "Custom price",
      note: "Set up for you",
      saving: ""
    });
    expect(planPeriod(enterprise, "monthly")).toBe(null);
  });
});

describe("the payment window", () => {
  it("shows cards only for yearly", () => {
    const yearly = checkoutOptionsFor(planPeriod(basic, "yearly"));
    expect(yearly.config).toBe(CARD_ONLY_CHECKOUT);
    expect(yearly.config?.display).toEqual({
      blocks: {
        card: { name: "Pay by card", instruments: [{ method: "card" }] }
      },
      sequence: ["block.card"],
      preferences: { show_default_blocks: false }
    });
  });

  it("leaves quarterly and monthly as they are", () => {
    expect(checkoutOptionsFor(planPeriod(basic, "quarterly"))).toEqual({});
    expect(checkoutOptionsFor(planPeriod(basic, "monthly"))).toEqual({});
    expect(checkoutOptionsFor(null)).toEqual({});
  });
});

describe("the workspace's period", () => {
  it("says how a plan is paid, only when it isn't monthly", () => {
    expect(paidPeriodText(org({ billingPeriod: "yearly" }))).toBe(
      "paid yearly"
    );
    expect(paidPeriodText(org({ billingPeriod: "quarterly" }))).toBe(
      "paid quarterly"
    );
    expect(paidPeriodText(org({ billingPeriod: "monthly" }))).toBe(null);
    expect(paidPeriodText(org())).toBe(null);
    // No subscription (trial, free) or Shopify: nothing to say.
    expect(
      paidPeriodText(
        org({ billingPeriod: "yearly", razorpaySubscriptionId: undefined })
      )
    ).toBe(null);
    expect(
      paidPeriodText(
        org({ billingPeriod: "yearly", billingProvider: "shopify" })
      )
    ).toBe(null);
  });

  it("finds a change of period waiting for the renewal", () => {
    expect(waitingPeriodOf(org({ scheduledBillingPeriod: "yearly" }))).toBe(
      "yearly"
    );
    // The same period as now: a change of plan only.
    expect(
      waitingPeriodOf(
        org({ billingPeriod: "yearly", scheduledBillingPeriod: "yearly" })
      )
    ).toBe(null);
    expect(waitingPeriodOf(org({ scheduledBillingPeriod: null }))).toBe(null);
  });
});

describe("the percent on the switch", () => {
  it("rounds down and takes the smaller of Basic and Pro", () => {
    // Basic 8.0% and Pro 7.5% quarterly; 16.0% and 15.0% yearly.
    expect(periodSavingPercent([basic, pro, enterprise], "quarterly")).toBe(7);
    expect(periodSavingPercent([basic, pro, enterprise], "yearly")).toBe(15);
    expect(periodSavingPercent([basic], "quarterly")).toBe(8);
  });

  it("is 0 for monthly, for a period that saves nothing, or none offered", () => {
    expect(periodSavingPercent([basic, pro], "monthly")).toBe(0);
    expect(periodSavingPercent(monthlyOnly, "yearly")).toBe(0);
    const noSaving = basePlan("basic", {
      periods: [basic.periods![0], { ...basic.periods![1], savingPaise: 0 }]
    });
    expect(periodSavingPercent([noSaving], "quarterly")).toBe(0);
  });
});
