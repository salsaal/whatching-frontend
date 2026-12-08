import { AlertTriangle, ExternalLink, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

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
import { useStoreAddonPurchase } from "@/hooks/useStoreAddonPurchase";
import { shopifyManageUrl } from "@/lib/shopifyBilling";
import { storeAddonCancelText, storeAddonView } from "@/lib/storeAddon";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * Plan & billing: the Store add-on as one row with one button. Buying it
 * from nothing happens on the Store page (it's explained there); finishing
 * a payment, paying again, turning it back on and cancelling work here.
 */
export function StoreAddonCard({
  cancelOnly = false
}: {
  /** Inside "What you pay": just the Cancel link and its question. */
  cancelOnly?: boolean;
} = {}) {
  const organization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const access = organization?.storeAccess;
  const state = storeAddonView(access);
  const [isConfirmingCancel, setIsConfirmingCancel] = useState(false);
  const purchase = useStoreAddonPurchase({ enabled: false });

  if (!access || !state) return null;

  const button = (() => {
    if (!state.action) return null;
    if (state.action === "shopify") {
      return (
        <Button asChild size="sm" variant="outline" className="shrink-0">
          <a
            href={shopifyManageUrl(organization)}
            target="_blank"
            rel="noreferrer"
          >
            {state.actionLabel}
            <ExternalLink className="size-4" />
          </a>
        </Button>
      );
    }
    if (state.action === "store_page") {
      return (
        <Button asChild size="sm" variant="outline" className="shrink-0">
          <Link href="/store">{state.actionLabel}</Link>
        </Button>
      );
    }
    if (state.action === "cancel") {
      return (
        <button
          type="button"
          className="shrink-0 cursor-pointer text-sm font-medium text-muted-foreground hover:text-destructive hover:underline disabled:opacity-60"
          disabled={purchase.isBusy}
          onClick={() => setIsConfirmingCancel(true)}
        >
          Cancel
        </button>
      );
    }
    return (
      <Button
        size="sm"
        className="shrink-0"
        isLoading={purchase.isBusy}
        disabled={purchase.isBusy}
        onClick={purchase.start}
      >
        {state.actionLabel}
      </Button>
    );
  })();

  const cancelDialog = (
    <AlertDialog open={isConfirmingCancel} onOpenChange={setIsConfirmingCancel}>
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
            onClick={purchase.cancel}
            className="bg-destructive text-white hover:bg-destructive/90"
          >
            Cancel add-on
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  if (cancelOnly) {
    return state.action === "cancel" ? (
      <>
        {button}
        {purchase.error && (
          <span role="alert" className="block text-sm text-destructive">
            {purchase.error}
          </span>
        )}
        {cancelDialog}
      </>
    ) : null;
  }

  return (
    <section id="store-addon" className="scroll-mt-24">
      <div
        className={cn(
          "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between",
          state.warning &&
            "rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-950"
        )}
      >
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
            <ShoppingBag className="size-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium">Store add-on</p>
            <p
              className={cn(
                "flex items-start gap-1.5 text-sm",
                state.warning ? "text-amber-900" : "text-muted-foreground"
              )}
            >
              {state.warning && (
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
              )}
              {state.text}
            </p>
          </div>
        </div>
        {button}
      </div>

      {purchase.error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {purchase.error}
        </p>
      )}

      {cancelDialog}
    </section>
  );
}
