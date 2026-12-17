// What "Your plan" on Plan & billing says in each state: the plan's name, a
// small tag, one plain sentence and at most one button. The menu line and
// the trial banner come from here too, so every place reads the same.
// Amounts come from GET /billing/summary, not from here. Pure and tested.

import {
  formatDate,
  getComplimentaryNotice,
  getFreePlan,
  getPaymentState,
  getPendingReplacement,
  getPlanByTier,
  getPrepaidUpgrade,
  getScheduledPlanChange,
  humanizeBillingMessage,
  isFutureDate
} from "@/lib/billing";
import { PERIOD_WORD, waitingPeriodOf } from "@/lib/billingPeriods";
import {
  CHOOSE_IN_SHOPIFY,
  hasLiveShopifySubscription,
  isShopifyBilled,
  isShopifyLinked,
  MANAGE_IN_SHOPIFY,
  shopifyBilledSummary,
  shopifyManageUrl
} from "@/lib/shopifyBilling";
import type { Organization } from "@/stores/organizationStore";

export type PlanStatusKey =
  | "no_plan"
  | "free_ended"
  | "ended"
  | "trial"
  | "trial_subscribed"
  | "active"
  | "cancelled"
  | "grace"
  | "upgrade_waiting"
  | "upgrade_paid"
  | "change_scheduled"
  | "downgrade"
  /** A change of how often they pay, waiting for the renewal. */
  | "period_change"
  | "change_failed"
  | "free"
  | "free_shopify"
  | "shopify"
  | "shopify_unpaid"
  | "shopify_other"
  | "enterprise";

export type PlanStatusAction =
  /** A page in the app: Plans, Checkout, Help. */
  | { kind: "link"; label: string; href: string }
  /** Shopify admin or the payment approval page, in a new tab. */
  | { kind: "external"; label: string; href: string }
  /** Undo a cancellation (POST /billing/resume). */
  | { kind: "resume"; label: string }
  /** Keep the current plan: change-plan with it cancels a scheduled change. */
  | { kind: "keep_current"; label: string; tier: "basic" | "pro" }
  /**
   * A yearly plan still to approve: the payment window with cards only
   * (ApproveByCardButton), or Razorpay's own page (`href`) without the key.
   */
  | {
      kind: "approve_card";
      label: string;
      subscriptionId: string;
      /** "Basic plan, paid yearly" in the payment window. */
      description: string;
      href: string | null;
    };

export interface PlanStatus {
  key: PlanStatusKey;
  /** "Pro", "Basic", "No plan". */
  planName: string;
  /** "Free trial", "Free from Whatching", "Billed by Shopify". */
  tag: string | null;
  /** The one sentence under the name; null when there's nothing to say. */
  note: string | null;
  tone: "neutral" | "amber" | "red";
  action: PlanStatusAction | null;
  /** Show "Change plan" (to the compare page) as a quiet second link. */
  canChangePlan: boolean;
}

const ENDING_SOON_DAYS = 3;
const RECENT_FAILURE_MS = 14 * 24 * 60 * 60 * 1000;

// Whole days from `now` until the date, rounded up; null without a date.
const daysUntil = (value: string | null | undefined, now: number) => {
  if (!value) return null;
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return null;
  return Math.max(0, Math.ceil((time - now) / (24 * 60 * 60 * 1000)));
};

const tierName = (tier?: string | null) =>
  getPlanByTier(tier || undefined)?.name || "your plan";

const paidTier = (tier?: string | null): "basic" | "pro" | null =>
  tier === "basic" || tier === "pro" ? tier : null;

const daysText = (days: number) =>
  days === 0 ? "Ends today" : `${days} day${days === 1 ? "" : "s"} left`;

const CHOOSE: PlanStatusAction = {
  kind: "link",
  label: "Choose a plan",
  href: "/plans"
};
const CONTACT: PlanStatusAction = {
  kind: "link",
  label: "Contact us",
  href: "/settings/help?category=billing"
};

