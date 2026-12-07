import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { updateSubscriberBroadcastEligibility } from "@/client-api/functions/subscribers";
import type { Subscriber } from "@/client-api/types/subscribers.type";
import { Switch } from "@/components/ui/switch";
import { broadcastRestrictionText } from "@/lib/contactText";
import { cn } from "@/lib/utils";

type EligibilityState = Pick<
  Subscriber,
  | "broadcastEligibility"
  | "broadcastEligibilityReason"
  | "broadcastEligibilityMode"
>;

/**
 * "Broadcasts and drips" on/off for one contact. Off is "excluded by you";
 * on leaves it to the usual rules, so a contact can still be left out (for
 * example when the broadcast list is full), which the line under it says.
 * Saves straight away and keeps its own state so it moves at once.
 */
export function BroadcastsControl({
  subscriberId,
  initial,
  className
}: {
  subscriberId: string;
  initial: EligibilityState;
  className?: string;
}) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<EligibilityState>(initial);
  // Follows the contact when it reloads, not every parent render.
  const {
    broadcastEligibility,
    broadcastEligibilityReason,
    broadcastEligibilityMode
  } = initial;
  useEffect(() => {
    setState({
      broadcastEligibility,
      broadcastEligibilityReason,
      broadcastEligibilityMode
    });
  }, [
    broadcastEligibility,
    broadcastEligibilityReason,
    broadcastEligibilityMode
  ]);

  const { mutate, isPending } = useMutation({
    mutationFn: (excluded: boolean) =>
      updateSubscriberBroadcastEligibility({
        subscriberId,
        mode: excluded ? "excluded" : "auto"
      }),
    meta: { showToast: false },
    onMutate: (excluded) =>
      setState((current) => ({
        ...current,
        broadcastEligibilityMode: excluded ? "excluded" : "auto"
      })),
    onSuccess: (response, excluded) => {
      const subscriber = response.data.subscriber;
      setState({
        broadcastEligibility: subscriber.broadcastEligibility,
        broadcastEligibilityReason: subscriber.broadcastEligibilityReason,
        broadcastEligibilityMode: subscriber.broadcastEligibilityMode
      });
      queryClient.invalidateQueries({ queryKey: ["subscribers"] });
      toast.success(
        excluded
          ? "Broadcasts and drips turned off for this contact."
          : "Broadcasts and drips turned back on for this contact."
      );
    },
    onError: (error) => {
      setState(initial);
      toast.error(
        (error as AxiosError<{ message?: string }>).response?.data?.message ||
          "The setting couldn't be saved. Please try again."
      );
    }
  });

  const on = state.broadcastEligibilityMode !== "excluded";
  const leftOut = on && state.broadcastEligibility === "retained_only";

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-4 rounded-sm border p-3",
        className
      )}
    >
      <div className="min-w-0 space-y-0.5">
        <p className="text-sm font-medium">Broadcasts and drips</p>
        {leftOut && (
          <p className="text-xs text-foreground/80">
            {broadcastRestrictionText(state.broadcastEligibilityReason)}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          {on
            ? "Saves straight away."
            : "Off: you excluded this contact. Saves straight away."}
        </p>
      </div>
      <Switch
        aria-label="Broadcasts and drips"
        checked={on}
        disabled={isPending}
        onCheckedChange={(checked) => mutate(!checked)}
      />
    </div>
  );
}
