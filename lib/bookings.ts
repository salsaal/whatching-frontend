// Bookings: the rules for a booking form's settings (the backend's
// bookingAvailability.ts, with its words, so the editor can say a problem
// before saving), and how the Bookings page reads. Pure and tested.

import type {
  Booking,
  BookingSettings,
  BookingStatus,
  OpeningRange,
  Weekday
} from "@/client-api/types/bookings.type";

export const BOOKING_LIMITS = {
  services: 20,
  serviceName: 30,
  serviceMinutes: { min: 5, max: 480 },
  steps: [15, 30, 60],
  capacity: { min: 1, max: 200 },
  maxPartySize: { min: 1, max: 50 },
  tableMinutes: { min: 30, max: 300 },
  daysAhead: { min: 1, max: 90 },
  minNoticeMinutes: { min: 0, max: 48 * 60 },
  rangesPerDay: 3,
  closedDates: 100
} as const;

export const WEEKDAYS: Array<{ day: Weekday; label: string; short: string }> = [
  { day: "mon", label: "Monday", short: "Mon" },
  { day: "tue", label: "Tuesday", short: "Tue" },
  { day: "wed", label: "Wednesday", short: "Wed" },
  { day: "thu", label: "Thursday", short: "Thu" },
  { day: "fri", label: "Friday", short: "Fri" },
  { day: "sat", label: "Saturday", short: "Sat" },
  { day: "sun", label: "Sunday", short: "Sun" }
];

/** Shortest-notice choices; a saved value that isn't one is kept as is. */
export const NOTICE_CHOICES: Array<{ minutes: number; label: string }> = [
  { minutes: 0, label: "None" },
  { minutes: 30, label: "30 minutes" },
  { minutes: 60, label: "1 hour" },
  { minutes: 120, label: "2 hours" },
  { minutes: 240, label: "4 hours" },
  { minutes: 720, label: "12 hours" },
  { minutes: 1440, label: "1 day" },
  { minutes: 2880, label: "2 days" }
];

export const noticeLabel = (minutes: number) =>
  NOTICE_CHOICES.find((choice) => choice.minutes === minutes)?.label ||
  `${minutes} minutes`;

/** Same shape and key order every time, so drafts compare as text. */
export const bookingSettingsOf = (
  settings: BookingSettings
): BookingSettings => ({
  mode: settings.mode,
  services: (settings.services || []).map(({ id, name, minutes }) => ({
    id,
    name,
    minutes
  })),
  hours: Object.fromEntries(
    WEEKDAYS.map(({ day }) => [
      day,
      (settings.hours?.[day] || []).map(({ from, to }) => ({ from, to }))
    ])
  ),
  stepMinutes: settings.stepMinutes,
  capacity: settings.capacity,
  maxPartySize: settings.maxPartySize,
  tableMinutes: settings.tableMinutes,
  daysAhead: settings.daysAhead,
  minNoticeMinutes: settings.minNoticeMinutes,
  closedDates: [...(settings.closedDates || [])],
  timezone: settings.timezone,
  reminderHoursBefore: settings.reminderHoursBefore ?? 24
});

/** The reminder choices: the only ones the server takes. */
export const REMINDER_CHOICES = [
  { hours: 24, label: "1 day before" },
  { hours: 2, label: "2 hours before" },
  { hours: 0, label: "Off" }
] as const;

/** The button under a reminder; tapping it cancels the booking. */
export const CANT_MAKE_IT = "I can’t make it";

/** The reminder customers get, with their name and booking filled in. */
export const reminderText = (name: string, summary: string) =>
  `Hi ${name}, a reminder of your booking: ${summary}. Reply here if you need to change anything.`;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMinutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

const outside = (
  what: string,
  value: number,
  range: { min: number; max: number }
) =>
  !Number.isInteger(value) || value < range.min || value > range.max
    ? `${what} must be between ${range.min} and ${range.max}.`
    : null;

