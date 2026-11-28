import { useRouter } from "next/router";

import {
  MANAGE_IN_SHOPIFY,
  isShopifyBilled,
  shopifyManageUrl
} from "@/lib/shopifyBilling";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * Where "choose / change a plan" prompts go: the Plans page, or, for a
 * workspace Shopify bills, the Whatching app in its Shopify admin.
 */
export const usePlanPrompt = () => {
  const router = useRouter();
  const organization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const shopify = isShopifyBilled(organization);
  const shopifyUrl = shopifyManageUrl(organization);
  return {
    isShopifyBilled: shopify,
    href: shopify ? shopifyUrl : "/plans",
    /** The button's own label, or "Manage in Shopify". */
    label: (label: string) => (shopify ? MANAGE_IN_SHOPIFY : label),
    open: () => {
      if (shopify) window.open(shopifyUrl, "_blank", "noopener,noreferrer");
      else router.push("/plans");
    }
  };
};
