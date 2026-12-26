import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { create } from "zustand";

import {
  getContactPackOffer,
  removeContactPacks,
  startContactPacks,
  syncContactPacks
} from "@/client-api/functions/organizations";
import type { StartContactPacksResponse } from "@/client-api/types/organizations.type";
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
 * The one "how many contact packs" picker (mounted in AppLayout): Plan &
 * billing, Make room and the over-the-limit banner all open it.
 */
export const useContactPacksPicker = create<{
  isOpen: boolean;
  /** Packs to add on top of the ones renewing now; null: one more. */
  add: number | null;
  open: () => void;
  /** Opens with this many packs added (adding back stopped packs). */
  openToAdd: (add: number) => void;
  setOpen: (open: boolean) => void;
}>((set) => ({
  isOpen: false,
  add: null,
  open: () => set({ isOpen: true, add: null }),
  openToAdd: (add) => set({ isOpen: true, add }),
  setOpen: (isOpen) => set({ isOpen })
}));

/** What packs cost and how many there are (owners only). */
export const useContactPackOffer = ({
  enabled = true,
  quantity
}: { enabled?: boolean; quantity?: number } = {}) => {
  const { isOwner } = useCurrentMembership();
  const organizationId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  return useQuery({
    queryKey: ["contact-pack-offer", organizationId, quantity ?? null],
    queryFn: () => getContactPackOffer(quantity),
    enabled: enabled && isOwner && Boolean(organizationId),
    refetchOnMount: "always"
  });
};

/**
 * Buying, changing and removing contact packs. Buying gives a checkout to
 * pay: the payment window when the server sends what it needs, else the
 * payment page in a new tab, then "I've paid" checks it.
 */
export function useContactPacksPurchase() {
  const queryClient = useQueryClient();
  const organization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const upsertOrganization = useOrganizationStore(
    (state) => state.upsertOrganization
  );
  const user = useAuthStore((state) => state.user);
  const [error, setError] = useState("");
  const [isPaying, setIsPaying] = useState(false);
  /** The payment page to finish on, when the window can't open here. */
  const [paymentUrl, setPaymentUrl] = useState<string | null>(null);
  const [isDone, setIsDone] = useState(false);
  const organizationId = organization?._id;
  const reset = useCallback(() => {
    setError("");
    setPaymentUrl(null);
    setIsDone(false);
  }, []);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["contact-pack-offer"] });
    queryClient.invalidateQueries({ queryKey: ["contact-limit"] });
    queryClient.invalidateQueries({
      queryKey: ["organization", organizationId]
    });
    queryClient.invalidateQueries({ queryKey: ["billing-summary"] });
    queryClient.invalidateQueries({ queryKey: ["billing-usage"] });
  };

  const {
    mutate: sync,
    mutateAsync: syncAsync,
    isPending: isSyncing
  } = useMutation({
    mutationFn: () => syncContactPacks(),
    meta: { showToast: false },
    onSuccess: (res) => upsertOrganization(res.data.organization),
    onSettled: () => {
      setIsPaying(false);
      refresh();
    }
  });

  const openPayment = async (res: StartContactPacksResponse) => {
    const { subscriptionId, key, paymentUrl: url } = res.data;
    if (subscriptionId && key) {
      try {
        await loadRazorpayCheckout();
        if (!window.Razorpay) throw new Error("unavailable");
        setIsPaying(true);
        new window.Razorpay({
          key,
          subscription_id: subscriptionId,
          name: "Whatching",
          description: "Whatching contact packs",
          prefill: {
            name: user?.name || organization?.billingProfile?.legalName,
            email:
              organization?.billingProfile?.billingEmail || user?.email || "",
            contact: user?.phoneNumber || ""
          },
          notes: { organizationId: organizationId || "" },
          theme: { color: "#0f8f4f" },
          handler: () => {
            toast.success("Your contact packs are added.");
            setIsDone(true);
            sync();
          },
          modal: {
            confirm_close: true,
            ondismiss: () => {
              setIsPaying(false);
              refresh();
            }
          }
        }).open();
        return;
      } catch {
        setIsPaying(false);
      }
    }
    if (url) setPaymentUrl(url);
    else setError("The payment page couldn't open. Please try again.");
  };

  const { mutate: start, isPending: isStarting } = useMutation({
    mutationFn: (quantity: number) => startContactPacks(quantity),
    meta: { showToast: false },
    onMutate: () => {
      setError("");
      setPaymentUrl(null);
      setIsDone(false);
    },
    onSuccess: (res) => void openPayment(res),
    onError: (startError) => {
      setError(errorText(startError));
      refresh();
    }
  });

  const { mutate: remove, isPending: isRemoving } = useMutation({
    mutationFn: () => removeContactPacks(),
    meta: { showToast: false },
    onMutate: () => setError(""),
    onSuccess: (res) => {
      toast.success(res.message || "Your contact packs won't renew.");
      refresh();
    },
    onError: (removeError) => {
      setError(errorText(removeError));
      refresh();
    }
  });

  return {
    start: (quantity: number) => start(quantity),
    remove: () => remove(),
    /**
     * After paying on the payment page: check it. True when nothing is
     * left to pay.
     */
    checkPayment: async () => {
      try {
        await syncAsync();
        const fresh = await getContactPackOffer();
        return !fresh.data.pendingCheckout;
      } catch {
        return false;
      }
    },
    reset,
    paymentUrl,
    isDone,
    isStarting,
    isRemoving,
    isSyncing,
    isBusy: isStarting || isRemoving || isPaying || isSyncing,
    error
  };
}
