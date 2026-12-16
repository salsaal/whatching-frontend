// Shopify billing (backend docs/SHOPIFY_BILLING_FRONTEND_SPEC.md). A
// workspace linked to Shopify must never see a Razorpay checkout or a link
// to one (Shopify App Store rule 1.2.1): the web app points it to the
// Whatching app inside its Shopify admin instead. Pure helpers, tested.

import type {
  ShopifyBilling,
  ShopifyProductKey
} from "@/client-api/types/shopify.type";
import {
  formatCurrency,
  formatDate,
  getPlanByTier,
  isAdminGrantedPlan,
  plans
} from "@/lib/billing";
import type { Organization } from "@/stores/organizationStore";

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

/**
 * Linked to Shopify: plans, the Store add-on and AI tokens are bought in
 * the Whatching app inside Shopify admin, never with a Razorpay checkout
 * here (Shopify App Store rule 1.2.1). Linking alone doesn't mean Shopify
 * bills anything: see isShopifyBilled.
 */
export const isShopifyLinked = (
  organization?: Pick<Organization, "billingProvider"> | null
) => organization?.billingProvider === "shopify";

const LIVE_SHOPIFY_STATUSES = new Set(["ACTIVE", "FROZEN", "PENDING"]);

/** A Shopify subscription that's on, paused for payment, or awaiting approval. */
export const hasLiveShopifySubscription = (
  organization?: Pick<Organization, "shopifyBilling"> | null,
  now = Date.now()
) => {
  const status = String(
    organization?.shopifyBilling?.status || ""
  ).toUpperCase();
  if (LIVE_SHOPIFY_STATUSES.has(status)) return true;
  // Cancelled in Shopify but still paid for: Shopify's "Ends {date}".
  const periodEnd = organization?.shopifyBilling?.currentPeriodEnd;
  return (
    status === "CANCELLED" &&
    Boolean(periodEnd) &&
    new Date(periodEnd as string).getTime() > now
  );
};

/**
 * Shopify really bills this workspace: linked, with a live Shopify
 * subscription, and no free plan from Whatching running (that wins).
 * Only then does the app say "billed through Shopify".
 */
export const isShopifyBilled = (
  organization?: Organization | null,
  now = Date.now()
) =>
  isShopifyLinked(organization) &&
  !isAdminGrantedPlan(organization, now) &&
  hasLiveShopifySubscription(organization, now);

/** Where a linked workspace chooses or changes its plan. */
export const CHOOSE_IN_SHOPIFY = "Choose a plan in Shopify";

/**
 * The Whatching app in this store's Shopify admin. Shopify admin takes the
 * app's Client ID in place of its handle (the dev and production apps have
 * different handles). Without a shop or the Client ID, Shopify admin itself
 * (it asks which store).
 */
