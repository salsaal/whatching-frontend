import { describe, expect, it } from "vitest";

import type { Subscriber } from "@/client-api/types/subscribers.type";
import type { Tag } from "@/client-api/types/tags.type";
import {
  importStoppedText,
  bulkFilterFrom,
  combineImportResults,
  broadcastStatusOf,
  contactBroadcastStatus,
  contactSubtitle,
  contactTitle,
  importBatches,
  importResultMessage,
  orderTags,
  readImportRows,
  skippedByReason
} from "@/lib/contacts";

const contact = (extra: Partial<Subscriber>): Subscriber =>
  ({
    _id: "c1",
    orgId: "o",
    tags: [],
    isOptedIn: true,
    phoneNumber: "+447700900123",
    broadcastEligibility: "eligible",
    broadcastEligibilityMode: "auto",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...extra
  }) as Subscriber;

describe("the Broadcasts column", () => {
  it("names each reason in a word or two", () => {
    const label = (extra: Partial<Subscriber>) =>
      contactBroadcastStatus(contact(extra)).label;
    expect(label({})).toBe("Included");
    expect(label({ phoneNumber: undefined, instagramUserId: "1" })).toBe(
      "No WhatsApp number"
    );
    expect(label({ broadcastEligibilityMode: "excluded" })).toBe("Set aside");
    expect(label({ isOptedIn: false })).toBe("Opted out");
    expect(
      label({
        broadcastEligibility: "retained_only",
        broadcastEligibilityReason: "less_recent_than_plan_pool"
      })
    ).toBe("Needs a paid plan");
    expect(label({ offersStopped: true })).toBe("Offers stopped");
  });

  it("follows the server's status when it sends one", () => {
    const status = (extra: Partial<Subscriber>) =>
      broadcastStatusOf(contact(extra));
    expect(
      status({
        broadcastStatus: {
          state: "not_on_whatsapp",
          text: "WhatsApp says this number isn't on WhatsApp."
        }
      }).text
    ).toBe("WhatsApp says this number isn't on WhatsApp.");
    expect(
      contactBroadcastStatus(
        contact({
          broadcastStatus: {
            state: "no_plan",
            text: "Broadcasts and drips need a paid plan."
          }
        })
      ).label
    ).toBe("Needs a paid plan");
    // Offers stopped isn't part of it: they still get the rest.
    expect(
      contactBroadcastStatus(
        contact({
          offersStopped: true,
          broadcastStatus: {
            state: "included",
            text: "Gets broadcasts and drips."
          }
        })
      ).label
    ).toBe("Offers stopped");
  });

  it("works it out the same way from older servers' fields", () => {
    const status = (extra: Partial<Subscriber>) =>
      broadcastStatusOf(contact(extra));
    expect(status({}).text).toBe("Gets broadcasts and drips.");
    expect(
      status({
        broadcastEligibilityMode: "excluded",
        setAside: {
          at: null,
          reason: "manual",
          canComeBackAt: "2026-12-24T00:00:00.000Z"
        },
        isOptedIn: false
      })
    ).toEqual({
      state: "set_aside",
      text: "Set aside: doesn\u2019t get broadcasts or drips.",
      canComeBackAt: "2026-12-24T00:00:00.000Z"
    });
    expect(status({ isOptedIn: false }).text).toBe(
      "Hasn\u2019t agreed to get messages from you."
    );
    expect(status({ phoneNumber: undefined }).state).toBe("no_number");
    expect(
      status({
        broadcastEligibility: "retained_only",
        broadcastEligibilityReason: "not_whatsapp_reachable"
      }).state
    ).toBe("not_on_whatsapp");
  });
});

describe("who the contact is", () => {
  it("doesn't repeat the @username under itself", () => {
    const username = contact({
      phoneNumber: undefined,
      whatsappUsername: "emma.designs"
    });
    expect(contactTitle(username)).toBe("@emma.designs");
    expect(contactSubtitle(username)).toBe("");
    const named = contact({
      firstName: "Emma",
      lastName: "Brown",
      instagramUsername: "emma.b"
    });
    expect(contactTitle(named)).toBe("Emma Brown");
    expect(contactSubtitle(named)).toMatch(/@emma\.b/);
  });
});

