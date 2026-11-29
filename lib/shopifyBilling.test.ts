import { describe, expect, it } from "vitest";

import { isAdminGrantedPlan } from "@/lib/billing";
import {
  canCancelShopifyBilling,
  isShopifyBillingReturn,
  shopifyBilledSummary,
  shopifyCurrentLine,
  shopifyManageUrl,
  shopifyPriceLabel,
  shopifyProductFeatures
} from "@/lib/shopifyBilling";
import { storeAddonView } from "@/lib/storeAddon";
import type {
  Organization,
  OrganizationStoreAccess
} from "@/stores/organizationStore";

const later = "2026-12-28T10:00:00Z";
const now = new Date("2026-11-29T10:00:00Z");

describe("Shopify billing in the web app", () => {
  it("links to the Whatching app in the store's Shopify admin", () => {
    expect(
      shopifyManageUrl({
        shopifyBilling: { shopDomain: "asha-store.myshopify.com" }
      })
    ).toBe("https://admin.shopify.com/store/asha-store/apps/whatching");
    // No shop yet (or an odd one): Shopify admin asks which store.
    expect(shopifyManageUrl({ shopifyBilling: null })).toBe(
      "https://admin.shopify.com"
    );
    expect(
      shopifyManageUrl({ shopifyBilling: { shopDomain: "x/../evil.com" } })
    ).toBe("https://admin.shopify.com");
  });

  it("names the plan and when it renews", () => {
    expect(
      shopifyBilledSummary({
        billingProvider: "shopify",
        planTier: "pro",
        effectivePlanTier: "pro",
        shopifyBilling: { status: "ACTIVE", currentPeriodEnd: later }
      })
    ).toEqual({
      planName: "Pro plan",
      line: "Renews 28 Dec 2026",
      frozen: false
    });
    expect(
      shopifyBilledSummary({
        billingProvider: "shopify",
        planTier: "basic",
        paymentGraceUntil: "2026-12-02T10:00:00Z",
        shopifyBilling: { status: "FROZEN" }
      })
    ).toMatchObject({
      line: "Your Shopify bill is unpaid, so Shopify has paused this subscription. Whatching keeps working until 2 Dec 2026.",
      frozen: true
    });
    expect(
      shopifyBilledSummary({ billingProvider: "shopify", planTier: "none" })
        .planName
    ).toBe("No plan");
  });

  it("never treats a Shopify-billed plan as one the Whatching team granted", () => {
    const org = {
      subscriptionStatus: "active",
      planTier: "basic",
      billingProvider: "shopify"
    } as Organization;
    expect(isAdminGrantedPlan(org)).toBe(false);
    expect(isAdminGrantedPlan({ ...org, billingProvider: "razorpay" })).toBe(
      true
    );
  });

  it("points a Store add-on bought in Shopify to Shopify, not Razorpay", () => {
    const access = (
      addon: Partial<OrganizationStoreAccess["addon"]>
    ): OrganizationStoreAccess => ({
      available: true,
      reason: "addon",
      priceMonthly: 499,
      gstPercent: 18,
      addon: {
        status: "active",
        source: "shopify",
        paidThrough: later,
        cancelAtPeriodEnd: false,
        startsAt: null,
        checkoutUrl: null,
        graceUntil: null,
        grantedUntil: null,
        ...addon
      }
    });
    expect(storeAddonView(access({}), now)).toMatchObject({
      text: "On, billed through Shopify.",
      action: "shopify",
      actionLabel: "Manage in Shopify"
    });
    expect(
      storeAddonView(access({ status: "past_due", graceUntil: later }), now)
    ).toMatchObject({
      text: "Your Shopify bill is unpaid, so Shopify has paused the Store add-on. Your store keeps working until 28 Dec 2026.",
      action: "shopify",
      warning: true
    });
    expect(storeAddonView(access({ status: "cancelled" }), now)?.text).toBe(
      "Cancelled in Shopify, works until 28 Dec 2026."
    );
  });
});

describe("the billing screen inside Shopify", () => {
  const current = (extra: object) => ({
    current: {
      product: "basic_store" as const,
      status: "ACTIVE",
      trialEndsAt: null,
      currentPeriodEnd: later,
      ...extra
    }
  });

  it("says when the current subscription renews or its trial ends", () => {
    expect(shopifyCurrentLine(current({}), "basic_store", now)).toBe(
      "Renews 28 Dec 2026"
    );
    expect(
      shopifyCurrentLine(
        current({ trialEndsAt: "2026-12-05T10:00:00Z" }),
        "basic_store",
        now
      )
    ).toBe("Free trial until 5 Dec 2026");
    expect(shopifyCurrentLine(current({}), "pro_store", now)).toBe(null);
    expect(
      shopifyCurrentLine(current({ status: "PENDING" }), "basic_store", now)
    ).toBe(null);
  });

  it("cancels only a live subscription", () => {
    expect(canCancelShopifyBilling(current({}))).toBe(true);
    expect(canCancelShopifyBilling(current({ status: "FROZEN" }))).toBe(true);
    expect(canCancelShopifyBilling(current({ status: "CANCELLED" }))).toBe(
      false
    );
  });

  it("prices and lists the bundles", () => {
    expect(shopifyPriceLabel(2998)).toBe("₹2,998/month");
    expect(shopifyProductFeatures("basic_store")[0]).toMatch(/^Store included/);
    expect(shopifyProductFeatures("pro_store")).toContain(
      "Includes all Basic features"
    );
    expect(shopifyProductFeatures("store_addon")).toEqual([]);
  });

  it("knows when Shopify sent the merchant back", () => {
    expect(isShopifyBillingReturn("?billing=return&host=abc")).toBe(true);
    expect(isShopifyBillingReturn("?billing=tokens")).toBe(true);
    expect(isShopifyBillingReturn("?host=abc")).toBe(false);
  });
});
