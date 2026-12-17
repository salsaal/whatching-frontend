import { describe, expect, it } from "vitest";

import { liveReplyWindow, msUntilWindowCloses } from "@/lib/replyWindow";

const now = Date.parse("2026-12-18T10:00:00.000Z");

describe("the reply window on screen", () => {
  it("closes once expiresAt has passed, without a reload", () => {
    const window = {
      isOpen: true,
      expiresAt: "2026-12-18T09:59:00.000Z",
      remainingMs: 60_000
    };
    expect(liveReplyWindow(window, now)).toEqual(
      expect.objectContaining({ isOpen: false, remainingMs: 0 })
    );
  });

  it("stays open until then, and says how long is left", () => {
    const window = {
      isOpen: true,
      expiresAt: "2026-12-18T11:00:00.000Z",
      remainingMs: 0
    };
    expect(liveReplyWindow(window, now).isOpen).toBe(true);
    expect(msUntilWindowCloses(window, now)).toBe(3_600_000);
  });

  it("leaves a closed or missing window alone", () => {
    const closed = { isOpen: false, expiresAt: null, remainingMs: 0 };
    expect(liveReplyWindow(closed, now)).toBe(closed);
    expect(liveReplyWindow(undefined, now)).toBeUndefined();
    expect(msUntilWindowCloses(closed, now)).toBeNull();
  });
});
