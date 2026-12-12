"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { CalendarCheck, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { parseAsString, useQueryState } from "nuqs";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { listBookings, updateBooking } from "@/client-api/functions/bookings";
import type {
  Booking,
  BookingStatus,
  BookingsResponse
} from "@/client-api/types/bookings.type";
import { AddBookingDialog } from "@/components/bookings/AddBookingDialog";
import { BookingRow } from "@/components/bookings/BookingRow";
import { LockedButton, PermissionGate } from "@/components/common/NoAccess";
import { PlansLink } from "@/components/billing/PlansLink";
import { QueryErrorState } from "@/components/shared/QueryErrorState";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import AppLayout from "@/layouts/AppLayout";
import {
  addDays,
  bookingCounts,
  BOOKING_ZONE,
  bookingsByDay,
  dateKeyOf,
  dayHeading,
  dayText,
  STATUS_LABEL
} from "@/lib/bookings";
import { formatCount } from "@/lib/displayFormat";
import { useOrganizationStore } from "@/stores/organizationStore";

const CHANGE_REASON = "You need Chats → Reply access to change bookings.";
const DAYS_SHOWN = 7;
const ALL_FORMS = "all";

const errorOf = (error: unknown) =>
  error as AxiosError<{ message?: string }> | undefined;

/** "3 booked · 1 done · 1 didn't come" for the days shown. */
const countsLine = (bookings: Booking[]) => {
  const counts = bookingCounts(bookings);
  const parts = [`${formatCount(counts.booked)} booked`];
  if (counts.done) parts.push(`${formatCount(counts.done)} done`);
  if (counts.no_show) {
    parts.push(
      `${formatCount(counts.no_show)} ${STATUS_LABEL.no_show.toLowerCase()}`
    );
  }
  return parts.join(" · ");
};

