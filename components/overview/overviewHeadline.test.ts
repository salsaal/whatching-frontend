import { describe, expect, it } from "vitest";

import { headlineParts } from "@/components/overview/OverviewHeadline";

describe("the Overview headline", () => {
  it("says what needs you, most pressing first", () => {
    expect(
      headlineParts({
        unread: 3,
        waiting: 1,
        sending: "Diwali offer",
        bookingsToday: 4
      }).join(" · ")
    ).toBe(
      "3 unread chats · 1 waiting for a person · Diwali offer is sending · 4 bookings today"
    );
  });

  it("is empty when nothing needs you, and counts one in the singular", () => {
    expect(headlineParts({ unread: 0, waiting: 0 })).toEqual([]);
    expect(headlineParts({ unread: 1, bookingsToday: 1 })).toEqual([
      "1 unread chat",
      "1 booking today"
    ]);
  });
});
