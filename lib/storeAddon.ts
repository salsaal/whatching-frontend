// The Store add-on (backend docs/STORE_ADDON_FRONTEND_SPEC.md): what the
// Billing card says and offers in each state, kept pure so every state can
// be tested. The price is the Razorpay one, from
// organization.storeAccess: ₹499/month with GST included since 29 Nov 2026
// (priceIncludesGst), unlike Basic and Pro. Shopify's prices come from its
// own billing API.

import { formatCurrency, formatDate } from "@/lib/billing";
import type {
  Organization,
  OrganizationStoreAccess
} from "@/stores/organizationStore";

/** Only until the organization (with storeAccess) has loaded. */
export const STORE_ADDON_PRICE_MONTHLY = 499;

type PriceFields = Pick<
  OrganizationStoreAccess,
  "priceMonthly" | "priceIncludesGst"
>;

/** "₹499/month incl. GST"; "+ GST" only when the API says it's added on top. */
export const storeAddonPriceLabel = (access?: PriceFields | null) =>
  `${formatCurrency(access?.priceMonthly || STORE_ADDON_PRICE_MONTHLY)}/month ${
    access?.priceIncludesGst === false ? "+ GST" : "incl. GST"
  }`;

/** The Whatching app's listing on the Shopify App Store. */
export const DEFAULT_SHOPIFY_LISTING_URL =
  "https://apps.shopify.com/whatching-1";

/**
 * Where "Install from the Shopify App Store" goes: NEXT_PUBLIC_SHOPIFY_LISTING_URL
 * if Shopify ever renames the listing (the older _APP_STORE_URL name still
 * works), else the live listing. Written out in full so Next.js inlines it
 * at build time.
 */
export const shopifyAppStoreUrl = () => {
  const value = (
    process.env.NEXT_PUBLIC_SHOPIFY_LISTING_URL ||
    process.env.NEXT_PUBLIC_SHOPIFY_APP_STORE_URL ||
    ""
  ).trim();
  return /^https:\/\//.test(value) ? value : DEFAULT_SHOPIFY_LISTING_URL;
};

/** A Store add-on paid on the Whatching website that still renews. */
export const paysStoreAddonOnWebsite = (
  access?: Pick<OrganizationStoreAccess, "addon"> | null
) =>
  access?.addon?.source === "razorpay" &&
  ["authenticated", "active", "past_due"].includes(access.addon.status) &&
  !access.addon.cancelAtPeriodEnd;

/** What the add-on does, in one line (both store types). */
export const STORE_ADDON_WHAT =
  "Order updates, cash-on-delivery confirmations and cart reminders on WhatsApp for your online store.";

export type StoreAddonAction =
  /** Billed through Shopify: a link to the Whatching app there. */
  | "shopify"
  /** Buying from nothing happens on the Store page, where it's explained. */
  | "store_page"
  | "finish"
  | "cancel"
  | "turn_back_on"
  | "pay_now";

export type StoreAddonView = {
  text: string;
  /** A failed renewal shows as a warning. */
  warning?: boolean;
  action: StoreAddonAction | null;
  actionLabel?: string;
};

const ACTION_LABELS: Record<StoreAddonAction, string> = {
  shopify: "Manage in Shopify",
  store_page: "Add",
  finish: "Finish payment",
  cancel: "Cancel",
  turn_back_on: "Turn back on",
  pay_now: "Pay now"
};

const isFuture = (value: string | null | undefined, now: Date) => {
  if (!value) return false;
  const time = new Date(value).getTime();
  return Number.isFinite(time) && time > now.getTime();
};

const view = (
  text: string,
  action: StoreAddonAction | null,
  extra: Partial<StoreAddonView> = {}
): StoreAddonView => ({
  text,
  action,
  actionLabel: action ? ACTION_LABELS[action] : undefined,
  ...extra
});

const monthly = (access: PriceFields) =>
  `${formatCurrency(access.priceMonthly || STORE_ADDON_PRICE_MONTHLY)}`;