const status = (
  key: PlanStatusKey,
  planName: string,
  fields: Partial<Omit<PlanStatus, "key" | "planName">> = {}
): PlanStatus => ({
  key,
  planName,
  tag: null,
  note: null,
  tone: "neutral",
  action: null,
  canChangePlan: false,
  ...fields
});

/** The free trial still to run, with no subscription taken yet. */
const openTrial = (organization: Organization, now: number) =>
  organization.subscriptionStatus === "trialing" &&
  !organization.razorpaySubscriptionId &&
  isFutureDate(organization.trialEndsAt, now);

export const getPlanStatus = (
  organization: Organization | null | undefined,
  now = Date.now()
): PlanStatus => {
  if (!organization) return status("no_plan", "No plan");
  const tier = organization.planTier || "none";
  const name = tier === "none" ? "No plan" : tierName(tier);

  // ---- Linked to Shopify: purchases happen in Shopify admin ----------------
  if (isShopifyLinked(organization)) {
    const shopifyUrl = shopifyManageUrl(organization);
    const free = getFreePlan(organization, now);
    if (free) {
      const until = free.until;
      const days = daysUntil(until, now) ?? 999;
      const storeFree = organization.storeAccess?.reason === "grant";
      return status("free_shopify", name, {
        tag: "Free from Whatching",
        note: `Free until ${formatDate(until)}${storeFree ? ", with the Store add-on" : ""}. Nothing is billed; when it ends, you'll choose a plan in Shopify.`,
        tone: days <= ENDING_SOON_DAYS ? "amber" : "neutral",
        action:
          days <= ENDING_SOON_DAYS
            ? { kind: "external", label: CHOOSE_IN_SHOPIFY, href: shopifyUrl }
            : null
      });
    }
    if (isShopifyBilled(organization, now)) {
      const { line, frozen } = shopifyBilledSummary(organization);
      return status(frozen ? "shopify_unpaid" : "shopify", name, {
        tag: "Billed by Shopify",
        note: frozen
          ? line
          : `${line ? `${line}. ` : ""}Your invoices are in Shopify.`,
        tone: frozen ? "amber" : "neutral",
        action: { kind: "external", label: MANAGE_IN_SHOPIFY, href: shopifyUrl }
      });
    }
    return status("shopify_other", name, {
      note:
        tier === "none"
          ? "Choose a plan in the Whatching app inside Shopify."
          : "Your plan is managed in the Whatching app inside Shopify.",
      action: {
        kind: "external",
        label:
          tier === "none" || !hasLiveShopifySubscription(organization, now)
            ? CHOOSE_IN_SHOPIFY
            : MANAGE_IN_SHOPIFY,
        href: shopifyUrl
      }
    });
  }

  // ---- No plan ---------------------------------------------------------------
  const paymentState = getPaymentState(organization, now);
  if (paymentState === "ended") {
    return status("ended", "No plan", {
      note: "Your last payment didn't go through, so your plan ended.",
      tone: "red",
      action: CHOOSE
    });
  }
  if (tier === "none") {
    if (getComplimentaryNotice(organization, now)?.kind === "ended") {
      return status("free_ended", "No plan", {
        note: "Your free plan from Whatching has ended. Choose a plan to keep everything running.",
        tone: "amber",
        action: CHOOSE
      });
    }
    return status("no_plan", "No plan", {
      note: "Choose a plan to send broadcasts, run the bot and add your team.",
      action: CHOOSE
    });
  }

  if (tier === "enterprise") {
    return status("enterprise", name, {
      note: "Set up for you by the Whatching team.",
      action: CONTACT
    });
  }

  // ---- Payment failed, still working ------------------------------------------
  if (paymentState === "grace") {
    const until = organization.paymentGraceUntil;
    return status("grace", name, {
      note: `Your last payment didn't go through. We'll try again automatically; ${name} keeps working ${until ? `until ${formatDate(until)}` : "for now"}.`,
      tone: "amber",
      action: {
        kind: "link",
        label: "Pay now",
        href: `/checkout?tier=${tier}&intent=subscribe`
      }
    });
  }

  // ---- Free from Whatching -----------------------------------------------------
  const free = getFreePlan(organization, now);
  if (free) {
    const until = free.until;
    const days = daysUntil(until, now) ?? 999;
    return status("free", name, {
      tag: "Free from Whatching",
      note: `Free until ${formatDate(until)}. After that you'll need a plan; we'll help you switch.`,
      tone: days <= ENDING_SOON_DAYS ? "amber" : "neutral",
      action: days <= ENDING_SOON_DAYS ? CONTACT : null
    });
  }

  // ---- Free trial ----------------------------------------------------------------
  if (organization.subscriptionStatus === "trialing") {
    const ends = organization.trialEndsAt;
    if (organization.razorpaySubscriptionId) {
      return status("trial_subscribed", name, {
        tag: "Free trial",
        note: `Your trial ends on ${formatDate(ends)}, then ${name} carries on.`,
        canChangePlan: true
      });
    }
    const days = daysUntil(ends, now) ?? 0;
    return status("trial", name, {
      tag: "Free trial",
      note: `${daysText(days)}. Nothing is charged; it stops on ${formatDate(ends)} unless you subscribe.`,
      tone: days <= ENDING_SOON_DAYS ? "amber" : "neutral",
      action: {
        kind: "link",
        label: `Subscribe to ${name}`,
        href: `/checkout?tier=${tier}&intent=subscribe`
      },
      canChangePlan: true
    });
  }

  // ---- Cancelled, still in paid time -----------------------------------------
  const pending = getPendingReplacement(organization, now);
  const periodEnd = organization.subscriptionCurrentPeriodEnd;
  const cancelled =
    !pending?.approved &&
    (organization.subscriptionStatus === "canceled" ||
      organization.subscriptionCancelAtPeriodEnd === true) &&
    isFutureDate(periodEnd, now);
  if (cancelled) {
    return status("cancelled", name, {
      note: `Cancelled. ${name} works until ${formatDate(periodEnd)} and won't renew.`,
      tone: "amber",
      action: { kind: "resume", label: `Keep ${name}` }
    });
  }

  // ---- Plan changes ----------------------------------------------------------------
  const prepaid = getPrepaidUpgrade(organization);
  if (prepaid) {
    return status("upgrade_paid", name, {
      note: `You're on Pro, paid until ${formatDate(prepaid.until)}.`
    });
  }
  // Paying quarterly or yearly from the renewal (Phase 3).
  const nextPeriod = waitingPeriodOf(organization);
  const current = paidTier(tier);
  if (
    nextPeriod &&
    pending &&
    !pending.approved &&
    (nextPeriod === "yearly" || pending.checkoutUrl)
  ) {
    const yearly = nextPeriod === "yearly";
    return status("upgrade_waiting", name, {
      note: yearly
        ? `Your ${tierName(pending.tier)} plan, paid yearly, starts on ${formatDate(pending.startsAt)} once you approve it with your card. Until then nothing changes.`
        : `Your ${tierName(pending.tier)} plan, paid ${PERIOD_WORD[nextPeriod]}, starts on ${formatDate(pending.startsAt)} once you approve the new autopay. Until then nothing changes.`,
      tone: "amber",
      action: yearly
        ? {
            kind: "approve_card",
            label: "Finish approving your yearly plan",
            subscriptionId: pending.subscriptionId,
            description: `${tierName(pending.tier)} plan, paid yearly`,
            href: pending.checkoutUrl
          }
        : {
            kind: "external",
            label: "Approve payment",
            href: pending.checkoutUrl as string
          }
    });
  }
  const scheduledChange = getScheduledPlanChange(organization, now);
  // Approved: the old autopay is stopped, so it can't be undone here.
  if (nextPeriod && pending?.approved) {
    return status("change_scheduled", name, {
      note: `Changes to ${tierName(pending.tier)}, ${PERIOD_WORD[nextPeriod]}, on ${formatDate(pending.startsAt)}.`
    });
  }
  // Changed in place (a card Razorpay can update): still undoable.
  if (nextPeriod && current && scheduledChange) {
    return status("period_change", name, {
      note: `Changes to ${tierName(scheduledChange.tier)}, ${PERIOD_WORD[nextPeriod]}, on ${formatDate(scheduledChange.at)}.`,
      action: { kind: "keep_current", label: "Cancel change", tier: current }
    });
  }
  if (pending && !pending.approved && pending.checkoutUrl) {
    return status("upgrade_waiting", name, {
      note: `${tierName(pending.tier)} from ${formatDate(pending.startsAt)} once you approve the new autopay. Until then nothing changes.`,
      tone: "amber",
      action: {
        kind: "external",
        label: "Approve payment",
        href: pending.checkoutUrl
      }
    });
  }
  if (pending?.approved) {
    return status("change_scheduled", name, {
      note: `Moves to ${tierName(pending.tier)} on ${formatDate(pending.startsAt)}.`
    });
  }
  const scheduled = scheduledChange;
  if (scheduled && current) {
    return status("downgrade", name, {
      note: `Moves to ${tierName(scheduled.tier)} on ${formatDate(scheduled.at)}.`,
      action: { kind: "keep_current", label: `Keep ${name}`, tier: current }
    });
  }

  const failedAt = organization.lastPlanChangeFailureAt;
  if (
    organization.lastPlanChangeFailureReason &&
    failedAt &&
    now - new Date(failedAt).getTime() < RECENT_FAILURE_MS
  ) {
    return status("change_failed", name, {
      note: humanizeBillingMessage(organization.lastPlanChangeFailureReason),
      tone: "amber",
      action: { kind: "link", label: "Change plan", href: "/plans" }
    });
  }

  return status("active", name, {
    action: { kind: "link", label: "Change plan", href: "/plans" }
  });
};

