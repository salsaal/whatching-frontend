// Shopify billing (backend docs/SHOPIFY_BILLING_FRONTEND_SPEC.md). A
// workspace Shopify bills must never see a Razorpay checkout or a link to
// one (Shopify App Store rule 1.2.1): the web app points it to the
// Whatching app inside its Shopify admin instead. Pure helpers, tested.

import type {
  ShopifyBilling,
  ShopifyProductKey
} from "@/client-api/types/shopify.type";
import {
  formatCurrency,
  formatDate,
  getPlanByTier,
  plans
} from "@/lib/billing";
import type { Organization } from "@/stores/organizationStore";

export const SHOPIFY_APP_HANDLE = "whatching";
export const MANAGE_IN_SHOPIFY = "Manage in Shopify";
export const SHOPIFY_BILLED_TEXT = "Your plan is billed through Shopify.";
export const SHOPIFY_FROZEN_TEXT =
  "Your Shopify bill is unpaid, so Shopify has paused this subscription. Whatching keeps working for 3 days.";

type BillingFields = Pick<
  Organization,
  | "billingProvider"
  | "shopifyBilling"
  | "effectivePlanTier"
  | "planTier"
  | "paymentGraceUntil"
>;

export const isShopifyBilled = (
  organization?: Pick<Organization, "billingProvider"> | null
) => organization?.billingProvider === "shopify";

/**
 * The Whatching app in this store's Shopify admin. Without a shop yet,
 * Shopify admin itself (it asks which store).
 */
export const shopifyManageUrl = (
  organization?: Pick<Organization, "shopifyBilling"> | null
) => {
  const handle = organization?.shopifyBilling?.shopDomain
    ?.trim()
    .toLowerCase()
    .replace(/\.myshopify\.com$/, "");
  return handle && /^[a-z0-9][a-z0-9-]*$/.test(handle)
    ? `https://admin.shopify.com/store/${handle}/apps/${SHOPIFY_APP_HANDLE}`
    : "https://admin.shopify.com";
};

/** The web app's "billed through Shopify" card. */
export const shopifyBilledSummary = (organization?: BillingFields | null) => {
  const tier = organization?.effectivePlanTier || organization?.planTier;
  const billing = organization?.shopifyBilling;
  const status = String(billing?.status || "").toUpperCase();
  const periodEnd = billing?.currentPeriodEnd;
  let line: string | null = null;
  if (status === "FROZEN") {
    line = organization?.paymentGraceUntil
      ? `Your Shopify bill is unpaid, so Shopify has paused this subscription. Whatching keeps working until ${formatDate(organization.paymentGraceUntil)}.`
      : SHOPIFY_FROZEN_TEXT;
  } else if (status === "ACTIVE" && periodEnd) {
    line = `Renews ${formatDate(periodEnd)}`;
  } else if (periodEnd && new Date(periodEnd).getTime() > Date.now()) {
    line = `Ends ${formatDate(periodEnd)}`;
  }
  return {
    planName:
      !tier || tier === "none"
        ? "No plan"
        : `${getPlanByTier(tier)?.name || tier} plan`,
    line,
    frozen: status === "FROZEN"
  };
};

const PRODUCT_NAMES: Record<ShopifyProductKey, string> = {
  basic_store: "Basic + Store",
  pro_store: "Pro + Store",
  store_addon: "Store add-on"
};

export const shopifyProductName = (key: ShopifyProductKey) =>
  PRODUCT_NAMES[key];

/** "₹2,998/month": Shopify's price, from GET /shopify/billing. */
export const shopifyPriceLabel = (priceMonthly: number) =>
  `${formatCurrency(priceMonthly)}/month`;

/** The plan features a bundle card lists. */
export const shopifyProductFeatures = (key: ShopifyProductKey) => {
  const plan = plans.find(
    (item) => item.id === (key === "pro_store" ? "pro" : "basic")
  );
  if (!plan || key === "store_addon") return [];
  return [
    "Store included: order updates, cash-on-delivery checks and cart reminders",
    ...plan.features,
    ...(plan.bonusFeatures?.items || [])
  ];
};

/** Is this product the one Shopify is billing now? And its date line. */
export const shopifyCurrentLine = (
  billing: Pick<ShopifyBilling, "current">,
  key: ShopifyProductKey,
  now = new Date()
) => {
  const { current } = billing;
  if (current.product !== key) return null;
  const status = String(current.status || "").toUpperCase();
  if (status === "FROZEN") return "Paused by Shopify";
  if (status !== "ACTIVE") return null;
  if (
    current.trialEndsAt &&
    new Date(current.trialEndsAt).getTime() > now.getTime()
  ) {
    return `Free trial until ${formatDate(current.trialEndsAt)}`;
  }
  return current.currentPeriodEnd
    ? `Renews ${formatDate(current.currentPeriodEnd)}`
    : "Current plan";
};

export const isShopifyFrozen = (billing?: Pick<ShopifyBilling, "current">) =>
  String(billing?.current.status || "").toUpperCase() === "FROZEN";

/** Can the current Shopify subscription be cancelled from here? */
export const canCancelShopifyBilling = (
  billing?: Pick<ShopifyBilling, "current">
) =>
  Boolean(billing?.current.product) &&
  ["ACTIVE", "FROZEN"].includes(
    String(billing?.current.status || "").toUpperCase()
  );

/** Shopify sends the merchant back with ?billing=return or ?billing=tokens. */
export const isShopifyBillingReturn = (search: string) => {
  const value = new URLSearchParams(search).get("billing");
  return value === "return" || value === "tokens";
};
