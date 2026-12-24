import { describe, expect, it } from "vitest";

import { recipientPageParams, recipientsCleared } from "@/lib/broadcastFunnel";

const now = Date.parse("2026-12-18T00:00:00Z");

describe("an old broadcast's cleared recipient list", () => {
  it("is cleared only when old, sent to people, and the list is empty", () => {
    const old = "2026-05-01T00:00:00Z";
    expect(
      recipientsCleared({ startedAt: old, statsTotal: 40, listTotal: 0, now })
    ).toBe(true);
    expect(
      recipientsCleared({ startedAt: old, statsTotal: 40, listTotal: 40, now })
    ).toBe(false);
    expect(
      recipientsCleared({
        startedAt: "2026-12-01T00:00:00Z",
        statsTotal: 40,
        listTotal: 0,
        now
      })
    ).toBe(false);
    expect(
      recipientsCleared({ startedAt: old, statsTotal: 0, listTotal: 0, now })
    ).toBe(false);
  });
});

describe("recipientPageParams", () => {
  it("sends the search text to the server, trimmed", () => {
    expect(
      recipientPageParams({
        page: 2,
        limit: 50,
        status: "failed",
        search: "  +91 98000 "
      })
    ).toEqual({
      page: 2,
      limit: 50,
      recipientStatus: "failed",
      q: "+91 98000"
    });
  });

  it("leaves out an empty search and the All filter", () => {
    expect(
      recipientPageParams({ page: 1, limit: 50, status: "", search: "   " })
    ).toEqual({ page: 1, limit: 50 });
  });
});