/**
 * The Store add-on row on Plan & billing: one line and one button. An
 * add-on the owner already started (unpaid, failing, cancelled, on) wins
 * over the trial and free lines. Bought mid-plan, it renews together with
 * the plan, so its date is the plan's.
 */
export const storeAddonView = (
  access?: OrganizationStoreAccess | null,
  now = new Date()
): StoreAddonView | null => {
  if (!access) return null;
  const { reason, addon } = access;

  if (reason === "plan") return view("Included in your plan.", null);

  // Bought inside Shopify: only Shopify can change it.
  if (addon.source === "shopify") {
    if (addon.status === "past_due") {
      return view(
        addon.graceUntil
          ? `Your Shopify bill is unpaid, so Shopify has paused the Store add-on. Your store keeps working until ${formatDate(addon.graceUntil)}.`
          : "Your Shopify bill is unpaid, so Shopify has paused the Store add-on.",
        "shopify",
        { warning: true }
      );
    }
    if (addon.status === "active") {
      return view("Billed by Shopify.", "shopify");
    }
    if (isFuture(addon.paidThrough, now)) {
      return view(
        `Cancelled in Shopify, works until ${formatDate(addon.paidThrough)}.`,
        "shopify"
      );
    }
  }

  if (addon.status === "pending" && addon.checkoutUrl) {
    return view("Payment not finished.", "finish");
  }
  if (addon.status === "past_due") {
    return view(
      addon.graceUntil
        ? `Payment didn't go through. Your store keeps working until ${formatDate(addon.graceUntil)}.`
        : "Payment didn't go through.",
      "pay_now",
      { warning: true }
    );
  }
  const live = addon.status === "active" || addon.status === "authenticated";
  if (live && !addon.cancelAtPeriodEnd) {
    const renews = addon.startsWithPlan
      ? addon.startsAt || addon.paidThrough
      : addon.status === "authenticated"
        ? addon.startsAt
        : addon.paidThrough;
    if (addon.startsWithPlan) {
      return view(
        renews
          ? `${monthly(access)} · renews with your plan on ${formatDate(renews)}.`
          : `${monthly(access)} · renews with your plan.`,
        "cancel"
      );
    }
    if (addon.status === "authenticated") {
      return view(
        renews
          ? `${monthly(access)} a month from ${formatDate(renews)}.`
          : "Starting.",
        "cancel"
      );
    }
    return view(
      renews ? `${monthly(access)} · renews ${formatDate(renews)}.` : "On.",
      "cancel"
    );
  }
  if (
    (addon.cancelAtPeriodEnd || addon.status === "cancelled") &&
    isFuture(addon.paidThrough, now)
  ) {
    return view(
      `Works until ${formatDate(addon.paidThrough)}, won't renew.`,
      "turn_back_on"
    );
  }

  if (reason === "trial") {
    return view(
      `Included in your trial. ${monthly(access)} a month after it if you keep it.`,
      "store_page",
      { actionLabel: "Keep it after the trial" }
    );
  }
  if (reason === "grant") {
    return view(
      `Free until ${formatDate(addon.grantedUntil)}. ${monthly(access)} a month after that if you keep it.`,
      "store_page",
      {
        actionLabel: `Keep it after ${formatDate(addon.grantedUntil).replace(/ \d{4}$/, "")}`
      }
    );
  }

  return view(`Off. ${storeAddonPriceLabel(access)}.`, "store_page");
};

/** What the Cancel dialog says before cancelling. */
export const storeAddonCancelText = (
  access?: OrganizationStoreAccess | null
) => {
  const addon = access?.addon;
  // Bought mid-plan and approved: today's days are paid, through the
  // plan's renewal.
  if (addon?.status === "authenticated" && !addon.startsWithPlan) {
    return "It hasn't started yet, so it's cancelled now and you won't be charged.";
  }
  const until = addon?.paidThrough || addon?.startsAt;
  return until
    ? `Your store keeps working until ${formatDate(until)}; it won't renew.`
    : "It won't renew.";
};

/** A workspace without a paid plan has to choose one before the add-on. */
export const needsPlanForStoreAddon = (
  organization?: Pick<Organization, "planTier"> | null
) => !organization?.planTier || organization.planTier === "none";
