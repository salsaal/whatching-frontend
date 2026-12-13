import type {
  BillingProfile,
  ChangePlanOutcome
} from "@/client-api/types/organizations.type";
import type { Organization } from "@/stores/organizationStore";
import { formatDate as formatAppDate } from "@/lib/displayFormat";

export type PaidPlanTier = "basic" | "pro";
export type PlanTier = PaidPlanTier | "enterprise";
export type PlanActionKind = "trial" | "subscribe" | "change" | "enterprise";

// The plans' names and the longer "everything in both plans" copy. Prices
// and limits come from GET /billing/plans (useBillingPlans), never from here.
export type PlanDefinition = {
  id: PlanTier;
  name: string;
  description: string;
  highlighted?: boolean;
  features: string[];
  bonusFeatures?: { title: string; items: string[] };
  comingSoon?: string[];
};

export type PlanAction = {
  kind: PlanActionKind;
  tier: PlanTier;
  planName: string;
  label: string;
  description: string;
};

/**
 * How many team members must go before moving to a plan that allows
 * `allowed` (besides the owner), in the backend's change-plan 409 words.
 * `allowed` comes from GET /billing/plans; null means no limit.
 */
export const getDowngradeSeatCheck = (
  activeAgents: number,
  allowed: number | null | undefined,
  planName: string
) => {
  const excess =
    typeof allowed === "number" ? Math.max(0, activeAgents - allowed) : 0;
  return {
    excess,
    message: excess
      ? `${planName} includes ${allowed} team member${allowed === 1 ? "" : "s"} besides the owner, and you have ${activeAgents}. Remove ${excess} team member${excess === 1 ? "" : "s"} before switching plans.`
      : ""
  };
};

export const plans: PlanDefinition[] = [
  {
    id: "basic",
    name: "Basic",
    description: "Ideal for small businesses",
    features: [
      "Bulk WhatsApp Messaging",
      "Save unlimited contacts",
      "10,000 in your sending list",
      "Automatic Lead Qualification",
      "0% Markup Fees",
      "Drag & Drop Chatbot Builder",
      "Automated Follow Up Bot",
      "WhatsApp AI Agent",
      "1M AI Message Tokens",
      "Owner + 2 Team Members",
      "Role-Based Team Permissions",
      "Keep using the WhatsApp Business app on your phone",
      "Single Phone Number Integration",
      "Messaging Template Management",
      "Analytics Dashboard",
      "Unlimited Free Incoming Conversation",
      "Multi Agent Shared Inbox",
      "Track Meta Ad Campaigns"
    ]
  },
  {
    id: "pro",
    name: "Pro",
    description: "Advanced features for growing businesses",
    highlighted: true,
    features: [
      "Includes all Basic features",
      "25,000 in your sending list",
      "Up to 2 Phone Numbers per Workspace",
      "Owner + 5 Team Members",
      "3M AI Message Tokens",
      "WhatsApp Forms",
      "Bookings: customers pick a free time inside WhatsApp, get a reminder, and can cancel with one tap; no double-booking"
    ],
    bonusFeatures: {
      title: "Instagram",
      items: [
        "Instagram Automations",
        "Unlimited Instagram Conversations",
        "Drag & Drop Chatbot Builder for Instagram",
        "Instagram AI Agent",
        "Automated Instagram Comments Reply"
      ]
    }
  },
  {
    id: "enterprise",
    name: "Enterprise",
    description: "For high-scale businesses",
    features: [
      "Includes all Pro features",
      "Store included",
      "High Volume Contacts",
      "Any Custom Business Logic",
      "Unlimited Team Members",
      "More WhatsApp Numbers",
      "Dedicated Account Manager",
      "Priority Support"
    ]
  }
];

/**
 * "Everything in both plans" on the Plans page: what Basic and Pro share,
 * in plain words. The differences (prices and limits) come from the API.
 */
