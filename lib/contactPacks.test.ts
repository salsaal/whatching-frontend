import { describe, expect, it } from "vitest";

import type { ContactPackOffer } from "@/client-api/types/organizations.type";
import {
  addContactsLabel,
  addOnsToRestoreText,
  addPacksLabel,
  contactPacksEndText,
  contactPacksIntro,
  contactPacksLine,
  fewerPacksWarning,
  packsSizeAndPrice
} from "@/lib/contactPacks";

const offer = (
  overrides: Partial<ContactPackOffer> = {}
): ContactPackOffer => ({
  packSize: 5000,
  priceLabel: "₹499/month incl. GST",
  pricePaise: 49900,
  max: 2,
  inForce: 0,
  renewing: 0,
  renewsAt: "2027-01-09T06:00:00.000Z",
  endsAt: null,
  pendingCheckout: null,
  granted: null,
  canBuy: true,
  message: null,
  needsBillingProfile: false,
  ...overrides
});

describe("contact packs in plain words", () => {
  it("offers them", () => {
    expect(contactPacksIntro(offer())).toBe(
      "+5,000 contacts in your sending list, ₹499/month incl. GST."
    );
    expect(
      addContactsLabel({ packSize: 5000, priceLabel: "₹499/month incl. GST" })
    ).toBe("Add 5,000 contacts (₹499/month)");
    expect(addContactsLabel(null)).toBe("Add 5,000 contacts (₹499/month)");
    expect(packsSizeAndPrice(2, offer())).toBe("+10,000 contacts · ₹998/month");
    expect(contactPacksLine(offer())).toBeNull();
  });

  it("sums up the packs there are", () => {
    expect(contactPacksLine(offer({ inForce: 2, renewing: 2 }))).toBe(
      "2 contact packs · +10,000 contacts · ₹998/month · renews with your plan"
    );
    // Fewer from the next renewal.
    expect(contactPacksLine(offer({ inForce: 2, renewing: 1 }))).toBe(
      "2 contact packs · +10,000 contacts · from 9 Jan 2027: 1 contact pack, ₹499/month"
    );
    // Removed, still paid.
    const ending = offer({
      inForce: 1,
      renewing: 0,
      endsAt: "2027-01-09T06:00:00.000Z"
    });
    expect(contactPacksLine(ending)).toBe("1 contact pack · +5,000 contacts");
    expect(contactPacksEndText(ending)).toBe(
      "Your contact packs end on 9 Jan 2027."
    );
    expect(
      contactPacksLine(
        offer({
          inForce: 1,
          granted: { quantity: 1, until: "2027-02-01T00:00:00.000Z" }
        })
      )
    ).toBe(
      "1 contact pack from Whatching · +5,000 contacts · until 1 Feb 2027"
    );
  });

  it("warns when fewer packs would put the sending list over", () => {
    const limit = { limit: 20000, counted: 18000 };
    expect(fewerPacksWarning(limit, offer({ inForce: 2 }), 1)).toBe(
      "Your sending list has 18,000 contacts; after this it includes 15,000. You'll have 7 days to set aside 3,000."
    );
    expect(fewerPacksWarning(limit, offer({ inForce: 2 }), 2)).toBe("");
    expect(
      fewerPacksWarning(
        { limit: 20000, counted: 9000 },
        offer({ inForce: 2 }),
        0
      )
    ).toBe("");
    expect(
      fewerPacksWarning({ limit: null, counted: 1 }, offer({ inForce: 2 }), 0)
    ).toBe("");
  });
});

describe("adding back what cancelling stopped", () => {
  it("words it for what applies", () => {
    expect(addOnsToRestoreText({ storeAddon: true, contactPacks: 3 })).toBe(
      "Your Store add-on and 3 contact packs stopped when you cancelled. Add them back?"
    );
    expect(addOnsToRestoreText({ storeAddon: true, contactPacks: 1 })).toBe(
      "Your Store add-on and 1 contact pack stopped when you cancelled. Add them back?"
    );
    expect(addOnsToRestoreText({ storeAddon: true, contactPacks: 0 })).toBe(
      "Your Store add-on stopped when you cancelled. Add it back?"
    );
    expect(addOnsToRestoreText({ storeAddon: false, contactPacks: 4 })).toBe(
      "Your 4 contact packs stopped when you cancelled. Add them back?"
    );
    expect(addPacksLabel(1)).toBe("Add contact pack");
    expect(addPacksLabel(2)).toBe("Add 2 contact packs");
  });
});
