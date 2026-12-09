import { describe, expect, it } from "vitest";

import {
  dailyLimitOf,
  describeAudience,
  editableAudience,
  EMPTY_AUDIENCE,
  hasAudienceSelection,
  isDailyLimitWarning,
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
    expect(leftOutLine({ notAgreed: 120, setAside: 50, offersOff: 18 })).toBe(
      "188 left out: 120 haven't agreed · 50 set aside · 18 turned offers off"
    );
    expect(leftOutLine({ noPlan: 1, noNumber: 0 })).toBe(
      "1 left out: 1 not in your sending list"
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
