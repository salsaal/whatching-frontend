import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { dismissAddOnsToRestore } from "@/client-api/functions/organizations";
import { StoreAddonButton } from "@/components/store/StoreAddonButton";
import { Button } from "@/components/ui/button";
import { useContactPacksPicker } from "@/hooks/useContactPacks";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { addOnsToRestoreText, addPacksLabel } from "@/lib/contactPacks";
import { isShopifyLinked } from "@/lib/shopifyBilling";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * Plan & billing, after a cancelled plan is resumed: the Store add-on and
 * contact packs the cancel stopped, with a button for each (the usual
 * payment steps) and "Not now". Owners only; not for workspaces billed
 * through Shopify. It goes away by itself once they renew again.
 */
export function AddOnsToRestore() {
  const queryClient = useQueryClient();
  const { isOwner } = useCurrentMembership();
  const organization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const upsertOrganization = useOrganizationStore(
    (state) => state.upsertOrganization
  );
  const openPacks = useContactPacksPicker((state) => state.openToAdd);
  const restore = organization?.addOnsToRestore;

  const { mutate: dismiss, isPending: isDismissing } = useMutation({
    mutationFn: () => dismissAddOnsToRestore(),
    meta: { showToast: false },
    onSuccess: () => {
      if (organization) {
        upsertOrganization({ ...organization, addOnsToRestore: null });
      }
      queryClient.invalidateQueries({
        queryKey: ["organization", organization?._id]
      });
    },
    onError: () => toast.error("That didn't work. Please try again.")
  });

  // Shopify workspaces manage add-ons in Shopify.
  if (!restore || !isOwner || isShopifyLinked(organization)) return null;
  const packs = Math.max(0, restore.contactPacks || 0);
  if (!restore.storeAddon && !packs) return null;

  return (
    <section className="rounded-lg border border-primary/20 bg-primary/5 p-4">
      <div className="flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <RotateCcw className="size-4" />
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <p className="pt-1.5 text-sm font-medium">
            {addOnsToRestoreText({
              storeAddon: restore.storeAddon,
              contactPacks: packs
            })}
          </p>
          <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
            {restore.storeAddon && <StoreAddonButton />}
            {packs > 0 && (
              <Button
                size="sm"
                variant={restore.storeAddon ? "outline" : "default"}
                onClick={() => openPacks(packs)}
              >
                {addPacksLabel(packs)}
              </Button>
            )}
            <button
              type="button"
              className="h-9 cursor-pointer text-sm font-medium text-muted-foreground hover:text-foreground hover:underline disabled:opacity-60"
              disabled={isDismissing}
              onClick={() => dismiss()}
            >
              Not now
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
