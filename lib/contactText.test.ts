import { describe, expect, it } from "vitest";

import {
  broadcastListLine,
  broadcastRestrictionText,
  contactDeleteNote,
  customFieldRows
} from "./contactText";
import { importContactLimitNote as importBroadcastListNote } from "./contactLimit";

describe("customFieldRows", () => {
  it("lists saved custom fields as text, skipping empty ones", () => {
    expect(
      customFieldRows({
        city: "Pune",
        orders: 3,
        vip: true,
        note: " ",
        missing: null
      })
    ).toEqual([
      ["city", "Pune"],
      ["orders", "3"],
      ["vip", "Yes"]
    ]);
  });

  it("is empty without custom fields", () => {
    expect(customFieldRows(undefined)).toEqual([]);
    expect(customFieldRows({})).toEqual([]);
  });
});

describe("broadcast list wording", () => {
  it("notes an import that goes past the contact limit", () => {
    expect(
      importBroadcastListNote({
        contactsAfterImport: 12400,
        subscriberLimit: 10000
      })
    ).toBe(
      "This import takes your sending list to 12,400; your plan includes 10,000. You'll have 7 days to set aside 2,400 or add contacts to your plan before new broadcasts stop."
    );
  });

  it("says nothing when the import fits or there's no limit", () => {
    expect(
      importBroadcastListNote({
        contactsAfterImport: 10000,
        subscriberLimit: 10000
      })
    ).toBeNull();
    expect(
      importBroadcastListNote({
        contactsAfterImport: 50,
        subscriberLimit: null
      })
    ).toBeNull();
    expect(importBroadcastListNote({ subscriberLimit: 10000 })).toBeNull();
    expect(importBroadcastListNote(undefined)).toBeNull();
  });

  it("counts who gets broadcasts", () => {
    expect(
      broadcastListLine({ broadcastEligible: 9800, whatsapp: 12000 })
    ).toBe("9,800 of 12,000 contacts get broadcasts");
    expect(broadcastListLine({ broadcastEligible: 0, whatsapp: 0 })).toBeNull();
    expect(broadcastListLine({ whatsapp: 5 })).toBeNull();
  });

  it("explains a contact left off the list", () => {
    expect(broadcastRestrictionText("awaiting_plan_capacity")).toBe(
      "Can't get broadcasts or drips right now."
    );
    expect(broadcastRestrictionText("less_recent_than_plan_pool")).toBe(
      "Can't get broadcasts or drips right now."
    );
  });
});

describe("contactDeleteNote", () => {
  it("says deleted contacts go for good after 30 days, unless they message first", () => {
    expect(contactDeleteNote(1)).toBe(
      "They're removed for good, with their chats, after 30 days. If they message you before then, they come back."
    );
    expect(contactDeleteNote(3)).toBe(
      "They're removed for good, with their chats, after 30 days. If one of them messages you before then, they come back."
    );
  });
});