export const PLAN_SHARED_FEATURES = [
  "Shared inbox for your team, with roles and permissions",
  "Broadcasts and drip campaigns",
  "Chatbot builder and automatic follow-ups",
  "AI replies on WhatsApp",
  "Tags contacts automatically",
  "Message templates",
  "Analytics",
  "See which Meta ads bring chats",
  "Keep using the WhatsApp Business app on your phone",
  "Unlimited contacts and incoming chats",
  "No markup on WhatsApp's message charges"
];

export const indiaStates = [
  "Andaman and Nicobar Islands",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Lakshadweep",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal"
] as const;

export const emptyBillingProfile: BillingProfile = {
  legalName: "",
  billingEmail: "",
  address: "",
  state: "",
  pinCode: "",
  gstin: ""
};

export const validateBillingProfile = (profile: BillingProfile) => ({
  legalName:
    profile.legalName.trim().length >= 2
      ? ""
      : "Enter the legal name (at least 2 characters).",
  billingEmail: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.billingEmail.trim())
    ? ""
    : "Enter a valid billing email.",
  address:
    profile.address.trim().length >= 5
      ? ""
      : "Enter the complete billing address.",
  state: profile.state.trim() ? "" : "Select a state or union territory.",
  pinCode: /^\d{6}$/.test(profile.pinCode.trim())
    ? ""
    : "Enter a valid 6-digit Indian PIN code.",
  gstin:
    !profile.gstin?.trim() ||
    /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/i.test(
      profile.gstin.trim()
    )
      ? ""
      : "Enter a valid 15-character GSTIN."
});

export const getPlanByTier = (tier?: string | string[]) => {
  const normalized = Array.isArray(tier) ? tier[0] : tier;
  return plans.find((plan) => plan.id === normalized) || null;
};

export const formatCurrency = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2
  }).format(amount);

/** Paise from the API as rupees: 294882 -> "₹2,948.82". */
export const formatPaise = (paise?: number | null) =>
  typeof paise === "number" ? formatCurrency(paise / 100) : "";

// Billing dates use the app's one date style ("9 Nov 2026").
export const formatDate = (date?: string | null) => formatAppDate(date);

