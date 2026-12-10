import { describe, expect, it } from "vitest";

import {
  dailyLimitOf,
  describeAudience,
  editableAudience,
  EMPTY_AUDIENCE,
  hasAudienceSelection,
  isDailyLimitWarning,
  LEFT_OUT_WORDS,
  leftOutLine,
  parseCount
} from "@/lib/broadcastAudience";

describe("broadcast audiences", () => {
  it("opens older tag and ad audiences as Filtered", () => {
    expect(
      editableAudience({ mode: "tags", tags: ["VIP"], tagMatch: "all" })
    ).toMatchObject({ mode: "filter", filter: { tagsAll: ["VIP"] } });
    expect(
      editableAudience({ mode: "tags", tags: ["VIP", "New"] })
    ).toMatchObject({ mode: "filter", filter: { tagsAny: ["VIP", "New"] } });
    expect(
      editableAudience({ mode: "campaign", campaignSourceIds: ["ad1"] })
    ).toMatchObject({ mode: "filter", filter: { adSourceIds: ["ad1"] } });
    expect(editableAudience({ mode: "tags", tags: [] }).mode).toBe("all");
    expect(editableAudience(null)).toEqual(EMPTY_AUDIENCE);
  });

  it("keeps a part send's size, but not who to leave out", () => {
    const copy = editableAudience({
      mode: "filter",
      filter: { activity: "quiet_30" },
      limit: 2000,
      order: "active_first",
      excludeIncludedInBroadcastId: "b1"
    });
    expect(copy).toMatchObject({
      mode: "filter",
      filter: { activity: "quiet_30" },
      limit: 2000,
      order: "active_first"
    });
    expect(copy.excludeIncludedInBroadcastId).toBeUndefined();
  });

  it("needs at least one filter in Filtered", () => {
    expect(hasAudienceSelection({ mode: "filter", filter: {} })).toBe(false);
    expect(
      hasAudienceSelection({ mode: "filter", filter: { tagsNone: ["X"] } })
    ).toBe(true);
  });

  it("describes a filter in the same words as its chips", () => {
    expect(
      describeAudience({
        mode: "filter",
        filter: { tagsAny: ["VIP"], activity: "never" }
      })
    ).toBe("Has VIP · Never messaged");
    expect(describeAudience({ mode: "tags", tags: ["VIP"] })).toBe(
      "Tags (any of): VIP"
    );
  });

  it("says who is left out only when someone is", () => {
    expect(leftOutLine({})).toBe("");
    expect(leftOutLine(undefined)).toBe("");
    expect(leftOutLine({ noNumber: 0, setAside: 0 })).toBe("");
  });

  it("states the total once, then why, biggest first", () => {
    // The owner's example (11 Dec), read as 345 + 1 + 1 + 343 before.
    expect(
      leftOutLine({ notAgreed: 1, notOnWhatsApp: 343, instagramOnly: 1 })
    ).toBe(
      "345 won't get it — 343 not on WhatsApp, 1 opted out, 1 Instagram only"
    );
    expect(leftOutLine({ notAgreed: 120, setAside: 50, offersOff: 18 })).toBe(
      "188 won't get it — 120 opted out, 50 set aside, 18 turned offers off"
    );
    expect(
      leftOutLine({ offersOff: 2, noNumber: 9, noPlan: 1200, setAside: 2 })
    ).toBe(
      "1,213 won't get it — 1,200 not in your sending list, 9 no phone number, 2 set aside, 2 turned offers off"
    );
  });

  it("doesn't count a single reason twice", () => {
    expect(leftOutLine({ noPlan: 1 })).toBe(
      "1 won't get it — not in your sending list"
    );
    expect(leftOutLine({ setAside: 50 })).toBe("50 won't get it — set aside");
  });

  it("says each reason in the owner's words", () => {
    const words = Object.fromEntries(LEFT_OUT_WORDS);
    expect(words).toEqual({
      notAgreed: "opted out",
      setAside: "set aside",
      offersOff: "turned offers off",
      notOnWhatsApp: "not on WhatsApp",
      instagramOnly: "Instagram only",
      noNumber: "no phone number",
      noPlan: "not in your sending list"
    });
    expect(leftOutLine({ instagramOnly: 3, noNumber: 2 })).toBe(
      "5 won't get it — 3 Instagram only, 2 no phone number"
    );
  });

  it("reads the daily limit from the server's warning", () => {
    const warning = {
      code: "META_LIMIT_EXCEEDED_WARNING",
      message: "This broadcast targets 4812 recipients…",
      limit: 2000
    };
    expect(isDailyLimitWarning(warning)).toBe(true);
    expect(isDailyLimitWarning("A plain line")).toBe(false);
    expect(dailyLimitOf(["A plain line", warning])).toBe(2000);
    expect(dailyLimitOf([{ code: "TEMPLATE_HEALTH" }])).toBeUndefined();
    expect(dailyLimitOf(undefined)).toBeUndefined();
  });

  it("reads how many people from what's typed", () => {
    expect(parseCount("2,000")).toBe(2000);
    expect(parseCount(" 150 ")).toBe(150);
    expect(parseCount("")).toBeUndefined();
    expect(parseCount("0")).toBeUndefined();
    expect(parseCount("2k")).toBeUndefined();
  });
});
