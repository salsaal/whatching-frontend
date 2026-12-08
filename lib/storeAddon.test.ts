import { describe, expect, it } from "vitest";

import { plans } from "@/lib/billing";
import {
  needsPlanForStoreAddon,
  STORE_ADDON_WHAT,
  storeAddonCancelText,
  storeAddonPriceLabel,
  storeAddonView
} from "@/lib/storeAddon";
import type { OrganizationStoreAccess } from "@/stores/organizationStore";

const now = new Date("2026-11-29T10:00:00Z");
const later = "2026-12-28T10:00:00Z";
const earlier = "2026-11-01T10:00:00Z";

const access = (
  overrides: Partial<OrganizationStoreAccess> = {},
  addon: Partial<OrganizationStoreAccess["addon"]> = {}
): OrganizationStoreAccess => ({
  available: false,
  reason: null,
  priceMonthly: 499,
  priceIncludesGst: true,
  gstPercent: 18,
  ...overrides,
  addon: {
    status: "none",
    source: null,
    paidThrough: null,
    cancelAtPeriodEnd: false,
    startsAt: null,
    checkoutUrl: null,
    graceUntil: null,
    grantedUntil: null,
    ...addon
  }
});

const show = (value: OrganizationStoreAccess) => {
  const result = storeAddonView(value, now);
  return [result?.text, result?.actionLabel ?? null];
};

describe("the Store add-on card", () => {
  it("shows the price and what it covers, for any online store", () => {
    expect(storeAddonPriceLabel(access())).toBe("₹499/month incl. GST");
    expect(STORE_ADDON_WHAT).not.toMatch(/WooCommerce/);
  });

  it('adds "+ GST" only when the price doesn\'t include it', () => {
    expect(storeAddonPriceLabel(access({ priceIncludesGst: false }))).toBe(
      "₹499/month + GST"
    );
    expect(storeAddonPriceLabel(null)).toBe("₹499/month incl. GST");
  });

  it("takes the price from the API", () => {
    expect(storeAddonPriceLabel(access({ priceMonthly: 599 }))).toBe(
      "₹599/month incl. GST"
    );
    expect(show(access({ priceMonthly: 599 }))).toEqual([
      "Off. ₹599/month incl. GST.",
      "Add"
    ]);
  });

  it("follows each state of the review's table", () => {
    expect(show(access({ reason: "plan", available: true }))).toEqual([
      "Included in your plan.",
      null
    ]);
    // Buying from nothing happens on the Store page.
    const trial = storeAddonView(
      access({ reason: "trial", available: true }),
      now
    );
    expect(trial).toMatchObject({
      text: "Included in your trial. ₹499 a month after it if you keep it.",
      action: "store_page",
      actionLabel: "Keep it after the trial"
    });
    expect(
      show(
        access({ reason: "grant", available: true }, { grantedUntil: later })
      )
    ).toEqual([
      "Free until 28 Dec 2026. ₹499 a month after that if you keep it.",
      "Keep it after 28 Dec"
    ]);
    expect(
      show(
        access({}, { status: "pending", checkoutUrl: "https://rzp.io/i/abc" })
      )
    ).toEqual(["Payment not finished.", "Finish payment"]);
    expect(
      show(
        access({ reason: "addon" }, { status: "active", paidThrough: later })
      )
    ).toEqual(["₹499 · renews 28 Dec 2026.", "Cancel"]);
    expect(
      show(
        access(
          { reason: "addon" },
          { status: "active", paidThrough: later, cancelAtPeriodEnd: true }
        )
      )
    ).toEqual(["Works until 28 Dec 2026, won't renew.", "Turn back on"]);
    expect(
      show(
        access({ reason: "addon" }, { status: "cancelled", paidThrough: later })
      )
    ).toEqual(["Works until 28 Dec 2026, won't renew.", "Turn back on"]);
    expect(
      show(access({}, { status: "authenticated", startsAt: later }))
    ).toEqual(["₹499 a month from 28 Dec 2026.", "Cancel"]);
    expect(show(access())).toEqual(["Off. ₹499/month incl. GST.", "Add"]);
  });

  it("renews with the plan when bought mid-plan", () => {
    expect(
      show(
        access(
          { reason: "addon", available: true },
          { status: "authenticated", startsAt: later, startsWithPlan: true }
        )
      )
    ).toEqual(["₹499 · renews with your plan on 28 Dec 2026.", "Cancel"]);
    // Approved means paid through the renewal: cancelling keeps those days.
    expect(
      storeAddonCancelText(
        access(
          {},
          { status: "authenticated", startsAt: later, startsWithPlan: true }
        )
      )
    ).toBe("Your store keeps working until 28 Dec 2026; it won't renew.");
  });

  it("warns when a renewal didn't go through", () => {
    const result = storeAddonView(
      access({ reason: "addon" }, { status: "past_due", graceUntil: later }),
      now
    );
    expect(result).toMatchObject({
      text: "Payment didn't go through. Your store keeps working until 28 Dec 2026.",
      warning: true,
      action: "pay_now",
      actionLabel: "Pay now"
    });
  });

  it("is off once a cancelled add-on's paid month is over", () => {
    expect(
      show(access({}, { status: "cancelled", paidThrough: earlier }))
    ).toEqual(["Off. ₹499/month incl. GST.", "Add"]);
    expect(show(access({}, { status: "halted" }))[0]).toBe(
      "Off. ₹499/month incl. GST."
    );
  });

  it("shows an add-on bought during the trial instead of offering it again", () => {
    expect(
      show(
        access(
          { reason: "trial", available: true },
          { status: "authenticated", startsAt: later }
        )
      )
    ).toEqual(["₹499 a month from 28 Dec 2026.", "Cancel"]);
  });

  it("says what cancelling does", () => {
    expect(
      storeAddonCancelText(access({}, { status: "active", paidThrough: later }))
    ).toBe("Your store keeps working until 28 Dec 2026; it won't renew.");
    expect(
      storeAddonCancelText(
        access({}, { status: "authenticated", startsAt: later })
      )
    ).toBe(
      "It hasn't started yet, so it's cancelled now and you won't be charged."
    );
  });

  it("shows nothing before the backend sends storeAccess", () => {
    expect(storeAddonView(undefined)).toBe(null);
  });

  it("knows when a plan has to come first", () => {
    expect(needsPlanForStoreAddon({ planTier: "none" })).toBe(true);
    expect(needsPlanForStoreAddon({ planTier: "basic" })).toBe(false);
  });

  it("lists the store as included in Enterprise", () => {
    expect(plans.find((plan) => plan.id === "enterprise")?.features).toContain(
      "Store included"
    );
  });
});
