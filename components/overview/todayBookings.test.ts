import { describe, expect, it } from "vitest";

import type { Booking } from "@/client-api/types/bookings.type";
import { bookingRowText } from "@/components/overview/TodayBookings";

const zone = "Asia/Kolkata";
const today = "2026-12-13";

const booking = (startAt: string, name: string): Booking => ({
  id: name,
  formId: "form_1",
  status: "booked",
  source: "whatsapp",
  startAt,
  endAt: startAt,
  when: "",
  summary: "",
  serviceName: "Call",
  partySize: null,
  name,
  phoneNumber: null,
  note: "",
  answers: [],
  contactId: null,
  conversationId: null,
  createdAt: startAt
});

describe("the Overview bookings row", () => {
  it("counts today with the next one when some are still to come", () => {
    expect(
      bookingRowText({
        todayCount: 4,
        nextToday: booking("2026-12-13T09:30:00Z", "Emma"),
        upcomingCount: 6,
        nextUpcoming: booking("2026-12-13T09:30:00Z", "Emma"),
        zone,
        today
      })
    ).toEqual({
      count: 4,
      label: "bookings today",
      line: "Next: 3 pm · Emma · Call"
    });
  });

  it("says No more bookings today once today's are over, never a count", () => {
    const row = bookingRowText({
      todayCount: 4,
      nextToday: null,
      upcomingCount: 1,
      nextUpcoming: booking("2026-12-15T06:30:00Z", "James"),
      zone,
      today
    });
    expect(row.count).toBeNull();
    expect(row.label).toBe("No more bookings today");
    expect(row.line).toBe(
      "4 earlier today. Next: Tue 15 Dec, 12 pm · James · Call"
    );
    expect(
      bookingRowText({
        todayCount: 1,
        nextToday: null,
        upcomingCount: 0,
        nextUpcoming: null,
        zone,
        today
      }).line
    ).toBe("1 earlier today. Nothing in the next 7 days.");
  });

  it("shows the week ahead when nothing was booked today", () => {
    expect(
      bookingRowText({
        todayCount: 0,
        nextToday: null,
        upcomingCount: 1,
        nextUpcoming: booking("2026-12-15T06:30:00Z", "James"),
        zone,
        today
      })
    ).toEqual({
      count: 1,
      label: "booking in the next 7 days",
      line: "None today. Next: Tue 15 Dec, 12 pm · James · Call"
    });
  });
});