function BookingsPage() {
  const organizationId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  const queryClient = useQueryClient();
  const { can } = useCurrentMembership();
  const canChange = can("conversations:reply");
  // Days are counted in the zone the server says (the form's, else the
  // business's); India time until the first answer.
  const [zone, setZone] = useState(BOOKING_ZONE);
  const today = dateKeyOf(new Date(), zone);
  const [from, setFrom] = useQueryState(
    "from",
    parseAsString.withDefault(today)
  );
  const [formFilter, setFormFilter] = useQueryState(
    "form",
    parseAsString.withDefault(ALL_FORMS)
  );
  const [showCancelled, setShowCancelled] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [cancelling, setCancelling] = useState<Booking | null>(null);
  const [noteFor, setNoteFor] = useState<Booking | null>(null);
  const [noteText, setNoteText] = useState("");
  const start = /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : today;
  const to = addDays(start, DAYS_SHOWN - 1);

  const queryKey = ["bookings", organizationId, start, to, formFilter];
  const { data, isLoading, isError, error } = useQuery({
    queryKey,
    queryFn: () =>
      listBookings({
        from: start,
        to,
        ...(formFilter !== ALL_FORMS ? { formId: formFilter } : {})
      }),
    enabled: Boolean(organizationId),
    refetchOnMount: "always",
    // New bookings come in from WhatsApp while the page is open.
    refetchInterval: 60_000
  });
  const serverZone = data?.data.timezone;
  useEffect(() => {
    if (serverZone && serverZone !== zone) setZone(serverZone);
  }, [serverZone, zone]);
  const isPlanLocked = errorOf(error)?.response?.status === 403;
  const forms = useMemo(() => data?.data.forms || [], [data]);
  const formNames = useMemo(
    () => new Map(forms.map((form) => [form.id, form.name])),
    [forms]
  );
  const all = useMemo(() => data?.data.bookings || [], [data]);
  const cancelledCount = all.filter(
    (item) => item.status === "cancelled"
  ).length;
  const shown = showCancelled
    ? all
    : all.filter((item) => item.status !== "cancelled");
  const days = bookingsByDay(shown, zone);

  const change = useMutation({
    mutationFn: ({
      booking,
      ...payload
    }: {
      booking: Booking;
      status?: BookingStatus;
      note?: string;
    }) => updateBooking(booking.id, payload),
    meta: { showToast: false },
    onSuccess: (response) => {
      const next = response.data;
      queryClient.setQueryData<BookingsResponse>(queryKey, (current) =>
        current
          ? {
              ...current,
              data: {
                ...current.data,
                bookings: current.data.bookings.map((item) =>
                  item.id === next.id ? next : item
                )
              }
            }
          : current
      );
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
    onError: (failure) => {
      if (errorOf(failure)?.response?.status === 409) {
        queryClient.invalidateQueries({ queryKey: ["bookings"] });
      }
      toast.error(
        errorOf(failure)?.response?.data?.message ||
          "The booking couldn't be changed."
      );
    }
  });

  const setStatus = (booking: Booking, status: BookingStatus) => {
    if (status === "cancelled") {
      setCancelling(booking);
      return;
    }
    change.mutate({ booking, status });
  };

  const addButton = canChange ? (
    <Button onClick={() => setIsAddOpen(true)}>
      <Plus className="size-4" />
      Add booking
    </Button>
  ) : (
    <LockedButton reason={CHANGE_REASON}>
      <Plus className="size-4" />
      Add booking
    </LockedButton>
  );

  return (
    <AppLayout>
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-heading text-2xl font-semibold">Bookings</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Booked in WhatsApp from your booking forms, or added by your team.
            </p>
          </div>
          {forms.length > 0 && addButton}
        </div>

        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-10" />
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
        ) : isPlanLocked ? (
          <section className="flex flex-col items-start gap-3 rounded-lg border bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm">Bookings are on the Pro plan.</p>
            <Button asChild size="sm">
              <PlansLink>Upgrade to Pro</PlansLink>
            </Button>
          </section>
        ) : isError || !data ? (
          <QueryErrorState
            message={
              errorOf(error)?.response?.data?.message ||
              "Bookings couldn't be loaded."
            }
          />
        ) : forms.length === 0 ? (
          <section className="flex flex-col items-start gap-3 rounded-lg border bg-white p-5 shadow-xs">
            <span className="flex size-10 items-center justify-center rounded-md bg-primary/10 text-primary">
              <CalendarCheck className="size-5" />
            </span>
            <div>
              <h2 className="font-semibold">No booking form yet</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Make a “Book a table” or “Book an appointment” form. Customers
                then book in WhatsApp and only see times that are free.
              </p>
            </div>
            <Button asChild size="sm">
              <Link href="/forms">Go to Forms</Link>
            </Button>
          </section>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="icon"
                  className="size-8"
                  aria-label="Earlier days"
                  onClick={() => setFrom(addDays(start, -DAYS_SHOWN))}
                >
                  <ChevronLeft className="size-4" />
                </Button>
                <span className="min-w-36 px-1 text-center text-sm font-medium">
                  {dayText(start)} – {dayText(to)}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  className="size-8"
                  aria-label="Later days"
                  onClick={() => setFrom(addDays(start, DAYS_SHOWN))}
                >
                  <ChevronRight className="size-4" />
                </Button>
                {start !== today && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setFrom(null)}
                  >
                    Today
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {forms.length > 1 && (
                  <Select value={formFilter} onValueChange={setFormFilter}>
                    <SelectTrigger
                      className="h-8 w-48"
                      aria-label="Booking form"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_FORMS}>
                        All booking forms
                      </SelectItem>
                      {forms.map((form) => (
                        <SelectItem key={form.id} value={form.id}>
                          {form.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                {cancelledCount > 0 && (
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
                    <Switch
                      checked={showCancelled}
                      onCheckedChange={setShowCancelled}
                    />
                    Show cancelled ({formatCount(cancelledCount)})
                  </label>
                )}
              </div>
            </div>

            {shown.length > 0 && (
              <p className="text-sm text-muted-foreground">{countsLine(all)}</p>
            )}

            {days.length === 0 ? (
              <p className="rounded-lg border border-dashed bg-white px-4 py-8 text-center text-sm text-muted-foreground">
                No bookings from {dayText(start)} to {dayText(to)}.
                {cancelledCount > 0 &&
                  !showCancelled &&
                  ` ${formatCount(cancelledCount)} cancelled, hidden.`}
              </p>
            ) : (
              <div className="space-y-4">
                {days.map((day) => (
                  <section
                    key={day.date}
                    aria-label={dayHeading(day.date, today)}
                  >
                    <h2 className="mb-1.5 flex items-baseline gap-2 text-sm font-semibold">
                      {dayHeading(day.date, today)}
                      {dayHeading(day.date, today) !== dayText(day.date) && (
                        <span className="font-normal text-muted-foreground">
                          {dayText(day.date)}
                        </span>
                      )}
                      <span className="ml-auto text-xs font-normal text-muted-foreground">
                        {formatCount(day.bookings.length)}
                      </span>
                    </h2>
                    <ul className="divide-y overflow-hidden rounded-lg border bg-white shadow-xs">
                      {day.bookings.map((booking) => (
                        <BookingRow
                          timeZone={zone}
                          key={booking.id}
                          booking={booking}
                          formName={
                            forms.length > 1
                              ? formNames.get(booking.formId)
                              : undefined
                          }
                          canChange={canChange}
                          isSaving={
                            change.isPending &&
                            change.variables?.booking.id === booking.id
                          }
                          onStatus={(status) => setStatus(booking, status)}
                          onEditNote={() => {
                            setNoteText(booking.note);
                            setNoteFor(booking);
                          }}
                        />
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <AddBookingDialog
        open={isAddOpen}
        onOpenChange={setIsAddOpen}
        forms={forms}
        today={today}
      />

      <AlertDialog
        open={cancelling !== null}
        onOpenChange={(open) => !open && setCancelling(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Cancel {cancelling?.name ? `${cancelling.name}’s` : "this"}{" "}
              booking?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {cancelling?.summary}. The time becomes free again.{" "}
              {cancelling?.conversationId || cancelling?.contactId
                ? "They aren't told, so message them in the chat."
                : "They aren't told."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() =>
                cancelling &&
                change.mutate({ booking: cancelling, status: "cancelled" })
              }
            >
              Cancel booking
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={noteFor !== null}
        onOpenChange={(open) => !open && setNoteFor(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Note</DialogTitle>
            <DialogDescription>
              {noteFor?.summary}. Only your team sees this.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            aria-label="Note"
            rows={4}
            maxLength={1000}
            value={noteText}
            onChange={(event) => setNoteText(event.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setNoteFor(null)}>
              Cancel
            </Button>
            <Button
              isLoading={change.isPending}
              onClick={() =>
                noteFor &&
                change.mutate(
                  { booking: noteFor, note: noteText.trim() },
                  { onSuccess: () => setNoteFor(null) }
                )
              }
            >
              Save note
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}

export default function Bookings() {
  return (
    <PermissionGate permission="contacts:view" feature="Bookings">
      <BookingsPage />
    </PermissionGate>
  );
}
