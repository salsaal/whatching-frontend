import { ArrowRight, CalendarCheck } from "lucide-react";
import Link from "next/link";

import type { Booking } from "@/client-api/types/bookings.type";
import { useBookingForms } from "@/hooks/useBookingForms";
import {
  bookingWhat,
  clockText,
  todaySummary,
  upcomingSummary,
  whenText
} from "@/lib/bookings";
import { formatCount } from "@/lib/displayFormat";

/** "5:30 pm · Emma · Haircut", or with its day when it isn't today. */
const nextLine = (booking: Booking, timeZone: string, today?: string) =>
  [
    today
      ? whenText(booking.startAt, today, timeZone)
      : clockText(booking.startAt, timeZone),
    booking.name,
    bookingWhat(booking)
  ]
    .filter(Boolean)
    .join(" · ");

/**
 * What one form's row says; pure for tests. Never "4 today" next to "none
 * today" (owner, 13 Dec):
 * - some still to come today: "4 bookings today" · "Next: 3 pm · Emma · Call";
 * - today's all over: "No more bookings today" · "4 earlier today. Next: …";
 * - none today: "2 bookings in the next 7 days" · "None today. Next: …".
 * Cancelled bookings never count.
 */
export const bookingRowText = ({
  todayCount,
  nextToday,
  upcomingCount,
  nextUpcoming,
  zone,
  today
}: {
  todayCount: number;
  nextToday: Booking | null;
  upcomingCount: number;
  nextUpcoming: Booking | null;
  zone: string;
  today: string;
}): { count: number | null; label: string; line: string } => {
  if (todayCount > 0 && nextToday) {
    return {
      count: todayCount,
      label: todayCount === 1 ? "booking today" : "bookings today",
      line: `Next: ${nextLine(nextToday, zone)}`
    };
  }
  if (todayCount > 0) {
    const earlier = `${formatCount(todayCount)} earlier today.`;
    return {
      count: null,
      label: "No more bookings today",
      line: nextUpcoming
        ? `${earlier} Next: ${nextLine(nextUpcoming, zone, today)}`
        : `${earlier} Nothing in the next 7 days.`
    };
  }
  return {
    count: upcomingCount,
    label:
      upcomingCount === 1
        ? "booking in the next 7 days"
        : "bookings in the next 7 days",
    line: nextUpcoming
      ? `None today. Next: ${nextLine(nextUpcoming, zone, today)}`
      : "Nothing booked in the next 7 days."
  };
};

/**
 * Today's bookings at the top of Overview, so reception sees the day in
 * one look and opens the form's bookings in one click. Hidden without a
 * published booking form (or on a plan without bookings).
 */
export function TodayBookings() {
  const {
    forms,
    bookings,
    week,
    zone,
    today,
    isLoading,
    isError,
    isUnavailable
  } = useBookingForms();
  const live = forms.filter((form) => form.status === "published");
  if (isLoading || isError || isUnavailable || live.length === 0) return null;

  return (
    <section
      aria-label="Bookings today"
      className="overflow-hidden rounded-lg border bg-white shadow-xs"
    >
      <ul className="divide-y">
        {live.map((form) => {
          const { count, next } = todaySummary(bookings, form.id);
          // A quiet day shows the week ahead instead of a bare zero.
          const upcoming = upcomingSummary(week, form.id);
          const row = bookingRowText({
            todayCount: count,
            nextToday: next,
            upcomingCount: upcoming.count,
            nextUpcoming: upcoming.next,
            zone,
            today
          });
          return (
            <li key={form.id}>
              <Link
                href={`/forms/${form.id}`}
                className="group flex items-center gap-4 px-4 py-3 transition hover:bg-slate-50 sm:px-5"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <CalendarCheck className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    {row.count === null ? (
                      <span className="font-heading text-lg font-semibold">
                        {row.label}
                      </span>
                    ) : (
                      <>
                        <span className="font-heading text-2xl font-semibold tabular-nums">
                          {formatCount(row.count)}
                        </span>
                        <span className="text-sm font-medium">{row.label}</span>
                      </>
                    )}
                    {live.length > 1 && (
                      <span className="truncate text-sm text-muted-foreground">
                        {form.name}
                      </span>
                    )}
                  </span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {row.line}
                  </span>
                </span>
                <span className="hidden shrink-0 items-center gap-1 text-sm font-medium text-primary sm:inline-flex">
                  Open bookings
                  <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" />
                </span>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground sm:hidden" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