export const getDaysUntil = (date?: string | null) => {
  if (!date) return null;
  const parsed = new Date(date);
  if (!Number.isFinite(parsed.getTime())) return null;
  return Math.max(
    0,
    Math.ceil((parsed.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
  );
};

// trialConsumedAt lives on the organisation document, so a brand-new org
// always starts with it unset -- it does NOT mean the trial is actually
// available. The backend also dedupes a trial by owner phone number and
// email across every organisation that owner has ever created (see
// findPriorOwnerTrial), so a second org can still be rejected with a 409
// even though this local check passes. Callers that offer a trial action
// should always pair it with a direct-subscribe fallback (see
// buildPlanAction's { kind: "trial" } case) rather than assuming success.
export const canStartFreeTrial = (
  organization: Organization | null | undefined
) => {
  const currentPlan = organization?.planTier || "none";
  // A past_due org whose grace ran out drops to "none" but has paid before,
  // so it never gets a trial offer (the backend would 409 it anyway).
  return (
    currentPlan === "none" &&
    !organization?.trialConsumedAt &&
    organization?.subscriptionStatus !== "past_due"
  );
};

export const buildPlanAction = (
  plan: PlanDefinition,
  organization: Organization | null | undefined,
  options?: { preferDirectSubscribe?: boolean }
): PlanAction => {
  const currentPlan = organization?.planTier || "none";
  const isNoPlan = currentPlan === "none";
  const isTrialing = organization?.subscriptionStatus === "trialing";
  const isPastDue = organization?.subscriptionStatus === "past_due";
  const canStartTrial = canStartFreeTrial(organization);

  if (plan.id === "enterprise") {
    return {
      kind: "enterprise",
      tier: "enterprise",
      planName: plan.name,
      label: "Contact us",
      description:
        "The Whatching team sets up Enterprise for you: more numbers, any volume and a dedicated account manager."
    };
  }

  // change-plan returns 409 for a failing subscription; subscribing again
  // stops it and starts a fresh checkout with a new payment method.
  if (isPastDue) {
    return {
      kind: "subscribe",
      tier: plan.id,
      planName: plan.name,
      label:
        plan.id === currentPlan
          ? "Pay now with another method"
          : `Subscribe to ${plan.name}`,
      description:
        "Your last payment didn't go through. Pay with another method; it replaces the one that failed."
    };
  }

  if (canStartTrial && !options?.preferDirectSubscribe) {
    return {
      kind: "trial",
      tier: plan.id,
      planName: plan.name,
      label: "Start free trial",
      description: `Try ${plan.name} free for 7 days. No card needed, and nothing is charged unless you subscribe. Your first trial is free; after that, subscribe directly.`
    };
  }

  if (isNoPlan || isTrialing) {
    return {
      kind: "subscribe",
      tier: plan.id,
      planName: plan.name,
      label: `Subscribe to ${plan.name}`,
      description: `${plan.name}, paid monthly. Cancel any time.`
    };
  }

  return {
    kind: "change",
    tier: plan.id,
    planName: plan.name,
    label:
      currentPlan === "basic" && plan.id === "pro"
        ? `Upgrade to ${plan.name}`
        : `Move to ${plan.name}`,
    description:
      currentPlan === "basic" && plan.id === "pro"
        ? `${plan.name} starts now. The difference for the rest of this billing month is charged with it.`
        : `${plan.name} starts when this billing month ends. Nothing to pay today.`
  };
};

// A date still ahead of us. Plan-change fields whose date has passed are a
// stale record (the backend keeps the waiting-upgrade pointer on purpose),
// so every rule below ignores them.
export const isFutureDate = (value?: string | null, now = Date.now()) => {
  if (!value) return false;
  const time = new Date(value).getTime();
  return Number.isFinite(time) && time > now;
};

/** A replacement subscription still to come; null when none or stale. */
export const getPendingReplacement = (
  organization: Organization | null | undefined,
  now = Date.now()
) => {
  if (!organization?.pendingRazorpaySubscriptionId) return null;
  if ((organization.planTier || "none") === "none") return null;
  const startsAt =
    organization.pendingRazorpaySubscriptionStartsAt ||
    organization.scheduledPlanChangeAt ||
    null;
  if (startsAt && !isFutureDate(startsAt, now)) return null;
  return {
    subscriptionId: organization.pendingRazorpaySubscriptionId,
    tier: organization.pendingRazorpaySubscriptionTier || null,
    status: organization.pendingRazorpaySubscriptionStatus || null,
    startsAt,
    checkoutUrl: organization.pendingRazorpaySubscriptionCheckoutUrl || null,
    /** Approved: it takes over on its own at startsAt. */
    approved: organization.pendingRazorpaySubscriptionStatus === "authenticated"
  };
};

/** A plan change set for a future date; null when none or stale. */
export const getScheduledPlanChange = (
  organization: Organization | null | undefined,
  now = Date.now()
) =>
  organization?.scheduledPlanTier &&
  isFutureDate(organization.scheduledPlanChangeAt, now)
    ? {
        tier: organization.scheduledPlanTier,
        at: organization.scheduledPlanChangeAt as string
      }
    : null;

// An authorised replacement subscription is waiting to take over (a plan
// change paid by autopay). The old subscription is set to end as part of
// that change, so its "canceled" status doesn't mean the customer is leaving.
export const hasAuthorizedReplacement = (
  organization: Organization | null | undefined,
  now = Date.now()
) => Boolean(getPendingReplacement(organization, now)?.approved);

export const isSubscriptionCanceledWithAccess = (
  organization: Organization | null | undefined
) => {
  const periodEnd = organization?.subscriptionCurrentPeriodEnd;
  return (
    !hasAuthorizedReplacement(organization) &&
    organization?.subscriptionStatus === "canceled" &&
    Boolean(periodEnd) &&
    new Date(periodEnd as string).getTime() > Date.now()
  );
};

export type PaymentState = "ok" | "grace" | "ended";

// past_due with a tier and grace still open -> "grace" (the plan keeps
// working while the payment is retried); past_due with no tier or a lapsed grace
// date -> "ended" (the backend job drops the tier shortly after the date).
export const getPaymentState = (
  organization: Organization | null | undefined,
  now = Date.now()
): PaymentState => {
  if (organization?.subscriptionStatus !== "past_due") return "ok";
  if ((organization.planTier || "none") === "none") return "ended";
  const graceUntil = organization.paymentGraceUntil;
  if (graceUntil && new Date(graceUntil).getTime() <= now) {
    return "ended";
  }
  return "grace";
};

// Shopify pays for the plan itself (not just the Store add-on): a plan
// subscription that's on, paused for payment, or cancelled but still paid.
// Shopify billing also leaves an active plan with no Razorpay subscription,
// which the backend's free-plan rule can read as free.
const shopifyPaysForPlan = (organization: Organization, now: number) => {
  const billing = organization.shopifyBilling;
  if (organization.billingProvider !== "shopify" || !billing) return false;
  if (billing.product === "store_addon") return false;
  const status = String(billing.status || "").toUpperCase();
  if (status === "ACTIVE" || status === "FROZEN") return true;
  return status === "CANCELLED" && isFutureDate(billing.currentPeriodEnd, now);
};

export type FreePlan = { tier: string; until: string | null };

/**
 * A plan the Whatching team gave for free, or null. The backend's freePlan
 * decides (the billing emails' rule, so older grants with no
 * complimentaryPlan record count too); older API answers without it fall
 * back to complimentaryPlan. Never while Razorpay or Shopify bills the plan,
 * or while a plan the owner chose is waiting to take over.
 */
export const getFreePlan = (
  organization: Organization | null | undefined,
  now = Date.now()
): FreePlan | null => {
  if (
    !organization ||
    organization.subscriptionStatus !== "active" ||
    (organization.planTier || "none") === "none" ||
    organization.razorpaySubscriptionId ||
    getPendingReplacement(organization, now)
  ) {
    return null;
  }
  const grant = organization.complimentaryPlan;
  const grantRunning = isFutureDate(grant?.until, now);
  if (shopifyPaysForPlan(organization, now) && !grantRunning) return null;

  if (organization.freePlan !== undefined) {
    const free = organization.freePlan;
    if (!free || (free.until && !isFutureDate(free.until, now))) return null;
    return {
      tier: free.tier || organization.planTier,
      until:
        free.until ||
        (grantRunning ? grant?.until : null) ||
        organization.subscriptionCurrentPeriodEnd ||
        null
    };
  }

  // Older API answers: a linked workspace needs the grant record itself.
  if (organization.billingProvider === "shopify" && !grantRunning) return null;
  return {
    tier: (grantRunning && grant?.tier) || organization.planTier,
    until:
      (grantRunning ? grant?.until : null) ||
      organization.subscriptionCurrentPeriodEnd ||
      null
  };
};

export const isAdminGrantedPlan = (
  organization: Organization | null | undefined,
  now = Date.now()
) => Boolean(getFreePlan(organization, now));

const subscriptionStatusLabels: Record<string, string> = {
  active: "Active",
  trialing: "Free trial",
  pending_payment: "Waiting for payment",
  past_due: "Payment failed",
  paused: "Paused",
  canceled: "Cancelled"
};

// Empty for a missing or unknown status, so each page picks its own fallback.
export const getSubscriptionStatusLabel = (status?: string | null) =>
  (status && subscriptionStatusLabels[status]) || "";

// The status as the customer should read it: a plan whose old subscription
// ends because an authorised replacement takes over is still active.
export const getOrganizationStatusLabel = (
  organization: Organization | null | undefined
) =>
  organization?.subscriptionStatus === "canceled" &&
  hasAuthorizedReplacement(organization)
    ? "Active"
    : getSubscriptionStatusLabel(organization?.subscriptionStatus);

// Backend billing messages can carry raw ISO timestamps; show them as dates.
export const humanizeBillingMessage = (message: string) =>
  message.replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/g, (iso) => formatDate(iso));

// Pro paid up front for the rest of the cycle after an autopay upgrade; the
// new autopay takes over at `until`. Null once that date has passed.
export const getPrepaidUpgrade = (
  organization: Organization | null | undefined
) => {
  const until = organization?.prepaidUpgradeUntil;
  if (organization?.prepaidUpgradeTier !== "pro" || !until) return null;
  const untilTime = new Date(until).getTime();
  if (!Number.isFinite(untilTime) || untilTime <= Date.now()) return null;
  return { tier: "pro" as const, until };
};

export type ChangeKind = "upgrade" | "downgrade" | "replacement";

type ChangePlanResult = {
  outcome?: ChangePlanOutcome;
  changed?: boolean;
  scheduled?: boolean;
  requiresAuthorization?: boolean;
  paymentMethodReplacement?: boolean;
  replacementSubscriptionId?: string;
  requestedPlanTier?: string;
};

// The backend names the change-plan outcome; responses without one (older
// deploys) are read from the flags they carry instead.
export const resolveChangePlanOutcome = (
  data?: ChangePlanResult | null
): ChangePlanOutcome | undefined => {
  if (!data) return undefined;
  if (data.outcome) return data.outcome;
  if (data.requiresAuthorization && data.paymentMethodReplacement) {
    return "replacement_requires_authorization";
  }
  if (data.scheduled) {
    if (data.replacementSubscriptionId) return "replacement_pending";
    return data.requestedPlanTier === "basic"
      ? "downgrade_scheduled"
      : "already_scheduled";
  }
  if (data.changed) return "upgraded";
  // Of the unscheduled responses, only the upgrade carries requestedPlanTier.
  if (data.requestedPlanTier === "pro") return "upgrade_pending";
  return undefined;
};

// What the congratulations page shows; undefined means nothing changed.
export const getChangeKind = (
  outcome: ChangePlanOutcome | undefined,
  requestedPlanTier?: string
): ChangeKind | undefined => {
  switch (outcome) {
    case "upgraded":
    case "upgrade_pending":
      return "upgrade";
    case "downgrade_scheduled":
    // A new period from the renewal: scheduled the same way.
    case "period_change_scheduled":
      return "downgrade";
    case "replacement_pending":
    case "replacement_requires_authorization":
      return "replacement";
    case "already_scheduled":
      return requestedPlanTier === "basic" ? "downgrade" : "replacement";
    default:
      return undefined;
  }
};

const COMPLIMENTARY_ENDING_SOON_MS = 3 * 24 * 60 * 60 * 1000;

export type ComplimentaryNotice =
  | { kind: "ending"; planName: string; until: string }
  | { kind: "ended" }
  | null;

// Free access from the Whatching team: a reminder in its last 3 days, and a
// note once it has ended and nothing replaced it.
export const getComplimentaryNotice = (
  organization: Organization | null | undefined,
  now = Date.now()
): ComplimentaryNotice => {
  const free = getFreePlan(organization, now);
  if (free?.until) {
    const untilTime = new Date(free.until).getTime();
    if (
      Number.isFinite(untilTime) &&
      untilTime > now &&
      untilTime - now <= COMPLIMENTARY_ENDING_SOON_MS
    ) {
      return {
        kind: "ending",
        planName: getPlanByTier(free.tier)?.name || "paid",
        until: free.until
      };
    }
    return null;
  }

  // Ended: only a grant with a record says so once the plan is gone.
  const grantUntil = organization?.complimentaryPlan?.until;
  const grantTime = grantUntil ? new Date(grantUntil).getTime() : NaN;
  if (
    (organization?.planTier || "none") === "none" &&
    Number.isFinite(grantTime) &&
    grantTime <= now
  ) {
    return { kind: "ended" };
  }
  return null;
};