/** "Basic (trial, 4 days left)" for the account menu's Plan & billing item. */
export const planMenuLabel = (
  organization: Organization | null | undefined,
  now = Date.now()
) => {
  const plan = getPlanStatus(organization, now);
  switch (plan.key) {
    case "trial": {
      const days = daysUntil(organization?.trialEndsAt, now) ?? 0;
      return `${plan.planName} (trial, ${days === 0 ? "ends today" : `${days} day${days === 1 ? "" : "s"} left`})`;
    }
    case "trial_subscribed":
      return `${plan.planName} (trial)`;
    case "grace":
      return `${plan.planName} (payment failed)`;
    case "cancelled":
      return `${plan.planName} (ends ${formatDate(organization?.subscriptionCurrentPeriodEnd)})`;
    case "free":
    case "free_shopify":
      return `${plan.planName} (free)`;
    default:
      return plan.planName;
  }
};

/**
 * The app-wide banner in the trial's last 3 days. Not for a trial with a
 * subscription already taken (that one will be charged) or one in Shopify.
 */
export const getTrialEndingNotice = (
  organization: Organization | null | undefined,
  now = Date.now()
) => {
  if (!organization || isShopifyLinked(organization)) return null;
  if (!openTrial(organization, now)) return null;
  const days = daysUntil(organization.trialEndsAt, now);
  if (days === null || days > ENDING_SOON_DAYS) return null;
  const tier = paidTier(organization.planTier);
  if (!tier) return null;
  return {
    tier,
    planName: tierName(tier),
    endsAt: organization.trialEndsAt as string
  };
};

