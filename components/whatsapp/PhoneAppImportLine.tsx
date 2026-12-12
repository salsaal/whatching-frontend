import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { requestCoexistenceContactSync } from "@/client-api/functions/organizations";
import type {
  PhoneContactsImportState,
  WhatsAppPhoneNumber
} from "@/client-api/types/organizations.type";
import { Button } from "@/components/ui/button";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { formatCount } from "@/lib/displayFormat";

const dayMonth = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short"
});
const dayMonthTime = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  hour12: true
});
const formatDay = (value?: string | null) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? dayMonth.format(date) : null;
};
const formatDayTime = (value?: string | null) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? dayMonthTime.format(date)
    : null;
};

/** Behind "How to try again" when the 24 hours have passed. */
export const PHONE_IMPORT_TRY_AGAIN =
  "Disconnect the number in the WhatsApp Business app (Settings > Account > Business Platform), then connect it again here.";

/** The line for bringing in the phone's contacts, in plain words. */
export const phoneImportText = (state: PhoneContactsImportState) => {
  switch (state.status) {
    case "starting":
    case "importing":
      return "Bringing in the contacts saved on your phone…";
    case "done": {
      const count = `${formatCount(state.importedCount)} contact${state.importedCount === 1 ? "" : "s"}`;
      const day = formatDay(state.lastAt);
      return `Brought in ${count} from your phone${day ? ` on ${day}` : ""}. New contacts you save on your phone come in by themselves.`;
    }
    case "retrying": {
      const until = formatDayTime(state.windowEndsAt);
      return `Couldn't start bringing in your phone contacts yet.${until ? ` We'll keep trying until ${until}.` : ""}`;
    }
    case "missed":
      return "Your phone's contacts weren't brought in: WhatsApp only allows it in the first 24 hours after connecting.";
    case "off":
      return "Off: contacts saved on your phone aren't brought in.";
    default:
      return null;
  }
};

/**
 * On a WhatsApp Business app number: how bringing in the phone's contacts
 * is going, with "Try now" while Meta hasn't started it yet.
 */
export function PhoneAppImportLine({
  number
}: {
  number: WhatsAppPhoneNumber;
}) {
  const queryClient = useQueryClient();
  const [showHow, setShowHow] = useState(false);
  const state = number.phoneContactsImportState;
  // Same access as the server asks for.
  const { can } = useCurrentMembership();
  const canTryNow = can("whatsapp_numbers:manage") && can("contacts:manage");
  const { mutate, isPending } = useMutation({
    mutationFn: () =>
      requestCoexistenceContactSync({ phoneNumberRecordId: number.id }),
    meta: { showToast: false },
    onSuccess: async (response) => {
      if (response.message) toast.success(response.message);
      await queryClient.invalidateQueries({
        queryKey: ["whatsapp-phone-numbers"]
      });
    },
    onError: (error) =>
      toast.error(
        (error as AxiosError<{ message?: string }>).response?.data?.message ||
          "That didn't work. Please try again."
      )
  });
  if (!state) return null;
  const text = phoneImportText(state);
  if (!text) return null;
  const busy = state.status === "starting" || state.status === "importing";

  return (
    <div className="mt-2 flex flex-col gap-2 text-xs sm:flex-row sm:items-start sm:justify-between">
      <p className="flex items-start gap-1.5 text-muted-foreground">
        {busy && <Loader2 className="mt-0.5 size-3.5 shrink-0 animate-spin" />}
        <span>
          {text}
          {state.status === "missed" && (
            <>
              {" "}
              {showHow ? (
                PHONE_IMPORT_TRY_AGAIN
              ) : (
                <button
                  type="button"
                  className="cursor-pointer font-medium text-primary hover:underline"
                  onClick={() => setShowHow(true)}
                >
                  How to try again
                </button>
              )}
            </>
          )}
        </span>
      </p>
      {state.status === "retrying" && state.canStart && canTryNow && (
        <Button
          size="sm"
          variant="outline"
          className="shrink-0"
          isLoading={isPending}
          onClick={() => mutate()}
        >
          Try now
        </Button>
      )}
    </div>
  );
}
