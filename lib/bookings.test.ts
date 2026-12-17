import { describe, expect, it } from "vitest";

import type {
  Booking,
  BookingSettings
} from "@/client-api/types/bookings.type";
import {
  addDays,
  bookingChatHref,
  bookingProblems,
  bookingSettingsOf,
  bookingsByDay,
  bookingWhat,
  clockText,
  dateKeyOf,
  dayHeading,
  newServiceId,
  nextRange,
  timeText,
  workspaceBookingZone
} from "@/lib/bookings";

const appointment = (
  extra: Partial<BookingSettings> = {}
): BookingSettings => ({
  mode: "appointment",
  services: [{ id: "service_1", name: "Haircut", minutes: 30 }],
  hours: { mon: [{ from: "10:00", to: "18:00" }] },
  stepMinutes: 30,
  capacity: 1,
  maxPartySize: 8,
  tableMinutes: 90,
  daysAhead: 30,
  minNoticeMinutes: 60,
  closedDates: [],
  timezone: "Asia/Kolkata",
  ...extra
});

const booking = (extra: Partial<Booking> = {}): Booking => ({
  id: "b1",
  formId: "f1",
  status: "booked",
  source: "whatsapp",
  startAt: "2026-12-14T12:00:00.000Z",
  endAt: "2026-12-14T12:30:00.000Z",
  when: "Mon 14 Dec, 5:30 pm",
  summary: "Haircut, Mon 14 Dec, 5:30 pm",
  serviceName: "Haircut",
  partySize: null,
  name: "Asha",
  phoneNumber: "+91 98765 43210",
  note: "",
  answers: [],
  contactId: "c1",
  conversationId: null,
  createdAt: "2026-12-12T08:00:00.000Z",
  ...extra
});

describe("booking settings checks", () => {
  it("passes good settings", () => {
    expect(bookingProblems(appointment())).toEqual([]);
  });

  it("says what's wrong in plain words", () => {
    expect(bookingProblems(appointment({ services: [] }))).toContain(
      "Add at least one service."
    );
    expect(bookingProblems(appointment({ hours: {} }))).toContain(
      "Open on at least one day."
    );
    expect(
      bookingProblems(
        appointment({ hours: { mon: [{ from: "18:00", to: "10:00" }] } })
      )[0]
    ).toMatch(/Monday: closing time must be after opening time/);
    expect(
      bookingProblems(
        appointment({
          hours: {
            tue: [
              { from: "10:00", to: "14:00" },
              { from: "13:00", to: "18:00" }
            ]
          }
        })
      )
    ).toContain("Tuesday: opening hours can’t overlap.");
    expect(bookingProblems(appointment({ capacity: Number.NaN }))).toContain(
      "How many at the same time must be between 1 and 200."
    );
  });

  it("catches a service longer than any opening hours", () => {
    expect(
      bookingProblems(
        appointment({
          services: [{ id: "service_1", name: "Colour", minutes: 480 }],
          hours: { mon: [{ from: "10:00", to: "12:00" }] }
        })
      )
    ).toContain(
      '"Colour" takes longer than your longest opening hours, so it could never be booked.'
    );
  });

  it("checks tables, not services, for a table form", () => {
    const table = appointment({
      mode: "table",
      services: [],
      maxPartySize: 60
    });
    expect(bookingProblems(table)).toEqual([
      "The largest party must be between 1 and 50."
    ]);
  });

  it("keeps the same shape so drafts compare as text", () => {
    const a = bookingSettingsOf(appointment());
    const b = bookingSettingsOf({
      ...appointment(),
      hours: { mon: [{ to: "18:00", from: "10:00" }] as never }
    });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.hours.sun).toEqual([]);
  });

  it("makes new ids and ranges", () => {
    expect(newServiceId(appointment())).toBe("service_2");
    expect(nextRange([])).toEqual({ from: "10:00", to: "18:00" });
    expect(nextRange([{ from: "12:00", to: "15:00" }])).toEqual({
      from: "16:00",
      to: "18:00"
    });
    expect(timeText("17:30")).toBe("5:30 pm");
    expect(timeText("10:00")).toBe("10 am");
  });
});

describe("the Bookings page", () => {
  it("reads dates in India time", () => {
    // 20:00 UTC is already the next day in India.
    expect(dateKeyOf("2026-12-13T20:00:00.000Z")).toBe("2026-12-14");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(dayHeading("2026-12-12", "2026-12-12")).toBe("Today");
    expect(dayHeading("2026-12-13", "2026-12-12")).toBe("Tomorrow");
    expect(dayHeading("2026-12-14", "2026-12-12")).toBe("Mon 14 Dec");
    expect(clockText("2026-12-14T12:00:00.000Z")).toBe("5:30 pm");
    expect(clockText("2026-12-14T04:30:00.000Z")).toBe("10 am");
  });

  it("groups by day in time order", () => {
    const days = bookingsByDay([
      booking({ id: "late", startAt: "2026-12-14T14:00:00.000Z" }),
      booking({ id: "next", startAt: "2026-12-15T05:00:00.000Z" }),
      booking({ id: "early", startAt: "2026-12-14T05:00:00.000Z" })
    ]);
    expect(days.map((day) => day.date)).toEqual(["2026-12-14", "2026-12-15"]);
    expect(days[0].bookings.map((item) => item.id)).toEqual(["early", "late"]);
  });

  it("says what was booked and where the chat is", () => {
    expect(bookingWhat(booking())).toBe("Haircut");
    expect(bookingWhat(booking({ serviceName: null, partySize: 4 }))).toBe(
      "4 people"
    );
    expect(bookingChatHref(booking())).toBe("/conversations?contact=c1");
    expect(bookingChatHref(booking({ conversationId: "v1" }))).toBe(
      "/conversations?conversation=v1"
    );
    expect(bookingChatHref(booking({ contactId: null }))).toBeNull();
  });
});

describe("a new booking form's time zone", () => {
  it("uses the business's zone, not UTC", () => {
    expect(workspaceBookingZone("Europe/London")).toBe("Europe/London");
    expect(workspaceBookingZone("UTC")).toBeNull();
    expect(workspaceBookingZone(null)).toBeNull();
  });
});
