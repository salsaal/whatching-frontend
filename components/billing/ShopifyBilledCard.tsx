import { AlertTriangle, ExternalLink, Store } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  MANAGE_IN_SHOPIFY,
  SHOPIFY_BILLED_TEXT,
  shopifyBilledSummary,
  shopifyManageUrl
} from "@/lib/shopifyBilling";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * Billing and Plans for a workspace Shopify bills: one card in place of
 * every Razorpay button (Shopify App Store rule 1.2.1).
 */
export function ShopifyBilledCard({ className }: { className?: string }) {
  const organization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const { planName, line, frozen } = shopifyBilledSummary(organization);

  return (
    <section
      className={cn(
        "flex flex-col gap-4 rounded-lg bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between",
        className
      )}
    >
      <div className="flex gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-sm bg-primary/10 text-primary">
          <Store className="size-5" />
        </div>
        <div>
          <p className="font-heading text-lg font-semibold">
            {SHOPIFY_BILLED_TEXT}
          </p>
          <p className="mt-0.5 text-sm font-medium">{planName}</p>
          {line && (
            <p
              className={cn(
                "mt-1 flex gap-1.5 text-sm",
                frozen ? "text-amber-800" : "text-muted-foreground"
              )}
            >
              {frozen && <AlertTriangle className="mt-0.5 size-4 shrink-0" />}
              {line}
            </p>
          )}
        </div>
      </div>
      <Button asChild className="shrink-0">
        <a
          href={shopifyManageUrl(organization)}
          target="_blank"
          rel="noreferrer"
        >
          {MANAGE_IN_SHOPIFY}
          <ExternalLink className="size-4" />
        </a>
      </Button>
    </section>
  );
}
