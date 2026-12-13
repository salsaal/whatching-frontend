import { describe, expect, it } from "vitest";

import { headlineText } from "@/components/overview/OverviewHeadline";

describe("the Overview headline", () => {
  it("says You're all caught up when nothing waits", () => {
    expect(
      headlineText({ isReady: true, canSeeChats: true, unread: 0, waiting: 0 })
    ).toBe("You're all caught up");
  });

  it("has no counts when chats wait (the cards show them)", () => {
    expect(
      headlineText({ isReady: true, canSeeChats: true, unread: 1, waiting: 1 })
    ).toBe("Some chats need you");
    expect(headlineText({ isReady: true, canSeeChats: true, waiting: 2 })).toBe(
      "Some chats need you"
    );
  });

  it("says Overview while loading or without chat access", () => {
    expect(headlineText({ isReady: false, canSeeChats: true })).toBe(
      "Overview"
    );
    expect(headlineText({ isReady: true, canSeeChats: false })).toBe(
      "Overview"
    );
  });
});
