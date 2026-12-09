import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { Archive, ArchiveRestore } from "lucide-react";
import { toast } from "sonner";

import { updateSubscriberBroadcastEligibility } from "@/client-api/functions/subscribers";
import type { Subscriber } from "@/client-api/types/subscribers.type";
import { Button } from "@/components/ui/button";
import {
  canComeBackText,
  SET_ASIDE_EXPLAINER,
  SET_ASIDE_REASON_TEXT
} from "@/lib/contactLimit";
import { cn } from "@/lib/utils";

/** After a set aside or bring back: the list, the meter and the banner. */
export const refreshAfterSetAside = (
  queryClient: ReturnType<typeof useQueryClient>
) => {
  queryClient.invalidateQueries({ queryKey: ["subscribers"] });
  queryClient.invalidateQueries({ queryKey: ["contact-limit"] });
  queryClient.invalidateQueries({ queryKey: ["organization"] });
};

/**
 * Set aside one contact, or bring it back (contact limit). The server says
 * what happened, or why not yet ("This contact can come back on 24 Dec…").
 */
/** The one-line hint by "Set aside" in the contact panels. */
export const SET_ASIDE_HINT =
  "Keeps the chat. Stops broadcasts and drips, and frees a place in your plan.";

export function SetAsideControl({
  contact,
  canManage,
  compact = false,
  className
}: {
  contact: Pick<
    Subscriber,
    "_id" | "phoneNumber" | "broadcastEligibilityMode" | "setAside"
  >;
  canManage: boolean;
  /** Just the button and a one-line hint (the status line says the rest). */
  compact?: boolean;
  className?: string;
}) {
  const queryClient = useQueryClient();
  const isSetAside = contact.broadcastEligibilityMode === "excluded";
  const { mutate, isPending } = useMutation({
    mutationFn: () =>
      updateSubscriberBroadcastEligibility({
        subscriberId: contact._id,
        mode: isSetAside ? "auto" : "excluded"
      }),
    meta: { showToast: false },
    onSuccess: (response) => {
      toast.success(
        (response as { message?: string }).message ||
          (isSetAside ? "Brought back." : "Set aside.")
      );
      refreshAfterSetAside(queryClient);
    },
    onError: (error) =>
      toast.error(
        (error as AxiosError<{ message?: string }>).response?.data?.message ||
          "That didn't work. Please try again."
      )
  });

  // Only WhatsApp contacts count toward the plan.
  if (!contact.phoneNumber && !isSetAside) return null;

  if (compact) {
    if (!canManage) return null;
    return isSetAside ? (
      <Button
        type="button"
        size="sm"
        variant="outline"
        isLoading={isPending}
        className={className}
        onClick={() => mutate()}
      >
        <ArchiveRestore className="size-4" />
        Bring back
      </Button>
    ) : (
      <p className={cn("text-xs text-muted-foreground", className)}>
        <button
          type="button"
          disabled={isPending}
          onClick={() => mutate()}
          className="cursor-pointer font-medium text-foreground hover:underline disabled:opacity-60"
        >
          Set aside
        </button>
        {" · "}
        {SET_ASIDE_HINT}
      </p>
    );
  }

  return (
    <div className={cn("space-y-1.5", className)}>
      {isSetAside ? (
        <>
          <p>{SET_ASIDE_REASON_TEXT}</p>
          <p className="text-xs text-muted-foreground">
            {canComeBackText(contact.setAside)}. If they message you, they come
            back by themselves.
          </p>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">{SET_ASIDE_EXPLAINER}</p>
      )}
      {canManage && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          isLoading={isPending}
          onClick={() => mutate()}
        >
          {isSetAside ? (
            <ArchiveRestore className="size-4" />
          ) : (
            <Archive className="size-4" />
          )}
          {isSetAside ? "Bring back" : "Set aside"}
        </Button>
      )}
    </div>
  );
}
