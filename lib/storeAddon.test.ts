import { describe, expect, it } from "vitest";

import { plans } from "@/lib/billing";
import {
  needsPlanForStoreAddon,
  storeAddonCancelText,
  storeAddonDescription,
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
  it("shows the price and what it covers", () => {
    expect(storeAddonPriceLabel(access())).toBe("₹499/month incl. GST");
    expect(storeAddonDescription(access())).toBe(
      "Connect your WooCommerce store: order confirmations, cash-on-delivery confirmations and cart reminders on WhatsApp. ₹499/month incl. GST."
    );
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
      "Off.",
      "Add Store add-on, ₹599/month incl. GST"
    ]);
  });

  it("follows each state of the spec", () => {
    expect(show(access({ reason: "plan", available: true }))).toEqual([
      "Included in your plan.",
      null
    ]);
    expect(show(access({ reason: "trial", available: true }))).toEqual([
      "Included in your free trial. Add the Store add-on to keep it after the trial.",
      "Add"
    ]);
    expect(
      show(
        access({ reason: "grant", available: true }, { grantedUntil: later })
      )
    ).toEqual(["Free until 28 Dec 2026.", "Add"]);
    expect(
      show(
        access({}, { status: "pending", checkoutUrl: "https://rzp.io/i/abc" })
      )
    ).toEqual(["Payment not finished.", "Finish payment"]);
    expect(
      show(
        access({ reason: "addon" }, { status: "active", paidThrough: later })
      )
    ).toEqual(["On, renews 28 Dec 2026.", "Cancel"]);
    expect(
      show(
        access(
          { reason: "addon" },
          { status: "active", paidThrough: later, cancelAtPeriodEnd: true }
        )
      )
    ).toEqual(["Cancelled, works until 28 Dec 2026.", "Turn back on"]);
    expect(
      show(
        access({ reason: "addon" }, { status: "cancelled", paidThrough: later })
      )
    ).toEqual(["Cancelled, works until 28 Dec 2026.", "Turn back on"]);
    expect(
      show(access({}, { status: "authenticated", startsAt: later }))
    ).toEqual(["Starts on 28 Dec 2026.", "Cancel"]);
    expect(show(access())).toEqual([
      "Off.",
      "Add Store add-on, ₹499/month incl. GST"
    ]);
  });

  it("warns when a renewal didn't go through", () => {
    const result = storeAddonView(
      access({ reason: "addon" }, { status: "past_due", graceUntil: later }),
      now
    );
    expect(result).toMatchObject({
      text: "Your Store add-on payment didn't go through. Your store keeps working until 28 Dec 2026.",
      warning: true,
      action: "pay_now",
      actionLabel: "Pay now"
    });
  });

  it("is off once a cancelled add-on's paid month is over", () => {
    expect(
      show(access({}, { status: "cancelled", paidThrough: earlier }))
    ).toEqual(["Off.", "Add Store add-on, ₹499/month incl. GST"]);
    expect(show(access({}, { status: "halted" }))[0]).toBe("Off.");
  });

  it("shows an add-on bought during the trial instead of offering it again", () => {
    expect(
      show(
        access(
          { reason: "trial", available: true },
          { status: "authenticated", startsAt: later }
        )
      )
    ).toEqual(["Starts on 28 Dec 2026.", "Cancel"]);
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
