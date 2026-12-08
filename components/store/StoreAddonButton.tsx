import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { InvoiceDetailsDialog } from "@/components/billing/InvoiceDetails";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { useStoreAddonPurchase } from "@/hooks/useStoreAddonPurchase";
import { getPlanStatus } from "@/lib/planStatus";
import { isShopifyLinked } from "@/lib/shopifyBilling";
import { needsPlanForStoreAddon } from "@/lib/storeAddon";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * Buying the Store add-on, right where it's explained (the Store page):
 * what it costs today (the offer's line), then the payment window. Asks
 * for invoice details first when they're missing. A workspace without a
 * plan chooses one first; one linked to Shopify buys there; anyone but the
 * owner is asked to ask the owner.
 */
export function StoreAddonButton({
  label,
  showSummary = true,
  className
}: {
  /** The button's words; "Add Store add-on" by default. */
  label?: string;
  /** The offer's "₹X today, then ₹499 a month…" line under the button. */
  showSummary?: boolean;
  className?: string;
}) {
  const { isOwner, isLoading: isMembershipLoading } = useCurrentMembership();
  const organization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const linked = isShopifyLinked(organization);
  const needsPlan = needsPlanForStoreAddon(organization);
  const purchase = useStoreAddonPurchase({
    enabled: !linked && !needsPlan
  });
  const [askInvoiceDetails, setAskInvoiceDetails] = useState(false);

  if (isMembershipLoading) return <Skeleton className="h-9 w-40" />;
  if (!isOwner) {
    return (
      <p className={cn("text-sm text-muted-foreground", className)}>
        Ask your workspace owner to add the Store add-on.
      </p>
    );
  }
  if (linked) {
    const action = getPlanStatus(organization).action;
    return action?.kind === "external" ? (
      <Button asChild size="sm" className={className}>
        <a href={action.href} target="_blank" rel="noreferrer">
          {action.label}
          <ExternalLink className="size-4" />
        </a>
      </Button>
    ) : null;
  }
  if (needsPlan) {
    return (
      <Button asChild size="sm" className={className}>
        <Link href="/plans">Choose a plan</Link>
      </Button>
    );
  }
  if (purchase.isLoadingOffer) return <Skeleton className="h-9 w-48" />;

  const offer = purchase.offer;
  if (offer && !offer.canBuy) {
    return (
      <p className={cn("text-sm text-muted-foreground", className)}>
        {offer.message}{" "}
        {/resume/i.test(offer.message || "") && (
          <Link
            href="/settings/billing"
            className="font-medium text-primary hover:underline"
          >
            Plan &amp; billing
          </Link>
        )}
      </p>
    );
  }

  const isPending =
    organization?.storeAccess?.addon.status === "pending" &&
    Boolean(organization?.storeAccess?.addon.checkoutUrl);
  const buy = () => {
    if (offer?.needsBillingProfile) setAskInvoiceDetails(true);
    else purchase.start();
  };

  return (
    <div className={cn("space-y-1.5", className)}>
      <Button
        size="sm"
        isLoading={purchase.isBusy}
        disabled={purchase.isBusy}
        onClick={buy}
      >
        {isPending ? "Finish payment" : label || "Add Store add-on"}
      </Button>
      {showSummary && offer?.summary && (
        <p className="text-sm text-muted-foreground">{offer.summary}</p>
      )}
      {purchase.error && (
        <p role="alert" className="text-sm text-destructive">
          {purchase.error}
        </p>
      )}
      <InvoiceDetailsDialog
        open={askInvoiceDetails}
        onOpenChange={setAskInvoiceDetails}
        description="These go on your GST invoices. Then the payment window opens."
        onSaved={() => purchase.start()}
      />
    </div>
  );
}
