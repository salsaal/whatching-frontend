import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { toast } from "sonner";

import {
  changeSubscriptionPlan,
  resumeSubscription
} from "@/client-api/functions/organizations";
import { formatDate, humanizeBillingMessage } from "@/lib/billing";
import { useOrganizationStore } from "@/stores/organizationStore";

const errorText = (error: unknown, fallback: string) =>
  humanizeBillingMessage(
    (error as AxiosError<{ message?: string }>).response?.data?.message ||
      fallback
  );

/**
 * Keeping the current plan, from Plan & billing and Plans: undo a
 * cancellation (resume), or cancel a scheduled move to another plan
 * (change-plan with the current tier already does that on the server).
 */
export function usePlanActions() {
  const queryClient = useQueryClient();
  const organizationId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  const upsertOrganization = useOrganizationStore(
    (state) => state.upsertOrganization
  );
  const refresh = () => {
    queryClient.invalidateQueries({
      queryKey: ["organization", organizationId]
    });
    queryClient.invalidateQueries({ queryKey: ["billing-summary"] });
  };

  const resume = useMutation({
    mutationFn: () => resumeSubscription(),
    meta: { showToast: false },
    onSuccess: (res) => {
      upsertOrganization(res.data.organization);
      const paymentUrl = res.data.paymentUrl;
      // A new approval: a button in the message opens the page. Opening it
      // here, after the request, would be stopped as a pop-up.
      toast.success(
        res.data.requiresAuthorization
          ? `Approve the new autopay so your plan carries on after ${formatDate(res.data.effectiveAt)}.`
          : humanizeBillingMessage(res.message),
        paymentUrl
          ? {
              duration: 60_000,
              action: {
                label: "Open approval page",
                onClick: () =>
                  window.open(paymentUrl, "_blank", "noopener,noreferrer")
              }
            }
          : undefined
      );
      refresh();
    },
    onError: (error) =>
      toast.error(
        errorText(error, "Your plan couldn't be kept. Please try again.")
      )
  });

  const keepCurrent = useMutation({
    mutationFn: (tier: "basic" | "pro") => changeSubscriptionPlan({ tier }),
    meta: { showToast: false },
    onSuccess: (res, tier) => {
      if (res.data?.organization) upsertOrganization(res.data.organization);
      toast.success(
        res.message
          ? humanizeBillingMessage(res.message)
          : `You're staying on ${tier === "pro" ? "Pro" : "Basic"}.`
      );
      refresh();
    },
    onError: (error) =>
      toast.error(
        errorText(error, "Your plan couldn't be kept. Please try again.")
      )
  });

  return {
    resume: () => resume.mutate(),
    keepCurrent: (tier: "basic" | "pro") => keepCurrent.mutate(tier),
    isBusy: resume.isPending || keepCurrent.isPending
  };
}
