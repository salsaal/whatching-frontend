import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import { AlertTriangle, ExternalLink, ShoppingBag } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import {
  cancelStoreAddon,
  startStoreAddon,
  syncStoreAddon
} from "@/client-api/functions/organizations";
import type { StartStoreAddonResponse } from "@/client-api/types/organizations.type";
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
import { humanizeBillingMessage } from "@/lib/billing";
import { loadRazorpayCheckout } from "@/lib/razorpayCheckout";
import { shopifyManageUrl } from "@/lib/shopifyBilling";
import {
  storeAddonCancelText,
  storeAddonDescription,
  storeAddonView
} from "@/lib/storeAddon";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";
import { useOrganizationStore } from "@/stores/organizationStore";

type CardError = { message: string; needsBillingProfile: boolean };

const toCardError = (error: unknown): CardError => {
  const axiosError = error as AxiosError<{ message?: string }>;
  return {
    message: humanizeBillingMessage(
      axiosError.response?.data?.message ||
        "Something went wrong. Please try again."
    ),
    // 400: the India billing profile below isn't complete yet.
    needsBillingProfile: axiosError.response?.status === 400
  };
};

/**
 * Billing page: the ₹799/month Store add-on, its own Razorpay subscription
 * next to the plan's. Owner only, like the rest of the page.
 */
export function StoreAddonCard() {
  const queryClient = useQueryClient();
  const activeOrganization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const upsertOrganization = useOrganizationStore(
    (state) => state.upsertOrganization
  );
  const user = useAuthStore((state) => state.user);
  const [error, setError] = useState<CardError | null>(null);
  const [isConfirmingCancel, setIsConfirmingCancel] = useState(false);
  const [isPaying, setIsPaying] = useState(false);

  const access = activeOrganization?.storeAccess;
  const state = storeAddonView(access);

  const refreshOrganization = () =>
    queryClient.invalidateQueries({
      queryKey: ["organization", activeOrganization?._id]
    });

  const { mutate: sync } = useMutation({
    mutationFn: syncStoreAddon,
    meta: { showToast: false },
    onSuccess: (res) => upsertOrganization(res.data.organization),
    onSettled: () => {
      setIsPaying(false);
      refreshOrganization();
    }
  });

  const openCheckout = async (res: StartStoreAddonResponse) => {
    const { subscriptionId, key, paymentUrl } = res.data;
    try {
      await loadRazorpayCheckout();
      if (!window.Razorpay)
        throw new Error("Razorpay checkout is unavailable.");
      setIsPaying(true);
      new window.Razorpay({
        key,
        subscription_id: subscriptionId,
        name: "Whatching",
        description: "Whatching Store add-on",
        prefill: {
          name: user?.name || activeOrganization?.billingProfile?.legalName,
          email:
            activeOrganization?.billingProfile?.billingEmail ||
            user?.email ||
            "",
          contact: user?.phoneNumber || ""
        },
        notes: { organizationId: activeOrganization?._id || "" },
        theme: { color: "#0f8f4f" },
        handler: () => {
          toast.success(res.message || "The Store add-on is on.");
          sync();
        },
        modal: {
          confirm_close: true,
          ondismiss: () => {
            setIsPaying(false);
            toast.info(
              "Payment window closed. The Store add-on isn't on yet; you can finish it any time."
            );
            refreshOrganization();
          }
        }
      }).open();
    } catch {
      // Checkout.js didn't load: Razorpay's own payment page works too.
      setIsPaying(false);
      if (paymentUrl) {
        window.open(paymentUrl, "_blank", "noopener,noreferrer");
      } else {
        setError({
          message: "Razorpay checkout couldn't open. Please try again.",
          needsBillingProfile: false
        });
      }
    }
  };

  const { mutate: start, isPending: isStarting } = useMutation({
    mutationFn: startStoreAddon,
    meta: { showToast: false },
    onMutate: () => setError(null),
    onSuccess: (res) => openCheckout(res),
    onError: (startError) => setError(toCardError(startError))
  });

  const { mutate: cancel, isPending: isCancelling } = useMutation({
    mutationFn: cancelStoreAddon,
    meta: { showToast: false },
    onMutate: () => setError(null),
    onSuccess: (res) => {
      toast.success(res.message || "The Store add-on is cancelled.");
      refreshOrganization();
    },
    onError: (cancelError) => setError(toCardError(cancelError))
  });

  if (!access || !state) return null;

  const isBusy = isStarting || isCancelling || isPaying;
  const runAction = () => {
    if (state.action === "cancel") setIsConfirmingCancel(true);
    else start();
  };

  return (
    <section
      id="store-addon"
      className="scroll-mt-24 rounded-lg bg-white p-5 shadow-xs"
    >
      <div className="flex items-center gap-2">
        <ShoppingBag className="size-5 text-primary" />
        <h2 className="font-heading text-xl font-semibold">Store add-on</h2>
      </div>
      <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
        {storeAddonDescription(access)}
      </p>

      <div
        className={cn(
          "mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between",
          state.warning &&
            "rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-950"
        )}
      >
        <p className="flex items-start gap-2 text-sm font-medium">
          {state.warning && (
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
          )}
          {state.text}
        </p>
        {state.action === "shopify" ? (
          <Button asChild size="sm" variant="outline" className="shrink-0">
            <a
              href={shopifyManageUrl(activeOrganization)}
              target="_blank"
              rel="noreferrer"
            >
              {state.actionLabel}
              <ExternalLink className="size-4" />
            </a>
          </Button>
        ) : (
          state.action && (
            <Button
              size="sm"
              variant={state.action === "cancel" ? "outline" : "default"}
              className={cn(
                "shrink-0",
                state.action === "cancel" &&
                  "text-destructive hover:text-destructive"
              )}
              isLoading={isBusy}
              disabled={isBusy}
              onClick={runAction}
            >
              {state.actionLabel}
            </Button>
          )
        )}
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error.message}
          {error.needsBillingProfile && (
            <>
              {" "}
              <a
                href="#billing-profile"
                className="font-medium underline underline-offset-4"
              >
                Go to billing profile
              </a>
            </>
          )}
        </p>
      )}

      <AlertDialog
        open={isConfirmingCancel}
        onOpenChange={setIsConfirmingCancel}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel the Store add-on?</AlertDialogTitle>
            <AlertDialogDescription>
              {storeAddonCancelText(access)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => cancel()}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              Cancel add-on
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
