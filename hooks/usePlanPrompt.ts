import { useRouter } from "next/router";

import {
  CHOOSE_IN_SHOPIFY,
  isShopifyBilled,
  isShopifyLinked,
  MANAGE_IN_SHOPIFY,
  shopifyManageUrl
} from "@/lib/shopifyBilling";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * Where "choose / change a plan" prompts go: the Plans page, or, for a
 * workspace linked to Shopify, the Whatching app in its Shopify admin
 * ("Manage in Shopify" when Shopify bills it, else "Choose a plan in
 * Shopify").
 */
export const usePlanPrompt = () => {
  const router = useRouter();
  const organization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const shopify = isShopifyLinked(organization);
  const shopifyUrl = shopifyManageUrl(organization);
  const shopifyLabel = isShopifyBilled(organization)
    ? MANAGE_IN_SHOPIFY
    : CHOOSE_IN_SHOPIFY;
  return {
    isShopify: shopify,
    href: shopify ? shopifyUrl : "/plans",
    /** The button's own label, or the Shopify one. */
    label: (label: string) => (shopify ? shopifyLabel : label),
    open: () => {
      if (shopify) window.open(shopifyUrl, "_blank", "noopener,noreferrer");
      else router.push("/plans");
    }
  };
};
