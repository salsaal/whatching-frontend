import { describe, expect, it } from "vitest";

import {
  dailyLimit,
  dailyLimitText,
  messageSourceSlices,
  periodWords
} from "@/lib/analyticsResults";

const number = (count: number | null, scope = "business_portfolio") => ({
  id: String(Math.random()),
  displayPhoneNumber: "+91 98000 00000",
  isDefault: false,
  qualityRating: null,
  lastHealthCheckAt: null,
  messagingLimitCount: count,
  messagingLimitScope: scope
});

describe("the period in words", () => {
  it("says Today and yesterday for 1d", () => {
    expect(periodWords({ key: "1d", days: 1 })).toEqual({
      title: "Today",
      before: "yesterday",
      compared: "Compared with yesterday"
    });
  });
  it("says Last 30 days otherwise", () => {
    const words = periodWords({ key: "30d", days: 30 });
    expect(words.title).toBe("Last 30 days");
    expect(words.compared).toBe("Compared with the 30 days before");
  });
});

describe("who sent messages", () => {
  it("names them plainly and adds up to everything sent", () => {
    const slices = messageSourceSlices({
      bot: 10,
      agent: 5,
      broadcast: 100,
      drip: 7,
      store: 3,
      other: 0
    });
    expect(slices.map((slice) => slice.name)).toEqual([
      "Bot",
      "Your team",
      "Broadcasts",
      "Drips",
      "Store messages"
    ]);
    expect(slices.reduce((sum, slice) => sum + slice.value, 0)).toBe(125);
  });
  it("leaves out drips, Store and Other with none (and older servers)", () => {
    expect(
      messageSourceSlices({ bot: 1, agent: 0, broadcast: 0 }).map(
        (slice) => slice.key
      )
    ).toEqual(["bot", "agent", "broadcast"]);
  });
});

describe("the daily limit", () => {
  it("one number", () => {
    const limit = dailyLimit({ phoneNumbers: [number(1000)] });
    expect(limit).toEqual({ value: "1,000", note: null });
    expect(dailyLimitText(limit)).toBe(
      "People you can message first each day: 1,000"
    );
  });
  it("several numbers share the business's limit", () => {
    const limit = dailyLimit({ phoneNumbers: [number(1000), number(1000)] });
    expect(dailyLimitText(limit)).toBe(
      "People you can message first each day: 1,000 · shared by all your numbers"
    );
  });
  it("no limit, and no figure yet", () => {
    expect(
      dailyLimitText(
        dailyLimit({
          messagingLimit: { tier: null, limit: null, isUnlimited: true },
          phoneNumbers: [number(null)]
        })
      )
    ).toBe("No daily limit on new chats");
    expect(dailyLimitText(dailyLimit({ phoneNumbers: [number(null)] }))).toBe(
      null
    );
  });
});
