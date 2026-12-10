// Paying monthly, quarterly or yearly (backend Phase 3). Prices come
// from GET /billing/plans; this file only picks them and says them. When
// the backend offers monthly only (production until the owner's go), every
// page looks as it did before: no switch, no period words.

import type {
  BillingPeriod,
  BillingPlan,
  BillingPlanPeriod
} from "@/client-api/types/organizations.type";
import { formatPaise } from "@/lib/billing";
import type { RazorpayCheckoutOptions } from "@/lib/razorpayCheckout";
import type { Organization } from "@/stores/organizationStore";

export const BILLING_PERIODS: BillingPeriod[] = [
  "monthly",
  "quarterly",
  "yearly"
];

export const isBillingPeriod = (value: unknown): value is BillingPeriod =>
  typeof value === "string" && (BILLING_PERIODS as string[]).includes(value);

/** The switch on the Plans page. */
export const PERIOD_OPTION: Record<BillingPeriod, string> = {
  monthly: "Monthly",
  quarterly: "Quarterly",
  yearly: "Yearly"
};

/** "paid quarterly", "billed yearly" (owner, 11 Dec: not "every 3 months"). */
export const PERIOD_WORD: Record<BillingPeriod, string> = {
  monthly: "monthly",
  quarterly: "quarterly",
  yearly: "yearly"
};

/** After an amount: "₹8,138.46 a quarter", "₹29,721.84 a year". */
export const PERIOD_EVERY: Record<BillingPeriod, string> = {
  monthly: "a month",
  quarterly: "a quarter",
  yearly: "a year"
};

/** Shown wherever yearly is chosen or paid. */
export const YEARLY_BY_CARD =
  "Paid by card (Visa or Mastercard). Your bank may ask you to approve each yearly payment.";

/** How often the workspace pays now; monthly when the backend doesn't say. */
export const periodOf = (
  organization: Organization | null | undefined
): BillingPeriod =>
  isBillingPeriod(organization?.billingPeriod)
    ? organization.billingPeriod
    : "monthly";

/**
 * A change of how often they pay that waits for the renewal: the period it
 * moves to, or null for none or a change of plan only.
 */
export const waitingPeriodOf = (
  organization: Organization | null | undefined
): BillingPeriod | null => {
  const next = organization?.scheduledBillingPeriod;
  return isBillingPeriod(next) && next !== periodOf(organization) ? next : null;
};

/**
 * "paid yearly" for a plan Razorpay bills quarterly or yearly; null
 * for monthly, Shopify, or no subscription (nothing to say).
 */
export const paidPeriodText = (
  organization: Organization | null | undefined
) => {
  const period = periodOf(organization);
  if (
    period === "monthly" ||
    organization?.billingProvider === "shopify" ||
    !organization?.razorpaySubscriptionId
  ) {
    return null;
  }
  return `paid ${PERIOD_WORD[period]}`;
};

/**
 * One period's prices for Basic or Pro. Monthly falls back to the plan's
 * own prices, so older answers without `periods` still work.
 */
export const planPeriod = (
  plan: BillingPlan | null | undefined,
  period: BillingPeriod
): BillingPlanPeriod | null => {
  if (!plan || plan.byRequest) return null;
  const listed = plan.periods?.find((option) => option.period === period);
  if (listed) return listed;
  if (period === "monthly" && plan.pricePaise && plan.chargePaise) {
    return {
      period: "monthly",
      months: 1,
      perMonthPaise: plan.pricePaise,
      pricePaise: plan.pricePaise,
      chargePaise: plan.chargePaise,
      savingPaise: 0,
      cardOnly: false
    };
  }
  return null;
};

/**
 * "Save 7%" on the switch (owner, 11 Dec): what a period saves against
 * paying monthly for as long, rounded down, the smaller of Basic's and
 * Pro's so it's true for both. 0 for monthly or when nothing is saved.
 */
export const periodSavingPercent = (
  plans: BillingPlan[],
  period: BillingPeriod
) => {
  if (period === "monthly") return 0;
  const percents = plans.flatMap((plan) => {
    const option = planPeriod(plan, period);
    const monthly = planPeriod(plan, "monthly");
    if (!option || !monthly?.pricePaise || !option.months) return [];
    // Whole numbers, so 60000 of 749700 is 8, never 7.99… by rounding.
    const full = monthly.pricePaise * option.months;
    return [Math.floor((option.savingPaise * 100) / full)];
  });
  return percents.length ? Math.max(0, Math.min(...percents)) : 0;
};

/** The periods Basic or Pro can be bought for, in order; monthly always. */
export const offeredPeriods = (plans: BillingPlan[]): BillingPeriod[] =>
  BILLING_PERIODS.filter(
    (period) =>
      period === "monthly" ||
      plans.some(
        (plan) =>
          !plan.byRequest &&
          plan.periods?.some((option) => option.period === period)
      )
  );

/**
 * The Monthly · Quarterly · Yearly switch: only when there's a choice,
 * and never for a workspace Shopify bills (Shopify stays monthly).
 */
export const showsPeriodSwitch = (
  plans: BillingPlan[],
  organization: Organization | null | undefined
) =>
  organization?.billingProvider !== "shopify" &&
  offeredPeriods(plans).length > 1;

/**
 * What a plan says for a period: the price a month, the exact bill and the
 * saving in rupees. Monthly reads as it always has.
 */
export const periodPriceText = (plan: BillingPlan, period: BillingPeriod) => {
  if (plan.byRequest) {
    return { price: "Custom price", note: "Set up for you", saving: "" };
  }
  const price = planPeriod(plan, period);
  if (!price) return { price: "—", note: "", saving: "" };
  if (period === "monthly") {
    return {
      price: `${formatPaise(price.pricePaise)}/month`,
      note: `+ GST (${formatPaise(price.chargePaise)} a month in all)`,
      saving: ""
    };
  }
  return {
    price: `${formatPaise(price.perMonthPaise)}/month`,
    note: `${formatPaise(price.pricePaise)} billed ${PERIOD_WORD[period]} + GST`,
    saving:
      price.savingPaise > 0 ? `Save ${formatPaise(price.savingPaise)}` : ""
  };
};

/**
 * Razorpay Checkout showing cards only (yearly). Pieced together from
 * Razorpay's payment-method configuration docs, which don't say it works
 * with a subscription; the owner's test checkout confirms it. If it
 * doesn't, net banking shows too, which still works.
 */
export const CARD_ONLY_CHECKOUT: NonNullable<
  RazorpayCheckoutOptions["config"]
> = {
  display: {
    blocks: {
      card: { name: "Pay by card", instruments: [{ method: "card" }] }
    },
    sequence: ["block.card"],
    preferences: { show_default_blocks: false }
  }
};

/** Extra Checkout options for a plan's period: cards only when cardOnly. */
export const checkoutOptionsFor = (
  price: Pick<BillingPlanPeriod, "cardOnly"> | null | undefined
): Pick<RazorpayCheckoutOptions, "config"> =>
  price?.cardOnly ? { config: CARD_ONLY_CHECKOUT } : {};
