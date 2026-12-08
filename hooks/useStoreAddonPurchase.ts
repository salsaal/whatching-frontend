import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { useState } from "react";
import { toast } from "sonner";

import {
  cancelStoreAddon,
  getStoreAddonOffer,
  startStoreAddon,
  syncStoreAddon
} from "@/client-api/functions/organizations";
import type { StartStoreAddonResponse } from "@/client-api/types/organizations.type";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { humanizeBillingMessage } from "@/lib/billing";
import { loadRazorpayCheckout } from "@/lib/razorpayCheckout";
import { useAuthStore } from "@/stores/authStore";
import { useOrganizationStore } from "@/stores/organizationStore";

const errorText = (error: unknown) =>
  humanizeBillingMessage(
    (error as AxiosError<{ message?: string }>).response?.data?.message ||
      "Something went wrong. Please try again."
  );

/**
 * Buying (and cancelling) the Store add-on, for the Store page and the
 * Plan & billing row: what it costs now (GET /billing/store-addon/offer),
 * then the payment window, then the add-on is on. Owners only.
 */
export function useStoreAddonPurchase({
  enabled = true
}: { enabled?: boolean } = {}) {
  const queryClient = useQueryClient();
  const { isOwner } = useCurrentMembership();
  const organization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const upsertOrganization = useOrganizationStore(
    (state) => state.upsertOrganization
  );
  const user = useAuthStore((state) => state.user);
  const [error, setError] = useState("");
  const [isPaying, setIsPaying] = useState(false);
  const organizationId = organization?._id;

  const offerQuery = useQuery({
    queryKey: ["store-addon-offer", organizationId],
    queryFn: () => getStoreAddonOffer(),
    enabled: enabled && isOwner && Boolean(organizationId),
    refetchOnMount: "always"
  });

  const refresh = () => {
    queryClient.invalidateQueries({
      queryKey: ["organization", organizationId]
    });
    queryClient.invalidateQueries({ queryKey: ["store-addon-offer"] });
    queryClient.invalidateQueries({ queryKey: ["billing-summary"] });
    queryClient.invalidateQueries({ queryKey: ["store"] });
  };

  const { mutate: sync } = useMutation({
    mutationFn: () => syncStoreAddon(),
    meta: { showToast: false },
    onSuccess: (res) => upsertOrganization(res.data.organization),
    onSettled: () => {
      setIsPaying(false);
      refresh();
    }
  });

  const openPayment = async (res: StartStoreAddonResponse) => {
    const { subscriptionId, key, paymentUrl } = res.data;
    try {
      await loadRazorpayCheckout();
      if (!window.Razorpay) throw new Error("unavailable");
      setIsPaying(true);
      new window.Razorpay({
        key,
        subscription_id: subscriptionId,
        name: "Whatching",
        description: "Whatching Store add-on",
        prefill: {
          name: user?.name || organization?.billingProfile?.legalName,
          email:
            organization?.billingProfile?.billingEmail || user?.email || "",
          contact: user?.phoneNumber || ""
        },
        notes: { organizationId: organizationId || "" },
        theme: { color: "#0f8f4f" },
        handler: () => {
          toast.success("The Store add-on is on.");
          sync();
        },
        modal: {
          confirm_close: true,
          ondismiss: () => {
            setIsPaying(false);
            toast.info(
              "Payment window closed. The Store add-on isn't on yet; you can finish any time."
            );
            refresh();
          }
        }
      }).open();
    } catch {
      // The payment window didn't load: the hosted payment page works too.
      setIsPaying(false);
      if (paymentUrl) window.open(paymentUrl, "_blank", "noopener,noreferrer");
      else setError("The payment window couldn't open. Please try again.");
    }
  };

  const { mutate: start, isPending: isStarting } = useMutation({
    mutationFn: () => startStoreAddon(),
    meta: { showToast: false },
    onMutate: () => setError(""),
    onSuccess: (res) => void openPayment(res),
    onError: (startError) => {
      setError(errorText(startError));
      refresh();
    }
  });

  const { mutate: cancel, isPending: isCancelling } = useMutation({
    mutationFn: () => cancelStoreAddon(),
    meta: { showToast: false },
    onMutate: () => setError(""),
    onSuccess: (res) => {
      toast.success(res.message || "The Store add-on won't renew.");
      refresh();
    },
    onError: (cancelError) => setError(errorText(cancelError))
  });

  return {
    offer: offerQuery.data?.data || null,
    isLoadingOffer: offerQuery.isLoading,
    offerError: offerQuery.isError,
    start: () => start(),
    cancel: () => cancel(),
    isBusy: isStarting || isCancelling || isPaying,
    isCancelling,
    error
  };
}
