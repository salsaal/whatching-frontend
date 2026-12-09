import { describe, expect, it } from "vitest";

import {
  activityText,
  broadcastOptionText,
  clearRule,
  emptyRules,
  hasRules,
  ruleChips,
  rulesFromAudienceFilter,
  rulesToAudienceFilter,
  rulesToListParams,
  toggleTagIn
} from "@/lib/contactFilters";

describe("the Filter panel's rules", () => {
  it("sends one tag, has-all and has-any as the list wants them", () => {
    const rules = { ...emptyRules("any"), tags: ["VIP"] };
    expect(rulesToListParams(rules)).toEqual({ tags: ["VIP"] });
    expect(rulesToListParams({ ...rules, tags: ["VIP", "New"] })).toEqual({
      tagsAny: ["VIP", "New"]
    });
    expect(
      rulesToListParams({ ...rules, tags: ["VIP", "New"], tagMatch: "all" })
    ).toEqual({ tags: ["VIP", "New"] });
    expect(rulesToListParams(emptyRules())).toEqual({});
  });

  it("sends the other rules only when set", () => {
    expect(
      rulesToListParams({
        ...emptyRules(),
        tagsNone: ["Purchased"],
        adSourceIds: ["ad1"],
        broadcast: { id: "b1", result: "unread" },
        activity: "quiet_30"
      })
    ).toEqual({
      tagsNone: ["Purchased"],
      adSourceIds: ["ad1"],
      broadcastId: "b1",
      broadcastResult: "unread",
      activity: "quiet_30"
    });
  });

  it("saves and reads back an audience filter", () => {
    const rules = {
      ...emptyRules("all"),
      tags: ["VIP", "New"],
      tagsNone: ["Purchased"],
      broadcast: { id: "b1", result: "read" as const }
    };
    const filter = rulesToAudienceFilter(rules);
    expect(filter).toEqual({
      tagsAll: ["VIP", "New"],
      tagsNone: ["Purchased"],
      broadcast: { id: "b1", result: "read" }
    });
    expect(rulesFromAudienceFilter(filter)).toEqual(rules);
    expect(rulesFromAudienceFilter({ tagsAny: ["VIP"] })).toMatchObject({
      tags: ["VIP"],
      tagMatch: "any"
    });
    expect(hasRules(rulesFromAudienceFilter(null))).toBe(false);
  });

  it("keeps a tag in Has or Doesn't have, never both", () => {
    const has = toggleTagIn(emptyRules(), "tags", "VIP");
    expect(has.tags).toEqual(["VIP"]);
    const moved = toggleTagIn(has, "tagsNone", "vip");
    expect(moved).toMatchObject({ tags: [], tagsNone: ["vip"] });
    expect(toggleTagIn(moved, "tagsNone", "VIP").tagsNone).toEqual([]);
  });

  it("says each rule in plain words, one chip each", () => {
    const rules = {
      ...emptyRules("any"),
      tags: ["VIP", "New", "Old"],
      tagsNone: ["Purchased"],
      adSourceIds: ["ad1"],
      broadcast: { id: "b1", result: "unread" as const },
      activity: "quiet_30" as const
    };
    expect(
      ruleChips(rules, {
        adName: () => "Winter ad",
        broadcastName: "Diwali sale"
      }).map((chip) => chip.label)
    ).toEqual([
      "Has VIP, New or Old",
      "Doesn't have Purchased",
      'From "Winter ad"',
      'Didn\'t read "Diwali sale"',
      "Quiet for 30+ days"
    ]);
    expect(
      ruleChips({ ...rules, tagMatch: "all", adSourceIds: ["a", "b"] }).map(
        (chip) => chip.label
      )
    ).toEqual([
      "Has VIP, New and Old",
      "Doesn't have Purchased",
      "From 2 ads",
      "Didn't read a broadcast",
      "Quiet for 30+ days"
    ]);
    expect(clearRule(rules, "broadcast").broadcast).toBeNull();
  });

  it("names activity and broadcasts", () => {
    expect(activityText("messaged_7")).toBe("Messaged in the last 7 days");
    expect(activityText("never")).toBe("Never messaged");
    expect(
      broadcastOptionText({
        name: "Diwali sale",
        startedAt: "2026-12-03T06:30:00.000Z"
      })
    ).toBe("Diwali sale · 3 Dec");
    expect(broadcastOptionText({ name: "Draft" })).toBe("Draft");
  });
});
