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

export const storeAddonDescription = (access?: PriceFields | null) =>
  `Connect your WooCommerce store: order confirmations, cash-on-delivery confirmations and cart reminders on WhatsApp. ${storeAddonPriceLabel(access)}.`;

/** The Plans page box. */
export const STORE_ADDON_PLANS_TEXT =
  "Connect your WooCommerce store: order confirmations, cash-on-delivery confirmations and cart reminders on WhatsApp. Free during the 7-day trial.";

export type StoreAddonAction =
  /** Billed through Shopify: a link to the Whatching app there. */
  "shopify" | "add" | "finish" | "cancel" | "turn_back_on" | "pay_now";

export type StoreAddonView = {
  text: string;
  /** A failed renewal shows as a warning. */
  warning?: boolean;
  action: StoreAddonAction | null;
  actionLabel?: string;
};

const ACTION_LABELS: Record<StoreAddonAction, string> = {
  shopify: "Manage in Shopify",
  add: "Add",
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

/**
 * The Billing card's line and button. An add-on the owner already started
 * (unpaid, starting later, failing or cancelled) wins over the trial and
 * grant lines: offering Add again there would only answer "already on".
 */
export const storeAddonView = (
  access?: OrganizationStoreAccess | null,
  now = new Date()
): StoreAddonView | null => {
  if (!access) return null;
  const { reason, addon } = access;

  if (reason === "plan") return view("Included in your plan.", null);

  // Bought inside Shopify (a plan on Razorpay, the add-on through Shopify):
  // only Shopify can change it, so no Razorpay button.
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
      return view("On, billed through Shopify.", "shopify");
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
        ? `Your Store add-on payment didn't go through. Your store keeps working until ${formatDate(addon.graceUntil)}.`
        : "Your Store add-on payment didn't go through.",
      "pay_now",
      { warning: true }
    );
  }
  if (addon.status === "authenticated") {
    return view(
      addon.startsAt ? `Starts on ${formatDate(addon.startsAt)}.` : "Starting.",
      "cancel"
    );
  }
  if (addon.status === "active" && !addon.cancelAtPeriodEnd) {
    return view(
      addon.paidThrough
        ? `On, renews ${formatDate(addon.paidThrough)}.`
        : "On.",
      "cancel"
    );
  }
  if (
    (addon.cancelAtPeriodEnd || addon.status === "cancelled") &&
    isFuture(addon.paidThrough, now)
  ) {
    return view(
      `Cancelled, works until ${formatDate(addon.paidThrough)}.`,
      "turn_back_on"
    );
  }

  if (reason === "trial") {
    return view(
      "Included in your free trial. Add the Store add-on to keep it after the trial.",
      "add"
    );
  }
  if (reason === "grant") {
    return view(`Free until ${formatDate(addon.grantedUntil)}.`, "add");
  }

  return view("Off.", "add", {
    actionLabel: `Add Store add-on, ${storeAddonPriceLabel(access)}`
  });
};

/** What the Cancel dialog says before cancelling. */
export const storeAddonCancelText = (
  access?: OrganizationStoreAccess | null
) =>
  access?.addon.status === "authenticated"
    ? "It hasn't started yet, so it's cancelled now and you won't be charged."
    : `Your store keeps working until ${formatDate(access?.addon.paidThrough)}; it won't renew.`;

/** A workspace without a paid plan has to choose one before the add-on. */
export const needsPlanForStoreAddon = (
  organization?: Pick<Organization, "planTier"> | null
) => !organization?.planTier || organization.planTier === "none";
