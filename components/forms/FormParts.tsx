import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import {
  CalendarCheck,
  FilePlus2,
  CalendarClock,
  MessageSquareHeart,
  PhoneCall,
  UtensilsCrossed
} from "lucide-react";
import { useRouter } from "next/router";
import { toast } from "sonner";

import {
  createForm,
  listReadyMadeForms,
  updateForm
} from "@/client-api/functions/forms";
import { getWhatsAppPhoneNumbers } from "@/client-api/functions/organizations";
import { PlansLink } from "@/components/billing/PlansLink";
import { Button } from "@/components/ui/button";
import type { FormKind, WhatsAppForm } from "@/client-api/types/forms.type";
import { Skeleton } from "@/components/ui/skeleton";
import { workspaceBookingZone } from "@/lib/bookings";
import { formStatusChips, numbersOnAccount } from "@/lib/forms";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

/** Basic: Forms are on Pro. One line and a way to upgrade, nothing else. */
export function FormsPlanGate() {
  return (
    <section className="flex flex-col items-start gap-3 rounded-lg border bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm">Forms are on the Pro plan.</p>
      <Button asChild size="sm">
        <PlansLink>Upgrade to Pro</PlansLink>
      </Button>
    </section>
  );
}

/** wabaId → "+91 98765 43210" (the account's own ID is never shown). */
export function useNumberNames() {
  const organizationId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  const { data } = useQuery({
    queryKey: ["whatsapp-phone-numbers", organizationId],
    queryFn: () => getWhatsAppPhoneNumbers(),
    enabled: Boolean(organizationId),
    staleTime: 60_000
  });
  const numbers = data?.data.phoneNumbers || [];
  return (wabaId: string) => numbersOnAccount(wabaId, numbers);
}

const CHIP_TONE = {
  neutral: "bg-muted text-muted-foreground",
  green: "bg-primary/10 text-primary",
  amber: "bg-amber-100 text-amber-900"
} as const;

export function FormStatusChips({
  form,
  className
}: {
  form: Pick<
    WhatsAppForm,
    "status" | "hasUnpublishedChanges" | "readyEverywhere" | "notReadyOn"
  >;
  className?: string;
}) {
  const numberName = useNumberNames();
  return (
    <span className={cn("flex flex-wrap gap-1.5", className)}>
      {formStatusChips(form, numberName).map((chip) => (
        <span
          key={chip.label}
          className={cn(
            "rounded-full px-2 py-0.5 text-xs font-medium",
            CHIP_TONE[chip.tone]
          )}
        >
          {chip.label}
        </span>
      ))}
    </span>
  );
}

export const KIND_ICON: Record<FormKind, typeof PhoneCall> = {
  callback: PhoneCall,
  appointment: CalendarCheck,
  feedback: MessageSquareHeart,
  blank: FilePlus2,
  table_booking: UtensilsCrossed,
  appointment_booking: CalendarClock
};

/** What each ready-made form asks, in a line. */
const KIND_LINE: Record<FormKind, string> = {
  callback: "Name, phone number and the best time to call.",
  appointment: "Name, a date, a time of day and a note.",
  feedback: "A rating from Excellent to Very poor, and comments.",
  blank: "Just a name to start. Add what you need.",
  table_booking: "Customers pick a day, a free time and how many of them.",
  appointment_booking: "Customers pick a service, a day and a free time."
};

/**
 * Get a callback · Book an appointment · Feedback · Blank. Picking one
 * makes a draft and opens it.
 */
export function ReadyMadePicker({ className }: { className?: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const workspaceZone = useOrganizationStore(
    (state) => state.activeOrganization?.timezone
  );
  const { data, isLoading } = useQuery({
    queryKey: ["forms-ready-made"],
    queryFn: () => listReadyMadeForms(),
    staleTime: Infinity
  });
  const {
    mutate: create,
    isPending,
    variables
  } = useMutation({
    mutationFn: async (kind: FormKind) => {
      const response = await createForm({ kind });
      // Booking forms start on India time; use the business's zone instead.
      const zone = workspaceBookingZone(workspaceZone);
      const booking = response.data.form.booking;
      if (booking && zone && booking.timezone !== zone) {
        await updateForm(response.data.form.id, {
          booking: { ...booking, timezone: zone }
        }).catch(() => undefined);
      }
      return response;
    },
    meta: { showToast: false },
    onSuccess: async (response) => {
      await queryClient.invalidateQueries({ queryKey: ["forms"] });
      router.push(`/forms/${response.data.form.id}`);
    },
    onError: (error: AxiosError<{ message?: string }>) =>
      toast.error(error.response?.data?.message || "The form couldn't be made.")
  });

  if (isLoading) {
    return (
      <div className={cn("grid gap-3 sm:grid-cols-2", className)}>
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} className="h-24" />
        ))}
      </div>
    );
  }

  return (
    <div className={cn("grid gap-3 sm:grid-cols-2", className)}>
      {(data?.data.readyMade || []).map((form) => {
        const Icon = KIND_ICON[form.kind] || FilePlus2;
        const isMaking = isPending && variables === form.kind;
        return (
          <button
            key={form.kind}
            type="button"
            disabled={isPending}
            onClick={() => create(form.kind)}
            className="flex cursor-pointer gap-3 rounded-lg border bg-white p-4 text-left transition hover:border-primary/50 hover:bg-primary/5 disabled:cursor-wait disabled:opacity-60"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Icon className="size-4" />
            </span>
            <span className="min-w-0">
              <span className="block font-medium">
                {form.kind === "blank" ? "Blank" : form.name}
                {isMaking && (
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    Making…
                  </span>
                )}
              </span>
              <span className="mt-0.5 block text-sm text-muted-foreground">
                {KIND_LINE[form.kind] || form.intro}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
