import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import {
  createBooking,
  getBookingAvailability
} from "@/client-api/functions/bookings";
import type { BookingFormSummary } from "@/client-api/types/bookings.type";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const errorOf = (error: unknown) =>
  error as AxiosError<{ message?: string }> | undefined;

/**
 * A booking the team adds (a phone call, a walk-in): a form, a day, a
 * free time, and who it's for. The same free-time check as WhatsApp.
 */
export function AddBookingDialog({
  open,
  onOpenChange,
  forms,
  today
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  forms: BookingFormSummary[];
  today: string;
}) {
  const queryClient = useQueryClient();
  const usable = forms.filter((form) => form.status !== "retired");
  const [formId, setFormId] = useState("");
  const [date, setDate] = useState(today);
  const [serviceId, setServiceId] = useState("");
  const [partySize, setPartySize] = useState("2");
  const [time, setTime] = useState("");
  const [name, setName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [note, setNote] = useState("");

  // Fresh each time it opens.
  useEffect(() => {
    if (!open) return;
    setFormId(usable[0]?.id || "");
    setDate(today);
    setServiceId("");
    setPartySize("2");
    setTime("");
    setName("");
    setPhoneNumber("");
    setNote("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const availability = useQuery({
    queryKey: ["booking-availability", formId, date, serviceId],
    queryFn: () =>
      getBookingAvailability({
        formId,
        date,
        ...(serviceId ? { serviceId } : {})
      }),
    enabled: open && Boolean(formId && date),
    staleTime: 0
  });
  const free = availability.data?.data;
  const isTable = free?.mode === "table";
  const services = free?.services || [];

  // The first service until one is picked; a time that's gone is dropped.
  const firstServiceId = services[0]?.id;
  useEffect(() => {
    if (!isTable && firstServiceId && !serviceId) setServiceId(firstServiceId);
  }, [isTable, firstServiceId, serviceId]);
  useEffect(() => {
    if (time && free && !free.times.some((item) => item.id === time)) {
      setTime("");
    }
  }, [free, time]);

  const add = useMutation({
    mutationFn: () =>
      createBooking({
        formId,
        date,
        time,
        ...(isTable ? { partySize: Number(partySize) } : { serviceId }),
        name: name.trim(),
        ...(phoneNumber.trim() ? { phoneNumber: phoneNumber.trim() } : {}),
        ...(note.trim() ? { note: note.trim() } : {})
      }),
    meta: { showToast: false },
    onSuccess: (response) => {
      toast.success(`Booked: ${response.data.summary}.`);
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      onOpenChange(false);
    },
    onError: (error) => {
      const response = errorOf(error)?.response;
      if (response?.status === 409) {
        setTime("");
        availability.refetch();
      }
      toast.error(response?.data?.message || "The booking couldn't be added.");
    }
  });

  const canAdd = Boolean(formId && date && time && name.trim());

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add booking</DialogTitle>
          <DialogDescription>
            For a phone call or a walk-in. Only free times are shown.
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (canAdd) add.mutate();
          }}
        >
          {usable.length > 1 && (
            <div className="space-y-1.5">
              <Label>Booking form</Label>
              <Select
                value={formId}
                onValueChange={(value) => {
                  setFormId(value);
                  setServiceId("");
                  setTime("");
                }}
              >
                <SelectTrigger aria-label="Booking form">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {usable.map((form) => (
                    <SelectItem key={form.id} value={form.id}>
                      {form.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="booking-date">Day</Label>
              <Input
                id="booking-date"
                type="date"
                value={date}
                min={today}
                onChange={(event) => {
                  setDate(event.target.value);
                  setTime("");
                }}
              />
            </div>
            {free && isTable && (
              <div className="space-y-1.5">
                <Label>People</Label>
                <Select value={partySize} onValueChange={setPartySize}>
                  <SelectTrigger aria-label="People">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from(
                      { length: free.maxPartySize },
                      (_, index) => index + 1
                    ).map((size) => (
                      <SelectItem key={size} value={String(size)}>
                        {size}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {free && !isTable && services.length > 1 && (
              <div className="space-y-1.5">
                <Label>Service</Label>
                <Select
                  value={serviceId}
                  onValueChange={(value) => {
                    setServiceId(value);
                    setTime("");
                  }}
                >
                  <SelectTrigger aria-label="Service">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {services.map((service) => (
                      <SelectItem key={service.id} value={service.id}>
                        {service.name} · {service.minutes} min
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <p className="text-sm font-medium">Time</p>
            {!formId ? (
              <p className="text-sm text-muted-foreground">
                Make a booking form first.
              </p>
            ) : availability.isLoading ? (
              <div className="flex flex-wrap gap-1.5">
                {[0, 1, 2, 3, 4, 5].map((index) => (
                  <Skeleton key={index} className="h-8 w-20" />
                ))}
              </div>
            ) : availability.isError ? (
              <p className="text-sm text-destructive">
                {errorOf(availability.error)?.response?.data?.message ||
                  "Free times couldn't be loaded."}
              </p>
            ) : !free?.times.length ? (
              <p className="rounded-md bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
                No free times on this day.
              </p>
            ) : (
              <div
                role="radiogroup"
                aria-label="Time"
                className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto"
              >
                {free.times.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={time === item.id}
                    onClick={() => setTime(item.id)}
                    className={cn(
                      "cursor-pointer rounded-md border px-3 py-1.5 text-sm tabular-nums transition",
                      time === item.id
                        ? "border-primary bg-primary text-primary-foreground"
                        : "bg-white hover:border-primary/50 hover:bg-primary/5"
                    )}
                  >
                    {item.title}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="booking-name">Name</Label>
              <Input
                id="booking-name"
                value={name}
                maxLength={120}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="booking-phone">Phone (optional)</Label>
              <Input
                id="booking-phone"
                type="tel"
                value={phoneNumber}
                maxLength={40}
                onChange={(event) => setPhoneNumber(event.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="booking-note">Note (optional)</Label>
            <Textarea
              id="booking-note"
              rows={2}
              value={note}
              maxLength={1000}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!canAdd} isLoading={add.isPending}>
              Add booking
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