describe("filters for 'all matching'", () => {
  it("sends only what's set, never 'all'", () => {
    expect(
      bulkFilterFrom({
        channel: "all",
        q: "  emma ",
        tags: [],
        broadcastEligibility: "all"
      })
    ).toEqual({ q: "emma" });
    expect(
      bulkFilterFrom({
        channel: "whatsapp",
        tags: ["VIP"],
        broadcastEligibility: "retained_only"
      })
    ).toEqual({
      channel: "whatsapp",
      tags: ["VIP"],
      broadcastEligibility: "retained_only"
    });
  });
});

describe("tags", () => {
  it("puts the person's own tags before Whatching's", () => {
    const tags = [
      { id: "1", name: "General", addedByWhatching: true },
      { id: "2", name: "VIP" },
      { id: "3", name: "Instagram", addedByWhatching: true },
      { id: "4", name: "Linen Shirt" }
    ] as Tag[];
    expect(orderTags(tags).map((tag) => tag.name)).toEqual([
      "VIP",
      "Linen Shirt",
      "General",
      "Instagram"
    ]);
  });
});

describe("reading an import file", () => {
  it("needs only a number; names and tags are optional", () => {
    const { rows, withoutNumber } = readImportRows([
      {
        Phone: "+44 7700 900123",
        "First name": "Emma",
        Tags: "VIP; Linen Shirt"
      },
      { "Phone number": 447700900124 },
      { Name: "Nobody" },
      { Phone: "" }
    ]);
    expect(rows).toEqual([
      {
        phoneNumber: "+44 7700 900123",
        firstName: "Emma",
        tags: ["VIP", "Linen Shirt"]
      },
      { phoneNumber: "447700900124" }
    ]);
    // A row with a name but no number counts; a blank line doesn't.
    expect(withoutNumber).toBe(1);
  });

  it("sends 10,000 rows at a time", () => {
    const batches = importBatches(Array.from({ length: 25_001 }, (_, i) => i));
    expect(batches.map((batch) => batch.length)).toEqual([
      10_000, 10_000, 5_001
    ]);
  });

  it("adds the batches up into one result", () => {
    const reply = (added: number, updated: number, skipped: number) => ({
      status: "success",
      message: "",
      data: {
        summary: {
          totalRows: 0,
          validRows: 0,
          newSubscribers: added,
          updatedSubscribers: updated,
          skippedRows: Array.from({ length: skipped }, () => ({
            reason: "invalid_phone_number"
          })),
          dryRun: true,
          currentSubscriberCount: 100,
          contactsAfterImport: 100 + added,
          subscriberLimit: 10_000
        }
      }
    });
    const totals = combineImportResults([reply(3, 1, 1), reply(2, 0, 0)]);
    expect(totals).toMatchObject({
      added: 5,
      updated: 1,
      skipped: 1,
      contactsAfterImport: 105,
      subscriberLimit: 10_000
    });
    expect(importResultMessage(totals)).toBe(
      "Imported 5 new contacts, updated 1, skipped 1."
    );
    expect(importResultMessage({ added: 1, updated: 0, skipped: 0 })).toBe(
      "Contact saved."
    );
    expect(skippedByReason(totals.skippedRows, 2)).toEqual([
      { reason: "missing_phone", text: "No phone number", count: 2 },
      {
        reason: "invalid_phone_number",
        text: "Not a phone number WhatsApp can use",
        count: 1
      }
    ]);
  });
});

describe("a big import that stopped part way", () => {
  it("says what was saved, why it stopped and what to do", () => {
    expect(importStoppedText(1000, 2500, "Contact limit reached")).toBe(
      "The import stopped after 1,000 of 2,500 rows. Those are saved. Contact limit reached. Import the same file again to add the rest. Saved contacts won't be added twice."
    );
  });
});
