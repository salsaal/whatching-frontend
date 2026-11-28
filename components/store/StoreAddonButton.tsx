import Link from "next/link";

import { Button } from "@/components/ui/button";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { needsPlanForStoreAddon } from "@/lib/storeAddon";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * Where to get the Store add-on: the Billing card for the owner (the Plans
 * page first when there's no plan yet), or a note for everyone else.
 */
export function StoreAddonButton({ className }: { className?: string }) {
  const { isOwner } = useCurrentMembership();
  const needsPlan = useOrganizationStore((state) =>
    needsPlanForStoreAddon(state.activeOrganization)
  );

  if (!isOwner) {
    return (
      <p className={className}>
        Ask your organisation owner to add the Store add-on.
      </p>
    );
  }
  return (
    <Button asChild size="sm" className={className}>
      <Link href={needsPlan ? "/plans" : "/settings/billing#store-addon"}>
        {needsPlan ? "See plans" : "Add Store add-on"}
      </Link>
    </Button>
  );
}
