import Link from "next/link";

import { PlansLink } from "@/components/billing/PlansLink";
import { Button } from "@/components/ui/button";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { isShopifyBilled } from "@/lib/shopifyBilling";
import { needsPlanForStoreAddon } from "@/lib/storeAddon";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * Where to get the Store add-on: the Billing card for the owner (the Plans
 * page first when there's no plan yet; Shopify admin when Shopify bills
 * the workspace), or a note for everyone else.
 */
export function StoreAddonButton({ className }: { className?: string }) {
  const { isOwner } = useCurrentMembership();
  const organization = useOrganizationStore(
    (state) => state.activeOrganization
  );

  if (!isOwner) {
    return (
      <p className={className}>
        Ask your organisation owner to add the Store add-on.
      </p>
    );
  }
  if (isShopifyBilled(organization) || needsPlanForStoreAddon(organization)) {
    return (
      <Button asChild size="sm" className={className}>
        <PlansLink>See plans</PlansLink>
      </Button>
    );
  }
  return (
    <Button asChild size="sm" className={className}>
      <Link href="/settings/billing#store-addon">Add Store add-on</Link>
    </Button>
  );
}
