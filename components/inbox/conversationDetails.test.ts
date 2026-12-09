import { describe, expect, it } from "vitest";

import { replyWindowChip } from "@/components/inbox/ConversationDetails";

describe("the reply window chip in the chat details", () => {
  it("says until when it's open", () => {
    const soon = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const chip = replyWindowChip({
      isOpen: true,
      expiresAt: soon,
      remainingMs: 1
    });
    expect(chip.isOpen).toBe(true);
    expect(chip.text).toMatch(/^Window open · until \d/);
  });

  it("says the day it closed, the exact time on hover", () => {
    const chip = replyWindowChip({
      isOpen: false,
      expiresAt: "2025-11-30T06:30:00.000Z",
      remainingMs: 0
    });
    expect(chip.text).toBe("Window closed · 30 Nov 2025");
    expect(chip.title).toMatch(/^Closed since 30 Nov 2025, /);
  });

  it("stays short without a time", () => {
    expect(replyWindowChip(undefined).text).toBe("Window closed");
    expect(
      replyWindowChip({ isOpen: true, expiresAt: null, remainingMs: 0 }).text
    ).toBe("Window open");
  });
});
