import { describe, expect, it } from "vitest";

import { replyWindowText } from "@/components/inbox/ConversationDetails";

describe("the reply window in the chat details", () => {
  it("says until when it's open, or since when it's closed", () => {
    const soon = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    expect(
      replyWindowText({ isOpen: true, expiresAt: soon, remainingMs: 1 })
    ).toMatch(/^Open until \d/);
    expect(
      replyWindowText({
        isOpen: false,
        expiresAt: "2025-12-03T10:50:00.000Z",
        remainingMs: 0
      })
    ).toMatch(/^Closed since 3 Dec 2025, /);
    expect(replyWindowText(undefined)).toBe("Closed");
    expect(
      replyWindowText({ isOpen: true, expiresAt: null, remainingMs: 0 })
    ).toBe("Open");
  });
});
