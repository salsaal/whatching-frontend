import { ArrowRight, CalendarCheck } from "lucide-react";
import Link from "next/link";

import type { Booking } from "@/client-api/types/bookings.type";
import { useBookingForms } from "@/hooks/useBookingForms";
import { bookingWhat, clockText, todaySummary } from "@/lib/bookings";
import { formatCount } from "@/lib/displayFormat";

/** "5:30 pm · Asha · Haircut" */
const nextLine = (booking: Booking, timeZone: string) =>
  [clockText(booking.startAt, timeZone), booking.name, bookingWhat(booking)]
    .filter(Boolean)
    .join(" · ");

/**
 * Today's bookings at the top of Overview, so reception sees the day in
 * one look and opens the form's bookings in one click. Hidden without a
 * published booking form (or on a plan without bookings).
 */
export function TodayBookings() {
  const { forms, bookings, zone, isLoading, isError, isUnavailable } =
    useBookingForms();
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
                    <span className="font-heading text-2xl font-semibold tabular-nums">
                      {formatCount(count)}
                    </span>
                    <span className="text-sm font-medium">
                      {count === 1 ? "booking today" : "bookings today"}
                    </span>
                    {live.length > 1 && (
                      <span className="truncate text-sm text-muted-foreground">
                        {form.name}
                      </span>
                    )}
                  </span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {next
                      ? `Next: ${nextLine(next, zone)}`
                      : count
                        ? "No more today."
                        : "Nothing booked for today yet."}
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
