import {
  BellOff,
  BellRing,
  Check,
  MessageSquareText,
  MoreHorizontal,
  Phone,
  StickyNote,
  UserX
} from "lucide-react";
import { formatWhen } from "@/lib/displayFormat";
import Link from "next/link";

import type { Booking, BookingStatus } from "@/client-api/types/bookings.type";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import {
  bookingChatHref,
  bookingWhat,
  clockText,
  STATUS_LABEL
} from "@/lib/bookings";
import { cn } from "@/lib/utils";

const STATUS_TONE: Record<BookingStatus, string> = {
  booked: "bg-sky-50 text-sky-800",
  done: "bg-primary/10 text-primary",
  no_show: "bg-amber-100 text-amber-900",
  cancelled: "bg-muted text-muted-foreground"
};

/** One booking: time, who, what, and what the team can do with it. */
export function BookingRow({
  booking,
  timeZone,
  formName,
  canChange,
  isSaving,
  onStatus,
  onEditNote
}: {
  booking: Booking;
  /** The zone the server counted days in ("Asia/Kolkata"). */
  timeZone?: string;
  /** Shown when the workspace has more than one booking form. */
  formName?: string;
  canChange: boolean;
  isSaving: boolean;
  onStatus: (status: BookingStatus) => void;
  onEditNote: () => void;
}) {
  const chatHref = bookingChatHref(booking);
  const what = bookingWhat(booking);
  const isBooked = booking.status === "booked";
  const isOff = booking.status === "cancelled";
  // The name is already the title; other answers are shown under it.
  const extra = booking.answers.filter(
    (answer) => answer.key !== "name" && answer.value.trim()
  );

  return (
    <li
      className={cn(
        "flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-start",
        isOff && "bg-muted/30"
      )}
    >
      <div className="flex shrink-0 items-baseline gap-2 sm:w-24 sm:flex-col sm:gap-0">
        <span
          className={cn(
            "font-semibold tabular-nums",
            isOff && "text-muted-foreground line-through"
          )}
        >
          {clockText(booking.startAt, timeZone)}
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">
          to {clockText(booking.endAt, timeZone)}
        </span>
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={cn("font-medium", isOff && "text-muted-foreground")}>
            {booking.name || "No name"}
          </span>
          {!isBooked && (
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs font-medium",
                STATUS_TONE[booking.status]
              )}
            >
              {isOff && booking.cancelledBy === "customer"
                ? "Cancelled by the customer"
                : STATUS_LABEL[booking.status]}
            </span>
          )}
          {booking.reminder?.sent ? (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-xs text-sky-800"
              title={
                booking.reminder.sentAt
                  ? `Reminder sent ${formatWhen(booking.reminder.sentAt)}`
                  : undefined
              }
            >
              <BellRing className="size-3" />
              Reminder sent
            </span>
          ) : (
            isBooked &&
            booking.reminder?.note &&
            !booking.reminder.note.startsWith("Reminders are off") && (
              <span
                className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                title={booking.reminder.note}
              >
                <BellOff className="size-3" />
                No reminder
              </span>
            )
          )}
          {booking.source === "team" && (
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
              Added by your team
            </span>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          {[what, formName].filter(Boolean).join(" · ")}
        </p>
        {booking.phoneNumber && (
          <p className="flex items-center gap-1 text-sm text-muted-foreground">
            <Phone className="size-3.5" />
            <a
              href={`tel:${booking.phoneNumber}`}
              className="tabular-nums hover:text-foreground hover:underline"
            >
              {booking.phoneNumber}
            </a>
          </p>
        )}
        {extra.length > 0 && (
          <dl className="space-y-0.5 text-sm">
            {extra.map((answer) => (
              <div key={answer.key} className="flex gap-1.5">
                <dt className="shrink-0 text-muted-foreground">
                  {answer.label}:
                </dt>
                <dd className="min-w-0 break-words">{answer.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {booking.note && (
          <p className="flex items-start gap-1.5 rounded-md bg-amber-50 px-2 py-1 text-sm text-amber-950">
            <StickyNote className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
            <span className="min-w-0 break-words whitespace-pre-wrap">
              {booking.note}
            </span>
          </p>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        {canChange && isBooked && (
          <>
            <Button
              size="sm"
              variant="outline"
              disabled={isSaving}
              onClick={() => onStatus("done")}
            >
              <Check className="size-4" />
              Done
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={isSaving}
              onClick={() => onStatus("no_show")}
            >
              <UserX className="size-4" />
              Didn&apos;t come
            </Button>
          </>
        )}
        {canChange && !isBooked && (
          <Button
            size="sm"
            variant="ghost"
            disabled={isSaving}
            onClick={() => onStatus("booked")}
          >
            {isOff ? "Bring back" : "Undo"}
          </Button>
        )}
        {chatHref && (
          <Button
            asChild
            size="sm"
            variant="ghost"
            className="text-muted-foreground"
          >
            <Link
              href={chatHref}
              aria-label={`Chat with ${booking.name || "them"}`}
            >
              <MessageSquareText className="size-4" />
              Chat
            </Link>
          </Button>
        )}
        {canChange && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="icon"
                variant="ghost"
                className="size-8 text-muted-foreground"
                aria-label={`More for ${booking.name || "this booking"}`}
              >
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={onEditNote}>
                {booking.note ? "Edit note" : "Add note"}
              </DropdownMenuItem>
              {isBooked && (
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onSelect={() => onStatus("cancelled")}
                >
                  Cancel booking
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </li>
  );
}
