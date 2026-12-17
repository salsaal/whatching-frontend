import { afterEach, describe, expect, it, vi } from "vitest";

import { formatDate, isAdminGrantedPlan } from "@/lib/billing";
import {
  canCancelShopifyBilling,
  hasLiveShopifyBilling,
  isShopifyBillingReturn,
  shopifyBilledSummary,
  shopifyCancelledByUnlinkText,
  shopifyCancelledLine,
  shopifyCancelledOnDelete,
  shopifyCurrentLine,
  shopifyManageUrl,
  shopifyNoChargeLine,
  shopifyPriceLabel,
  shopifyProductFeatures,
  shopifyUnlinkWarning,
  shopifyWorksUntil
} from "@/lib/shopifyBilling";
import { storeAddonView } from "@/lib/storeAddon";
import type {
  Organization,
  OrganizationStoreAccess
} from "@/stores/organizationStore";

const later = "2026-12-28T10:00:00Z";
const now = new Date("2026-11-29T10:00:00Z");

describe("Shopify billing in the web app", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("links to the Whatching app in the store's Shopify admin", () => {
    const shop = { shopifyBilling: { shopDomain: "asha-store.myshopify.com" } };
    // The app's Client ID, not its handle: dev and production differ.
    vi.stubEnv("NEXT_PUBLIC_SHOPIFY_API_KEY", "testclientid");
    expect(shopifyManageUrl(shop)).toBe(
      "https://admin.shopify.com/store/asha-store/apps/testclientid"
    );
    // No shop yet (or an odd one): Shopify admin asks which store.
    expect(shopifyManageUrl({ shopifyBilling: null })).toBe(
      "https://admin.shopify.com"
    );
    expect(
      shopifyManageUrl({ shopifyBilling: { shopDomain: "x/../evil.com" } })
    ).toBe("https://admin.shopify.com");
    // No Client ID in this build (or an odd one): the same.
    vi.stubEnv("NEXT_PUBLIC_SHOPIFY_API_KEY", "");
    expect(shopifyManageUrl(shop)).toBe("https://admin.shopify.com");
    vi.stubEnv("NEXT_PUBLIC_SHOPIFY_API_KEY", "abc/../x");
    expect(shopifyManageUrl(shop)).toBe("https://admin.shopify.com");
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
    // In Shopify's trial the period end is a month after it: one date,
    // the first charge.
    const trialEnd = new Date(Date.now() + 7 * 86_400_000).toISOString();
    expect(
      shopifyBilledSummary({
        billingProvider: "shopify",
        planTier: "pro",
        shopifyBilling: {
          status: "ACTIVE",
          trialEndsAt: trialEnd,
          currentPeriodEnd: new Date(Date.now() + 37 * 86_400_000).toISOString()
        }
      }).line
    ).toBe(`First charge on ${formatDate(trialEnd)}`);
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
      text: "Billed by Shopify.",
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

  it("cancels only an active subscription", () => {
    expect(canCancelShopifyBilling(current({}))).toBe(true);
    // Shopify cancels only active ones (the backend answers 409).
    expect(canCancelShopifyBilling(current({ status: "FROZEN" }))).toBe(false);
    expect(canCancelShopifyBilling(current({ status: "CANCELLED" }))).toBe(
      false
    );
    expect(hasLiveShopifyBilling(current({}))).toBe(true);
    expect(hasLiveShopifyBilling(current({ status: "FROZEN" }))).toBe(true);
    expect(hasLiveShopifyBilling(current({ status: "CANCELLED" }))).toBe(false);
  });

  it("prices and lists the bundles", () => {
    expect(shopifyPriceLabel(2998)).toBe("₹2,998/month");
    // Cart reminders are WooCommerce-only: never on a Shopify card.
    expect(shopifyProductFeatures("basic_store")).toEqual([
      "Order updates on WhatsApp: confirmed, shipped, cancelled",
      "Cash-on-delivery orders: the buyer confirms or cancels with one tap",
      "Up to 10,000 people in your sending list",
      "A shared inbox for you and 2 team members",
      "Chatbot and AI replies to common questions",
      "Keep using the WhatsApp Business app on your phone"
    ]);
    expect(shopifyProductFeatures("pro_store")).toEqual([
      "Everything in Basic + Store",
      "Up to 25,000 people in your sending list",
      "Up to 2 WhatsApp numbers",
      "You and 5 team members",
      "WhatsApp forms and bookings",
      "Instagram replies and automations"
    ]);
    expect(
      [
        ...shopifyProductFeatures("basic_store"),
        ...shopifyProductFeatures("pro_store")
      ].join(" ")
    ).not.toMatch(/cart reminder/i);
    expect(shopifyProductFeatures("store_addon")).toEqual([]);
  });

  it("says what a cancelled subscription still gives", () => {
    const cancelled = current({ status: "CANCELLED" });
    expect(shopifyCancelledLine(cancelled, "basic_store", now)).toBe(
      "Cancelled, works until 28 Dec 2026"
    );
    expect(shopifyCancelledLine(cancelled, "pro_store", now)).toBe(null);
    expect(shopifyCancelledLine(current({}), "basic_store", now)).toBe(null);
    // Once the paid time is over, it's a fresh choice.
    expect(
      shopifyCancelledLine(cancelled, "basic_store", new Date("2027-01-02"))
    ).toBe(null);
  });

  it("words the days before Shopify charges", () => {
    expect(shopifyNoChargeLine(7)).toBe("No charge for the first 7 days");
    expect(shopifyNoChargeLine(1)).toBe("No charge for the first day");
    expect(shopifyNoChargeLine(0)).toBe(null);
  });

  it("ends a cancel in the free trial at the trial's end", () => {
    const inTrial = {
      trialEndsAt: "2026-12-05T10:00:00Z",
      currentPeriodEnd: "2027-01-04T10:00:00Z"
    };
    expect(shopifyWorksUntil(inTrial, now)).toBe(inTrial.trialEndsAt);
    expect(shopifyWorksUntil(inTrial, new Date("2026-12-10"))).toBe(
      inTrial.currentPeriodEnd
    );
    expect(shopifyWorksUntil({ currentPeriodEnd: later }, now)).toBe(later);
    expect(shopifyWorksUntil(null, now)).toBe(null);
  });

  it("warns that unlinking cancels a live Shopify subscription", () => {
    expect(
      shopifyUnlinkWarning({ status: "ACTIVE", currentPeriodEnd: later }, now)
    ).toBe(
      "This also cancels your Shopify subscription. Everything keeps working until 28 Dec 2026."
    );
    expect(
      shopifyUnlinkWarning(
        { status: "CANCELLED", currentPeriodEnd: later },
        now
      )
    ).toBe(null);
    expect(shopifyUnlinkWarning(null, now)).toBe(null);
    expect(
      shopifyCancelledByUnlinkText({ cancelled: true, paidUntil: later })
    ).toBe(
      "Your Shopify subscription is cancelled. Everything keeps working until 28 Dec 2026."
    );
    expect(
      shopifyCancelledByUnlinkText({ cancelled: false, paidUntil: null })
    ).toBe(null);
  });

  it("knows deleting the workspace cancels its Shopify subscription", () => {
    expect(
      shopifyCancelledOnDelete({ shopifyBilling: { status: "ACTIVE" } })
    ).toBe(true);
    expect(
      shopifyCancelledOnDelete({ shopifyBilling: { status: "FROZEN" } })
    ).toBe(true);
    expect(
      shopifyCancelledOnDelete({ shopifyBilling: { status: "CANCELLED" } })
    ).toBe(false);
    expect(shopifyCancelledOnDelete({ shopifyBilling: null })).toBe(false);
  });

  it("knows when Shopify sent the merchant back", () => {
    expect(isShopifyBillingReturn("?billing=return&host=abc")).toBe(true);
    expect(isShopifyBillingReturn("?billing=tokens")).toBe(true);
    expect(isShopifyBillingReturn("?host=abc")).toBe(false);
  });
});