/** The first problems with booking settings, in the backend's words. */
export const bookingProblems = (settings: BookingSettings): string[] => {
  const problems: string[] = [];
  const isTable = settings.mode === "table";

  if (!isTable) {
    if (!settings.services.length) problems.push("Add at least one service.");
    if (settings.services.length > BOOKING_LIMITS.services) {
      problems.push(`Add at most ${BOOKING_LIMITS.services} services.`);
    }
    settings.services.forEach((service, index) => {
      const name = service.name.trim();
      if (!name) {
        problems.push(`Service ${index + 1} needs a name.`);
        return;
      }
      if (name.length > BOOKING_LIMITS.serviceName) {
        problems.push(
          `"${name}" can be at most ${BOOKING_LIMITS.serviceName} characters.`
        );
      }
      const minutes = outside(
        `How long "${name}" takes (minutes)`,
        service.minutes,
        BOOKING_LIMITS.serviceMinutes
      );
      if (minutes) problems.push(minutes);
    });
  }

  let open = false;
  let longest = 0;
  for (const { day, label } of WEEKDAYS) {
    const ranges = settings.hours[day] || [];
    if (ranges.length) open = true;
    if (ranges.length > BOOKING_LIMITS.rangesPerDay) {
      problems.push(
        `Add at most ${BOOKING_LIMITS.rangesPerDay} time ranges a day.`
      );
    }
    const sorted: OpeningRange[] = [];
    for (const range of ranges) {
      if (!TIME.test(range.from) || !TIME.test(range.to)) {
        problems.push(`${label}: opening hours need a start and an end time.`);
        continue;
      }
      if (toMinutes(range.to) <= toMinutes(range.from)) {
        problems.push(
          `${label}: closing time must be after opening time (${range.from}–${range.to}).`
        );
        continue;
      }
      longest = Math.max(longest, toMinutes(range.to) - toMinutes(range.from));
      sorted.push(range);
    }
    sorted.sort((a, b) => toMinutes(a.from) - toMinutes(b.from));
    for (let i = 1; i < sorted.length; i += 1) {
      if (toMinutes(sorted[i].from) < toMinutes(sorted[i - 1].to)) {
        problems.push(`${label}: opening hours can’t overlap.`);
        break;
      }
    }
  }
  if (!open) problems.push("Open on at least one day.");

  const numbers: Array<[string, number, { min: number; max: number }]> = [
    [
      isTable ? "How many tables" : "How many at the same time",
      settings.capacity,
      BOOKING_LIMITS.capacity
    ],
    ["How many days ahead", settings.daysAhead, BOOKING_LIMITS.daysAhead]
  ];
  if (isTable) {
    numbers.push(
      ["The largest party", settings.maxPartySize, BOOKING_LIMITS.maxPartySize],
      [
        "How long a table is kept (minutes)",
        settings.tableMinutes,
        BOOKING_LIMITS.tableMinutes
      ]
    );
  }
  for (const [what, value, range] of numbers) {
    const problem = outside(what, value, range);
    if (problem) problems.push(problem);
  }

  if (!isTable && open) {
    const tooLong = settings.services.find(
      (service) => service.name.trim() && service.minutes > longest
    );
    if (tooLong) {
      problems.push(
        `"${tooLong.name.trim()}" takes longer than your longest opening hours, so it could never be booked.`
      );
    }
  }
  if (settings.closedDates.length > BOOKING_LIMITS.closedDates) {
    problems.push(`Add at most ${BOOKING_LIMITS.closedDates} closed dates.`);
  }
  return problems;
};

/** A new service id the backend accepts, not used yet. */
export const newServiceId = (settings: BookingSettings) => {
  const ids = new Set(settings.services.map((service) => service.id));
  let n = settings.services.length + 1;
  while (ids.has(`service_${n}`)) n += 1;
  return `service_${n}`;
};

