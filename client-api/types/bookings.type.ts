// Bookings (backend docs/BOOKINGS_PLAN.md): booking forms show customers
// only free times; the team sees and changes bookings on /bookings.

export type BookingMode = "table" | "appointment";

export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export interface OpeningRange {
  /** "10:00" */
  from: string;
  to: string;
}

export interface BookingService {
  id: string;
  name: string;
  minutes: number;
}

/** A booking form's settings (PATCH /forms/:id { booking }). */
export interface BookingSettings {
  mode: BookingMode;
  /** Appointments only. */
  services: BookingService[];
  /** An empty day is closed. */
  hours: Partial<Record<Weekday, OpeningRange[]>>;
  stepMinutes: number;
  /** How many at the same time (tables, or people serving). */
  capacity: number;
  /** Tables only. */
  maxPartySize: number;
  /** Tables only: how long a table is kept. */
  tableMinutes: number;
  daysAhead: number;
  minNoticeMinutes: number;
  /** "2026-12-25" */
  closedDates: string[];
  timezone: string;
  /** A WhatsApp reminder this many hours before: 24, 2, or 0 for none. */
  reminderHoursBefore?: number;
}

export type BookingStatus = "booked" | "done" | "no_show" | "cancelled";

export interface BookingAnswer {
  key: string;
  label: string;
  value: string;
}

export interface Booking {
  id: string;
  formId: string;
  status: BookingStatus;
  /** Booked in WhatsApp, or added by the team. */
  source: "whatsapp" | "team";
  startAt: string;
  endAt: string;
  /** "Sat 14 Dec, 5:30 pm" */
  when: string;
  /** "Haircut, Sat 14 Dec, 5:30 pm" */
  summary: string;
  serviceName: string | null;
  partySize: number | null;
  name: string | null;
  phoneNumber: string | null;
  note: string;
  answers: BookingAnswer[];
  contactId: string | null;
  conversationId: string | null;
  /** Cancelled ones only: by the customer (from a reminder) or the team. */
  cancelledBy?: "customer" | "team" | null;
  /** The WhatsApp reminder: sent, or a plain reason it won't go. */
  reminder?: { sent: boolean; sentAt: string | null; note: string | null };
  createdAt: string;
}

export interface BookingFormSummary {
  id: string;
  name: string;
  kind: "table_booking" | "appointment_booking";
  status: "draft" | "published" | "retired";
}

export interface BookingsResponse {
  status: string;
  data: {
    from: string;
    to: string;
    /** The zone the days are counted in: the chosen form's, else the first booking form's, else the business's. */
    timezone?: string;
    forms: BookingFormSummary[];
    bookings: Booking[];
  };
}

export interface BookingAvailabilityResponse {
  status: string;
  data: {
    date: string;
    /** id "17:30", title "5:30 pm" */
    times: Array<{ id: string; title: string }>;
    services: BookingService[];
    maxPartySize: number;
    mode: BookingMode;
  };
}

export interface NewBooking {
  formId: string;
  date: string;
  time: string;
  serviceId?: string;
  partySize?: number;
  name: string;
  phoneNumber?: string;
  note?: string;
}

export interface BookingResponse {
  status: string;
  data: Booking;
}