export const shopifyManageUrl = (
  organization?: Pick<Organization, "shopifyBilling"> | null
) => {
  const store = organization?.shopifyBilling?.shopDomain
    ?.trim()
    .toLowerCase()
    .replace(/\.myshopify\.com$/, "");
  // Written out in full: Next.js inlines it at build time.
  const clientId = (process.env.NEXT_PUBLIC_SHOPIFY_API_KEY || "").trim();
  return store &&
    /^[a-z0-9][a-z0-9-]*$/.test(store) &&
    /^[A-Za-z0-9]+$/.test(clientId)
    ? `https://admin.shopify.com/store/${store}/apps/${clientId}`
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

/**
 * A Shopify price in the currency the store is charged in: rupees as on
 * the website ("₹2,998"), anything else with cents ("$32.21").
 */
export const shopifyPrice = (amount: number, currency?: string | null) => {
  const code = (currency || "INR").toUpperCase();
  if (code === "INR") return formatCurrency(amount);
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${code}`;
  }
};

/** "₹2,998/month" or "$32.21/month": Shopify's price, from GET /shopify/billing. */
export const shopifyPriceLabel = (
  priceMonthly: number,
  currency?: string | null
) => `${shopifyPrice(priceMonthly, currency)}/month`;

/** Under Shopify's prices: its approval page adds "plus any applicable taxes". */
export const SHOPIFY_TAXES_TEXT =
  "Shopify adds any applicable taxes to its bill.";

/**
 * products[].trialDays: the free trial, the trial days left when switching
 * during it, or the paid days left when subscribing again after a cancel.
 * Billing starts after them in every case.
 */
export const shopifyNoChargeLine = (trialDays: number) =>
  trialDays > 0
    ? `No charge for the first ${trialDays === 1 ? "day" : `${trialDays} days`}`
    : null;

const isFuture = (value: string | null | undefined, now: Date) => {
  if (!value) return false;
  const time = new Date(value).getTime();
  return Number.isFinite(time) && time > now.getTime();
};

type SubscriptionDates = {
  trialEndsAt?: string | null;
  currentPeriodEnd?: string | null;
};

/**
 * When access ends if the subscription stops now. During the free trial
 * nothing was charged, so it's the trial's end: Shopify's currentPeriodEnd
 * is then the end of the first paid month.
 */
export const shopifyWorksUntil = (
  current?: SubscriptionDates | null,
  now = new Date()
) => {
  const trialEnd = current?.trialEndsAt;
  const periodEnd = current?.currentPeriodEnd;
  if (
    trialEnd &&
    isFuture(trialEnd, now) &&
    (!periodEnd || new Date(trialEnd).getTime() < new Date(periodEnd).getTime())
  ) {
    return trialEnd;
  }
  return periodEnd || null;
};

/** The Unlink / Disconnect confirm line while a Shopify subscription is on. */
export const shopifyUnlinkWarning = (
  current?: (SubscriptionDates & { status?: string | null }) | null,
  now = new Date()
) => {
  if (String(current?.status || "").toUpperCase() !== "ACTIVE") return null;
  const until = shopifyWorksUntil(current, now);
  return until
    ? `This also cancels your Shopify subscription. Everything keeps working until ${formatDate(until)}.`
    : "This also cancels your Shopify subscription.";
};

/** After an unlink or disconnect: data.shopifyBilling. */
export const shopifyCancelledByUnlinkText = (
  result?: { cancelled?: boolean; paidUntil?: string | null } | null
) => {
  if (!result?.cancelled) return null;
  return result.paidUntil
    ? `Your Shopify subscription is cancelled. Everything keeps working until ${formatDate(result.paidUntil)}.`
    : "Your Shopify subscription is cancelled.";
};

/** Deleting a workspace Shopify bills cancels that subscription first. */
export const shopifyCancelledOnDelete = (
  organization?: Pick<Organization, "shopifyBilling"> | null
) =>
  ["ACTIVE", "FROZEN"].includes(
    String(organization?.shopifyBilling?.status || "").toUpperCase()
  );

/** The plan features a bundle card lists. */
export const shopifyProductFeatures = (key: ShopifyProductKey) => {
  const plan = plans.find(
    (item) => item.id === (key === "pro_store" ? "pro" : "basic")
  );
  if (!plan || key === "store_addon") return [];
  return [
    // Cart reminders are WooCommerce-only (App Store rule 1.1.4).
    "Store included: order updates and cash-on-delivery checks",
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

/**
 * A cancelled subscription still running to its paid end. The path stays
 * bundle / addon then, so it can be taken again.
 */
export const shopifyCancelledLine = (
  billing: Pick<ShopifyBilling, "current">,
  key: ShopifyProductKey,
  now = new Date()
) => {
  const { current } = billing;
  if (current.product !== key) return null;
  if (String(current.status || "").toUpperCase() !== "CANCELLED") return null;
  return isFuture(current.currentPeriodEnd, now)
    ? `Cancelled, works until ${formatDate(current.currentPeriodEnd)}`
    : null;
};

export const isShopifyFrozen = (billing?: Pick<ShopifyBilling, "current">) =>
  String(billing?.current.status || "").toUpperCase() === "FROZEN";

/** A subscription Shopify still holds: active, or paused for an unpaid bill. */
export const hasLiveShopifyBilling = (
  billing?: Pick<ShopifyBilling, "current">
) =>
  Boolean(billing?.current.product) &&
  ["ACTIVE", "FROZEN"].includes(
    String(billing?.current.status || "").toUpperCase()
  );

/**
 * Can the current Shopify subscription be cancelled from here? Only an
 * active one: Shopify cancels only those, and the backend answers 409
 * otherwise. A frozen one ends when the bill stays unpaid.
 */
export const canCancelShopifyBilling = (
  billing?: Pick<ShopifyBilling, "current">
) =>
  Boolean(billing?.current.product) &&
  String(billing?.current.status || "").toUpperCase() === "ACTIVE";

/** Shopify sends the merchant back with ?billing=return or ?billing=tokens. */
export const isShopifyBillingReturn = (search: string) => {
  const value = new URLSearchParams(search).get("billing");
  return value === "return" || value === "tokens";
};