/** The next range after the day's last one (or 10:00–18:00). */
export const nextRange = (ranges: OpeningRange[]): OpeningRange => {
  const last = ranges[ranges.length - 1];
  if (!last || !TIME.test(last.to)) return { from: "10:00", to: "18:00" };
  const start = Math.min(toMinutes(last.to) + 60, 22 * 60);
  const end = Math.min(start + 120, 23 * 60 + 59);
  const text = (minutes: number) =>
    `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  return { from: text(start), to: text(end) };
};

/** "10:00" → "10 am", "17:30" → "5:30 pm". */
export const timeText = (time: string) => {
  if (!TIME.test(time)) return time;
  const hours = Number(time.slice(0, 2));
  const minutes = time.slice(3, 5);
  const suffix = hours < 12 ? "am" : "pm";
  const twelve = hours % 12 || 12;
  return minutes === "00"
    ? `${twelve} ${suffix}`
    : `${twelve}:${minutes} ${suffix}`;
};

/** "Mon–Sat 10 am–8 pm" style line for a form card or the page. */
export const hoursLine = (settings: BookingSettings) => {
  const open = WEEKDAYS.filter(({ day }) => (settings.hours[day] || []).length);
  if (!open.length) return "Closed every day";
  return `Open ${open.map(({ short }) => short).join(", ")}`;
};

// ---- The Bookings page ------------------------------------------------------

/**
 * The zone a new booking form should use: the workspace's, unless it has
 * none or is still on UTC (the server starts forms on India time).
 */
export const workspaceBookingZone = (timezone?: string | null) =>
  timezone && !["UTC", "Etc/UTC", "GMT", "Etc/GMT"].includes(timezone)
    ? timezone
    : null;

/** Until the server says which zone (GET /bookings timezone). */
export const BOOKING_ZONE = "Asia/Kolkata";

/** "2026-12-12" for a moment, in the business's time. */
export const dateKeyOf = (moment: Date | string, timeZone = BOOKING_ZONE) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date(moment));

/** Days after (or before) a date key. */
export const addDays = (dateKey: string, days: number) => {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

/** "Sat 14 Dec" for a date key. */
export const dayText = (dateKey: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short"
  }).format(new Date(`${dateKey}T00:00:00Z`));

/** "Today", "Tomorrow", "Yesterday" or "Sat 14 Dec". */
export const dayHeading = (dateKey: string, today: string) => {
  if (dateKey === today) return "Today";
  if (dateKey === addDays(today, 1)) return "Tomorrow";
  if (dateKey === addDays(today, -1)) return "Yesterday";
  return dayText(dateKey);
};

/** "5:30 pm" for a moment, in the business's time. */
export const clockText = (moment: Date | string, timeZone = BOOKING_ZONE) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true
  })
    .format(new Date(moment))
    .replace(
      /\s?([ap])\.?m\.?/i,
      (_, letter: string) => ` ${letter.toLowerCase()}m`
    )
    .replace(":00 ", " ");

/** Bookings by day (date key), in time order. */
export const bookingsByDay = (bookings: Booking[], timeZone = BOOKING_ZONE) => {
  const days = new Map<string, Booking[]>();
  const sorted = [...bookings].sort(
    (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
  );
  for (const booking of sorted) {
    const key = dateKeyOf(booking.startAt, timeZone);
    days.set(key, [...(days.get(key) || []), booking]);
  }
  return [...days.entries()].map(([date, items]) => ({
    date,
    bookings: items
  }));
};

export const STATUS_LABEL: Record<BookingStatus, string> = {
  booked: "Booked",
  done: "Done",
  no_show: "Didn't come",
  cancelled: "Cancelled"
};

/** What a booking is for: "Haircut", "4 people", or nothing. */
export const bookingWhat = (booking: Booking) => {
  const parts: string[] = [];
  if (booking.serviceName) parts.push(booking.serviceName);
  if (booking.partySize) {
    parts.push(
      booking.partySize === 1 ? "1 person" : `${booking.partySize} people`
    );
  }
  return parts.join(" · ");
};

/** Counts for the page's top line; cancelled ones aren't counted. */
export const bookingCounts = (bookings: Booking[]) => {
  const counts = { booked: 0, done: 0, no_show: 0, cancelled: 0 };
  for (const booking of bookings) counts[booking.status] += 1;
  return counts;
};

/** Where Open chat goes: the chat, the contact's chat, or nowhere. */
export const bookingChatHref = (booking: Booking) => {
  if (booking.conversationId) {
    return `/conversations?conversation=${encodeURIComponent(booking.conversationId)}`;
  }
  if (booking.contactId) {
    return `/conversations?contact=${encodeURIComponent(booking.contactId)}`;
  }
  return null;
};

/**
 * Today at a glance for one form: how many are still to come or done
 * (not cancelled) and the next one from now, for the Forms cards and
 * the Overview.
 */
export const todaySummary = (
  bookings: Booking[],
  formId: string | null,
  now: Date = new Date()
) => {
  const live = bookings.filter(
    (item) =>
      item.status !== "cancelled" && (formId === null || item.formId === formId)
  );
  const next = live
    .filter(
      (item) =>
        item.status === "booked" &&
        new Date(item.startAt).getTime() >= now.getTime()
    )
    .sort((a, b) => a.startAt.localeCompare(b.startAt))[0];
  return { count: live.length, next: next || null };
};

/** Bookings still to come (booked, from now) in a list, and the first. */
export const upcomingSummary = (
  bookings: Booking[],
  formId: string | null,
  now: Date = new Date()
) => {
  const ahead = bookings
    .filter(
      (item) =>
        item.status === "booked" &&
        (formId === null || item.formId === formId) &&
        new Date(item.startAt).getTime() >= now.getTime()
    )
    .sort((a, b) => a.startAt.localeCompare(b.startAt));
  return { count: ahead.length, next: ahead[0] || null };
};

/** "Today, 5:30 pm", "Tomorrow, 12 pm" or "Tue 15 Dec, 12 pm". */
export const whenText = (
  moment: string,
  today: string,
  timeZone = BOOKING_ZONE
) =>
  `${dayHeading(dateKeyOf(moment, timeZone), today)}, ${clockText(moment, timeZone)}`;

/**
 * "3 today · next 5:30 pm", "2 today", or on a quiet day what's next:
 * "None today · next Tue 15 Dec, 12 pm", else "Nothing booked this week".
 */
export const todayLine = (
  summary: ReturnType<typeof todaySummary>,
  timeZone = BOOKING_ZONE,
  upcoming?: ReturnType<typeof upcomingSummary>,
  today?: string
) => {
  if (!summary.count) {
    if (upcoming?.next && today) {
      return `None today · next ${whenText(upcoming.next.startAt, today, timeZone)}`;
    }
    return upcoming ? "Nothing booked this week" : "No bookings today";
  }
  const count = `${summary.count} today`;
  return summary.next
    ? `${count} · next ${clockText(summary.next.startAt, timeZone)}`
    : count;
};