type BillingStateName = NonNullable<Organization["billingState"]>["state"];

/** Plan states whose note says what the server headline already says. */
const SAID_BY_HEADLINE: Record<BillingStateName, PlanStatusKey[]> = {
  payment_problem: ["grace"],
  trial: ["trial", "trial_subscribed"],
  ending: ["cancelled", "free"],
  change_coming: ["downgrade", "change_scheduled", "period_change"],
  active: ["active"],
  none: []
};

export interface BillingHeadline {
  /** The one status line, e.g. "Pro, renews on 10 Jan 2027." */
  headline: string | null;
  headlineTone: PlanStatus["tone"];
  /** One short line on what to do next; null when the button says it. */
  nextStep: string | null;
  nextStepTone: PlanStatus["tone"];
  /** Replaces the plan's button where the headline needs another one. */
  action?: PlanStatusAction | null;
}

/**
 * Plan & billing's top line (L): the server's billingState headline, then
 * the next step only where it adds something. Without billingState (older
 * answers) the plan note stays as it was.
 */
export const getBillingHeadline = (
  organization: Organization | null | undefined,
  plan = getPlanStatus(organization),
  now = Date.now()
): BillingHeadline => {
  const state = organization?.billingState;
  if (!state?.headline) {
    return {
      headline: null,
      headlineTone: "neutral",
      nextStep: plan.note,
      nextStepTone: plan.tone
    };
  }
  const name = plan.planName;
  // The server's words as sent: it knows about an approved new autopay or
  // an older free grant, where the app's own reading can be wrong.
  const headline = state.headline;
  // The tone follows the server's state (a free plan's end date and a
  // trial with days to go aren't warnings).
  // A free plan's end is only a warning in its last 7 days; a paid plan
  // set to end stays amber.
  const isFree = plan.key === "free" || plan.key === "free_shopify";
  const daysToEnd = daysUntil(state.date, now);
  const headlineTone: PlanStatus["tone"] =
    state.state === "payment_problem"
      ? "red"
      : state.state === "ending" &&
          (!isFree || (daysToEnd !== null && daysToEnd <= 7))
        ? "amber"
        : state.state === "trial" && plan.tone === "amber"
          ? "amber"
          : "neutral";

  // The server counts a payment problem from the grace date alone; the
  // plan may still read as active here, so its button would be wrong.
  if (state.state === "payment_problem" && plan.key === "active") {
    const tier = paidTier(organization?.planTier);
    return {
      headline,
      headlineTone,
      nextStep: "We'll try again automatically, or you can pay now.",
      nextStepTone: "neutral",
      action: tier
        ? {
            kind: "link",
            label: "Pay now",
            href: `/checkout?tier=${tier}&intent=subscribe`
          }
        : plan.action
    };
  }
  // The app read the old autopay's end as a cancellation, but the server
  // says the plan carries on (e.g. a new autopay already approved): no
  // "Keep Pro" then.
  if (plan.key === "cancelled" && state.state !== "ending") {
    return {
      headline,
      headlineTone,
      nextStep: null,
      nextStepTone: "neutral",
      action: null
    };
  }
  // Billed by Shopify: the server's headline has the date, so only where
  // the invoices are.
  if (plan.key === "shopify") {
    return {
      headline,
      headlineTone,
      nextStep: "Your invoices are in Shopify.",
      nextStepTone: "neutral"
    };
  }
  if (!SAID_BY_HEADLINE[state.state].includes(plan.key)) {
    const saidAlready =
      plan.key === "cancelled" ||
      plan.key === "free" ||
      plan.key === "free_shopify";
    return {
      headline,
      headlineTone,
      nextStep: saidAlready && plan.key !== "free_shopify" ? null : plan.note,
      nextStepTone: saidAlready ? "neutral" : plan.tone
    };
  }
  const days = daysUntil(organization?.trialEndsAt, now) ?? 0;
  const nextStep = (() => {
    switch (plan.key) {
      case "grace":
        return "We'll try again automatically, or you can pay now.";
      case "trial":
        return `${daysText(days)}. Subscribe to keep ${name} after that.`;
      case "trial_subscribed":
        return `Then ${name} carries on.`;
      case "free":
        return "After that you'll need a plan. We'll help you switch.";
      default:
        return null;
    }
  })();
  return { headline, headlineTone, nextStep, nextStepTone: "neutral" };
};
