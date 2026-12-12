import { describe, expect, it } from "vitest";

import { editTimeText, nextEditAfter } from "@/lib/templateEditLimits";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const NOW = new Date("2026-12-12T10:00:00Z").getTime();
const ago = (ms: number) => new Date(NOW - ms).toISOString();

describe("WhatsApp's edit limits on an approved template", () => {
  it("allows an edit with no recent edits, or when not approved", () => {
    expect(nextEditAfter({ status: "APPROVED" }, NOW)).toBe(null);
    expect(
      nextEditAfter({ status: "REJECTED", approvedEditTimes: [ago(HOUR)] }, NOW)
    ).toBe(null);
    expect(
      nextEditAfter(
        { status: "APPROVED", approvedEditTimes: [ago(DAY + 1)] },
        NOW
      )
    ).toBe(null);
  });

  it("waits a day after the last edit", () => {
    expect(
      nextEditAfter(
        { status: "APPROVED", approvedEditTimes: [ago(2 * HOUR)] },
        NOW
      )?.toISOString()
    ).toBe(new Date(NOW + 22 * HOUR).toISOString());
  });

  it("waits 30 days after the 10th-newest edit", () => {
    // Ten edits, two days apart, the newest 2 days ago: the 10th-newest
    // was 20 days ago, so 10 more days.
    const times = Array.from({ length: 10 }, (_, i) => ago((2 + 2 * i) * DAY));
    expect(
      nextEditAfter(
        { status: "APPROVED", approvedEditTimes: times },
        NOW
      )?.toISOString()
    ).toBe(new Date(NOW + 10 * DAY).toISOString());
  });

  it("words the time as the server does", () => {
    expect(editTimeText(new Date(2026, 11, 13, 14, 15))).toBe(
      "13 Dec, 2:15 pm"
    );
  });
});
