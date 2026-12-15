"use client";

import { Check, ExternalLink, Minus, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import type {
  BillingPeriod,
  BillingPlan
} from "@/client-api/types/organizations.type";
import { ApproveByCardButton } from "@/components/billing/ApproveByCardButton";
import { OwnerOnlyNotice } from "@/components/billing/OwnerOnlyNotice";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useBillingPlans } from "@/hooks/useBillingPlans";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { useHasUsedFreeTrial } from "@/hooks/useHasUsedFreeTrial";
import { useTrialAvailability } from "@/hooks/useTrialAvailability";
import { usePlanActions } from "@/hooks/usePlanActions";
import AppLayout from "@/layouts/AppLayout";
import {
  buildPlanAction,
  formatDate,
  getFreePlan,
  getPendingReplacement,
  getPlanByTier,
  getScheduledPlanChange,
  PLAN_SHARED_FEATURES
} from "@/lib/billing";
import {
  offeredPeriods,
  paidPeriodText,
  PERIOD_OPTION,
  PERIOD_WORD,
  periodOf,
  periodPriceText,
  periodSavingPercent,
  showsPeriodSwitch,
  waitingPeriodOf,
  YEARLY_BY_CARD
} from "@/lib/billingPeriods";
import { formatCount } from "@/lib/displayFormat";
import {
  getPlanStatus,
  type PlanStatus,
  type PlanStatusAction
} from "@/lib/planStatus";
import { isShopifyLinked } from "@/lib/shopifyBilling";
import { storeAddonPriceLabel } from "@/lib/storeAddon";
import { cn, formatTokenCount } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";
import { SENDING_LIST_HINT } from "@/lib/contactLimit";
import { PLANS_CONTACT_PACKS_LINE } from "@/lib/contactPacks";
import { useOrganizationStore } from "@/stores/organizationStore";

type PlanButton =
  | { kind: "link"; label: string; href: string; primary?: boolean }
  | { kind: "external"; label: string; href: string }
  | { kind: "action"; label: string; run: () => void }
  /** A yearly plan still to approve, with cards only. */
  | {
      kind: "approve_card";
      action: Extract<PlanStatusAction, { kind: "approve_card" }>;
    }
  | { kind: "disabled"; label: string };

/** The differences, as rows of the compare view. */
const ROWS: Array<{
  label: string;
  value: (plan: BillingPlan) => React.ReactNode;
}> = [
  // Owner, 9 Dec: two lines; active = not set aside.
  {
    label: "Contacts",
    value: (plan) => (
      <span className="inline-flex flex-col items-end md:items-start">
        <span>Save unlimited contacts</span>
        <span className="text-xs text-muted-foreground">
          {plan.byRequest || plan.limits.broadcastContacts === null
            ? "A bigger sending list"
            : `${formatCount(plan.limits.broadcastContacts)} in your sending list`}
        </span>
      </span>
    )
  },
  {
    label: "WhatsApp numbers",
    value: (plan) =>
      plan.byRequest || plan.limits.whatsappNumbers === null
        ? "As many as you need"
        : formatCount(plan.limits.whatsappNumbers)
  },
  {
    label: "Team members",
    value: (plan) =>
      plan.byRequest || plan.limits.teamMembers === null
        ? "No limit"
        : `${formatCount(plan.limits.teamMembers)}, plus you`
  },
  {
    label: "AI tokens a month",
    value: (plan) =>
      plan.byRequest || plan.limits.aiTokensPerMonth === null
        ? "No limit"
        : formatTokenCount(plan.limits.aiTokensPerMonth)
  },
  {
    label: "Instagram",
    value: (plan) =>
      plan.features.instagram ? (
        <Check className="size-4 text-primary" aria-label="Included" />
      ) : (
        <Minus
          className="size-4 text-muted-foreground"
          aria-label="Not included"
        />
      )
  },
  {
    // Bookings come with Forms (Pro and up): customers pick a free time.
    label: "Forms and bookings in WhatsApp",
    value: (plan) =>
      plan.features.forms ? (
        <Check className="size-4 text-primary" aria-label="Included" />
      ) : (
        <Minus
          className="size-4 text-muted-foreground"
          aria-label="Not included"
        />
      )
  },
  {
    // Owner rule: plan pages follow features (Pro and Enterprise).
    label: "API and WhatsApp login codes",
    value: (plan) =>
      plan.features.api ? (
        <Check className="size-4 text-primary" aria-label="Included" />
      ) : (
        <Minus
          className="size-4 text-muted-foreground"
          aria-label="Not included"
        />
      )
  },
  {
    label: "Store",
    value: (plan) => (plan.features.storeIncluded ? "Included" : "Store add-on")
  }
];

/**
 * Monthly · Quarterly · Yearly, above the plans. Only when the backend
 * offers more than monthly (see showsPeriodSwitch).
 */
function PeriodSwitch({
  periods,
  value,
  savings,
  onChange
}: {
  periods: BillingPeriod[];
  value: BillingPeriod;
  /** "Save 7%" per period; none when 0. */
  savings: Partial<Record<BillingPeriod, number>>;
  onChange: (period: BillingPeriod) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="How often to pay"
      className="grid auto-cols-fr grid-flow-col gap-1 rounded-lg border bg-white p-1 sm:inline-grid"
    >
      {periods.map((period) => {
        const isOn = value === period;
        const saving = savings[period] || 0;
        return (
          <button
            key={period}
            type="button"
            role="radio"
            aria-checked={isOn}
            aria-label={
              saving
                ? `${PERIOD_OPTION[period]}, save ${saving}%`
                : PERIOD_OPTION[period]
            }
            onClick={() => onChange(period)}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md px-2 py-1.5 text-sm font-medium whitespace-nowrap sm:flex-row sm:gap-1.5 sm:px-4 sm:py-2",
              isOn
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {PERIOD_OPTION[period]}
            {saving > 0 && (
              <span
                aria-hidden
                className={cn(
                  "rounded-full px-1.5 py-px text-[10px] leading-4 font-semibold",
                  isOn
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-primary/10 text-primary"
                )}
              >
                Save {saving}%
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function PlanButtonView({
  button,
  isBusy,
  className
}: {
  button: PlanButton;
  isBusy?: boolean;
  className?: string;
}) {
  if (button.kind === "approve_card") {
    return (
      <ApproveByCardButton
        action={button.action}
        size="default"
        className={className}
      />
    );
  }
  if (button.kind === "link") {
    return (
      <Button
        asChild
        variant={button.primary ? "default" : "outline"}
        className={className}
      >
        <Link href={button.href}>{button.label}</Link>
      </Button>
    );
  }
  if (button.kind === "external") {
    return (
      <Button asChild className={className}>
        <a href={button.href} target="_blank" rel="noreferrer">
          {button.label}
          <ExternalLink className="size-4" />
        </a>
      </Button>
    );
  }
  if (button.kind === "action") {
    return (
      <Button
        className={className}
        isLoading={isBusy}
        disabled={isBusy}
        onClick={button.run}
      >
        {button.label}
      </Button>
    );
  }
  return (
    <Button variant="outline" disabled className={className}>
      {button.label}
    </Button>
  );
}

function StatusLine({
  plan,
  paidPeriod
}: {
  plan: PlanStatus;
  /** "paid yearly"; null for monthly. */
  paidPeriod: string | null;
}) {
  return (
    <p className="text-sm text-muted-foreground">
      {plan.key === "ended" || plan.key === "free_ended" ? null : plan.key ===
        "no_plan" ? (
        "You don't have a plan yet."
      ) : (
        <>
          You&apos;re on{" "}
          <span className="font-medium text-foreground">{plan.planName}</span>
          {plan.tag ? ` (${plan.tag.toLowerCase()})` : ""}
          {paidPeriod ? `, ${paidPeriod}` : ""}.
        </>
      )}{" "}
      {plan.note && plan.key !== "no_plan" ? `${plan.note} ` : ""}
      <Link
        href="/settings/billing"
        className="font-medium text-primary hover:underline"
      >
        Plan &amp; billing
      </Link>
    </p>
  );
}

export default function PlansPage() {
  const organization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const { isOwner, isLoading: isMembershipLoading } = useCurrentMembership();
  const trialUnavailable = useAuthStore((state) => state.trialUnavailable);
  const { hasUsedTrial } = useHasUsedFreeTrial();
  const trialAvailability = useTrialAvailability();
  const { plans, isLoading, isError, refetch } = useBillingPlans();
  const planActions = usePlanActions();
  // Null until picked: the phone tabs open on the workspace's own plan.
  const [chosenPhoneTier, setPhoneTier] = useState<"basic" | "pro" | null>(
    null
  );
  const [chosenPeriod, setChosenPeriod] = useState<BillingPeriod | null>(null);

  if (!isMembershipLoading && !isOwner) {
    return (
      <AppLayout>
        <OwnerOnlyNotice />
      </AppLayout>
    );
  }

  const status = getPlanStatus(organization);

  // Linked to Shopify: plans are chosen and paid in Shopify (its own
  // prices), so no compare view or checkout here.
  if (isShopifyLinked(organization)) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-3xl space-y-4">
          <h1 className="font-heading text-2xl font-semibold sm:text-3xl">
            Plans
          </h1>
          <section className="rounded-lg border bg-white p-5 shadow-xs">
            <p className="font-heading text-xl font-semibold">
              {status.planName}
              {status.tag && (
                <span className="ml-2 text-sm font-medium text-muted-foreground">
                  {status.tag}
                </span>
              )}
            </p>
            {status.note && (
              <p className="mt-1 text-sm text-muted-foreground">
                {status.note}
              </p>
            )}
            {status.action?.kind === "external" && (
              <PlanButtonView
                className="mt-4"
                button={{
                  kind: "external",
                  label: status.action.label,
                  href: status.action.href
                }}
              />
            )}
          </section>
        </div>
      </AppLayout>
    );
  }

  const currentTier = organization?.planTier || "none";
  // The server says when the trial isn't on offer (and why).
  const preferDirectSubscribe =
    trialUnavailable || hasUsedTrial || trialAvailability.unavailable;
  // The server's reason, shown only where "Start free trial" would have been.
  const trialUnavailableNote =
    trialAvailability.message &&
    plans.some((plan) => {
      const definition = getPlanByTier(plan.tier);
      return (
        definition &&
        !plan.byRequest &&
        buildPlanAction(definition, organization, {
          preferDirectSubscribe: trialUnavailable || hasUsedTrial
        }).kind === "trial"
      );
    })
      ? trialAvailability.message
      : "";
  const periodEnd = formatDate(organization?.subscriptionCurrentPeriodEnd);

  // How often to pay: a plan paid now opens on its own period; a new buyer
  // (no plan or a trial) opens on Yearly (owner, 11 Dec). With monthly only,
  // period stays "monthly" and nothing below changes.
  const periods = offeredPeriods(plans);
  const hasSwitch = showsPeriodSwitch(plans, organization);
  const currentPeriod = periodOf(organization);
  // A plan paid now has a period; a trial or no plan has none yet.
  const paysNow = Boolean(organization?.razorpaySubscriptionId);
  const period: BillingPeriod = !hasSwitch
    ? "monthly"
    : chosenPeriod && periods.includes(chosenPeriod)
      ? chosenPeriod
      : paysNow && periods.includes(currentPeriod)
        ? currentPeriod
        : periods.includes("yearly")
          ? "yearly"
          : periods.includes(currentPeriod)
            ? currentPeriod
            : "monthly";
  const isSamePeriod = !hasSwitch || !paysNow || period === currentPeriod;
  const periodQuery = hasSwitch ? `&period=${period}` : "";
  const nextPeriod = waitingPeriodOf(organization);
  const pendingChange = getPendingReplacement(organization);
  const scheduledChange = getScheduledPlanChange(organization);
  const waitingTier =
    status.key === "downgrade"
      ? scheduledChange?.tier
      : pendingChange?.tier || scheduledChange?.tier;
  const waitingSince = pendingChange?.startsAt || scheduledChange?.at;
  // The plan and period a waiting change moves to.
  const isWaitingTarget = (tier: string) =>
    tier === waitingTier && period === (nextPeriod || currentPeriod);

  const buttonFor = (plan: BillingPlan): PlanButton => {
    if (plan.byRequest) {
      return {
        kind: "link",
        label: "Contact us",
        href: "/settings/help?category=billing&subject=Enterprise%20plan"
      };
    }
    const tier = plan.tier as "basic" | "pro";
    const isCurrent = tier === currentTier && isSamePeriod;
    switch (status.key) {
      case "free":
        return tier === currentTier
          ? {
              kind: "disabled",
              label:
                "Free until " +
                formatDate(
                  getFreePlan(organization)?.until ||
                    organization?.subscriptionCurrentPeriodEnd
                )
            }
          : {
              kind: "link",
              label: "Contact us",
              href: "/settings/help?category=billing"
            };
      case "cancelled":
        return isCurrent
          ? {
              kind: "action",
              label: `Keep ${plan.name}`,
              run: planActions.resume
            }
          : { kind: "disabled", label: `After ${periodEnd}` };
      case "downgrade":
        return isCurrent
          ? {
              kind: "action",
              label: `Keep ${plan.name}`,
              run: () => planActions.keepCurrent(tier)
            }
          : hasSwitch && !isWaitingTarget(tier)
            ? { kind: "disabled", label: "Change on its way" }
            : {
                kind: "disabled",
                label: `From ${formatDate(organization?.scheduledPlanChangeAt)}`
              };
      // A new period from the renewal: keeping the current plan cancels it.
      case "period_change":
        return isCurrent
          ? {
              kind: "action",
              label: "Keep my current plan",
              run: () => planActions.keepCurrent(tier)
            }
          : isWaitingTarget(tier)
            ? { kind: "disabled", label: `From ${formatDate(waitingSince)}` }
            : { kind: "disabled", label: "Change on its way" };
      case "upgrade_waiting":
        if (nextPeriod) {
          return isCurrent
            ? {
                kind: "action",
                label: "Keep my current plan",
                run: () => planActions.keepCurrent(tier)
              }
            : isWaitingTarget(tier) && status.action?.kind === "approve_card"
              ? {
                  // The Yearly column says the rest.
                  kind: "approve_card",
                  action: { ...status.action, label: "Finish approving" }
                }
              : isWaitingTarget(tier) && status.action?.kind === "external"
                ? {
                    kind: "external",
                    label: status.action.label,
                    href: status.action.href
                  }
                : { kind: "disabled", label: "Waiting for approval" };
        }
        return isCurrent
          ? { kind: "disabled", label: "Current plan" }
          : status.action?.kind === "external"
            ? {
                kind: "external",
                label: status.action.label,
                href: status.action.href
              }
            : { kind: "disabled", label: "Waiting for approval" };
      case "upgrade_paid":
      case "change_scheduled":
        // Approved changes can't be undone here (the old autopay is
        // stopped), so no "Keep my current plan".
        return {
          kind: "disabled",
          label: isCurrent
            ? "Current plan"
            : hasSwitch && nextPeriod && isWaitingTarget(tier)
              ? `From ${formatDate(waitingSince)}`
              : "Change on its way"
        };
      case "active":
      case "change_failed":
      case "enterprise":
        if (isCurrent) return { kind: "disabled", label: "Current plan" };
        break;
      default:
        break;
    }
    const definition = getPlanByTier(tier);
    if (!definition) return { kind: "disabled", label: plan.name };
    const action = buildPlanAction(definition, organization, {
      preferDirectSubscribe
    });
    // Another period from the renewal: the same plan paid differently, or
    // a move that waits for the renewal too (no "Upgrade" now).
    const label =
      action.kind !== "change" || isSamePeriod
        ? action.label
        : tier === currentTier
          ? `Pay ${PERIOD_WORD[period]}`
          : `Move to ${plan.name}`;
    return {
      kind: "link",
      label,
      href:
        action.kind === "change"
          ? `/checkout?tier=${tier}${periodQuery}`
          : `/checkout?tier=${tier}${action.kind === "subscribe" ? "&intent=subscribe" : ""}${action.kind === "trial" ? "" : periodQuery}`,
      primary: tier === "pro" || isCurrent
    };
  };

  // Under the button when paying differently starts at the renewal.
  const periodChangeHint = (plan: BillingPlan) =>
    !plan.byRequest &&
    hasSwitch &&
    paysNow &&
    !isSamePeriod &&
    (status.key === "active" || status.key === "change_failed") &&
    buttonFor(plan).kind === "link"
      ? `Starts on ${periodEnd}, when this period ends.`
      : "";

  const trialOffered = (plan: BillingPlan) => {
    const definition = getPlanByTier(plan.tier);
    return (
      definition &&
      !plan.byRequest &&
      buildPlanAction(definition, organization, { preferDirectSubscribe })
        .kind === "trial" &&
      buttonFor(plan).kind === "link"
    );
  };

  const paid = plans.filter((plan) => !plan.byRequest);
  const enterprise = plans.find((plan) => plan.byRequest);
  const phoneTier =
    chosenPhoneTier ||
    (currentTier === "basic" || currentTier === "pro" ? currentTier : "pro");
  const phonePlan = paid.find((plan) => plan.tier === phoneTier);

  return (
    <AppLayout>
      <div className="mx-auto max-w-5xl space-y-5">
        <div>
          <h1 className="font-heading text-2xl font-semibold sm:text-3xl">
            {currentTier === "none" ? "Choose a plan" : "Change plan"}
          </h1>
          <div className="mt-1">
            <StatusLine
              plan={status}
              paidPeriod={paidPeriodText(organization)}
            />
          </div>
          {trialUnavailableNote && (
            <p className="mt-2 text-sm text-muted-foreground">
              {trialUnavailableNote}
            </p>
          )}
        </div>

        {hasSwitch && !isLoading && !isError && (
          // The yearly line sits beside the switch on wider screens, so
          // picking Yearly doesn't push the plans down.
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <PeriodSwitch
              periods={periods}
              value={period}
              savings={Object.fromEntries(
                periods.map((option) => [
                  option,
                  periodSavingPercent(plans, option)
                ])
              )}
              onChange={setChosenPeriod}
            />
            {period === "yearly" && (
              <p className="text-xs text-muted-foreground sm:max-w-xs">
                {YEARLY_BY_CARD}
              </p>
            )}
          </div>
        )}

        {isLoading ? (
          // The cards' outline while prices load (they come from Razorpay,
          // which can take a few seconds when the server hasn't asked lately).
          <div
            aria-busy="true"
            aria-label="Loading plans"
            className="grid gap-3 md:grid-cols-3"
          >
            {["Basic", "Pro", "Enterprise"].map((name) => (
              <div
                key={name}
                className="space-y-3 rounded-lg border bg-white p-5 shadow-xs"
              >
                <p className="font-heading font-semibold">{name}</p>
                <Skeleton className="h-7 w-28" />
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-9 w-full" />
                <div className="space-y-2 pt-2">
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-5/6" />
                  <Skeleton className="h-3 w-4/6" />
                </div>
              </div>
            ))}
          </div>
        ) : isError || !plans.length ? (
          <div className="rounded-lg border bg-white p-5 text-sm shadow-xs">
            The plans couldn&apos;t be loaded.{" "}
            <button
              type="button"
              className="cursor-pointer font-medium text-primary hover:underline"
              onClick={() => refetch()}
            >
              Try again
            </button>
          </div>
        ) : (
          <>
            {/* Desktop: the three plans side by side. */}
            <section className="hidden overflow-hidden rounded-lg border bg-white shadow-xs md:block">
              <table className="w-full table-fixed text-sm">
                <thead>
                  <tr className="border-b align-top">
                    <th className="w-[22%] p-4 text-left font-normal text-muted-foreground">
                      <span className="sr-only">Plan</span>
                    </th>
                    {plans.map((plan) => {
                      const { price, note, saving } = periodPriceText(
                        plan,
                        period
                      );
                      // "Your plan" whatever period is shown.
                      const isCurrent = plan.tier === currentTier;
                      return (
                        <th
                          key={plan.tier}
                          className={cn(
                            "p-4 text-left font-normal",
                            isCurrent && "bg-primary/5"
                          )}
                        >
                          <p className="font-heading text-lg font-semibold">
                            {plan.name}
                            {isCurrent && (
                              <span className="ml-2 text-xs font-medium text-primary">
                                Your plan
                              </span>
                            )}
                          </p>
                          <p className="mt-1 font-heading text-2xl font-semibold">
                            {price}
                          </p>
                          <p className="min-h-5 text-xs text-muted-foreground">
                            {note}
                          </p>
                          {hasSwitch && (
                            <p className="min-h-4 text-xs font-medium text-primary">
                              {saving}
                            </p>
                          )}
                          <PlanButtonView
                            className="mt-3 w-full"
                            button={buttonFor(plan)}
                            isBusy={planActions.isBusy}
                          />
                          {trialOffered(plan) && (
                            <Link
                              href={`/checkout?tier=${plan.tier}&intent=subscribe${periodQuery}`}
                              className="mt-2 block text-center text-xs text-muted-foreground hover:text-primary hover:underline"
                            >
                              Used a trial before? Subscribe instead
                            </Link>
                          )}
                          {periodChangeHint(plan) && (
                            <p className="mt-2 text-xs text-muted-foreground">
                              {periodChangeHint(plan)}
                            </p>
                          )}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {ROWS.map((row) => (
                    <tr key={row.label} className="border-b last:border-0">
                      <th className="p-4 py-3 text-left font-normal text-muted-foreground">
                        {row.label}
                      </th>
                      {plans.map((plan) => (
                        <td
                          key={plan.tier}
                          className={cn(
                            "p-4 py-3",
                            plan.tier === currentTier && "bg-primary/5"
                          )}
                        >
                          {row.value(plan)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="border-t px-4 py-3 text-xs text-muted-foreground">
                {SENDING_LIST_HINT}
                <span className="mt-1 block">{PLANS_CONTACT_PACKS_LINE}</span>
              </p>
            </section>

            {/* Phone: Basic | Pro tabs, one plan at a time. */}
            <section className="space-y-3 md:hidden">
              <div
                role="tablist"
                aria-label="Plans"
                className="grid grid-cols-2 gap-1 rounded-lg border bg-white p-1"
              >
                {paid.map((plan) => (
                  <button
                    key={plan.tier}
                    type="button"
                    role="tab"
                    aria-selected={phoneTier === plan.tier}
                    onClick={() => setPhoneTier(plan.tier as "basic" | "pro")}
                    className={cn(
                      "cursor-pointer rounded-md py-2 text-sm font-medium",
                      phoneTier === plan.tier
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground"
                    )}
                  >
                    {plan.name}
                    {plan.tier === currentTier ? " (yours)" : ""}
                  </button>
                ))}
              </div>
              {phonePlan && (
                <div
                  role="tabpanel"
                  className="rounded-lg border bg-white p-4 shadow-xs"
                >
                  <p className="font-heading text-2xl font-semibold">
                    {periodPriceText(phonePlan, period).price}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {periodPriceText(phonePlan, period).note}
                  </p>
                  {periodPriceText(phonePlan, period).saving && (
                    <p className="text-xs font-medium text-primary">
                      {periodPriceText(phonePlan, period).saving}
                    </p>
                  )}
                  <dl className="mt-3 divide-y text-sm">
                    {ROWS.map((row) => (
                      <div
                        key={row.label}
                        className="flex items-center justify-between gap-3 py-2"
                      >
                        <dt className="text-muted-foreground">{row.label}</dt>
                        <dd className="text-right">{row.value(phonePlan)}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {SENDING_LIST_HINT}
                    <span className="mt-1 block">
                      {PLANS_CONTACT_PACKS_LINE}
                    </span>
                  </p>
                  <PlanButtonView
                    className="mt-3 w-full"
                    button={buttonFor(phonePlan)}
                    isBusy={planActions.isBusy}
                  />
                  {trialOffered(phonePlan) && (
                    <Link
                      href={`/checkout?tier=${phonePlan.tier}&intent=subscribe${periodQuery}`}
                      className="mt-2 block text-center text-xs text-muted-foreground hover:text-primary hover:underline"
                    >
                      Used a trial before? Subscribe instead
                    </Link>
                  )}
                  {periodChangeHint(phonePlan) && (
                    <p className="mt-2 text-center text-xs text-muted-foreground">
                      {periodChangeHint(phonePlan)}
                    </p>
                  )}
                </div>
              )}
              {enterprise && (
                <p className="text-sm text-muted-foreground">
                  Need more numbers or any volume?{" "}
                  <Link
                    href="/settings/help?category=billing&subject=Enterprise%20plan"
                    className="font-medium text-primary hover:underline"
                  >
                    Ask about Enterprise
                  </Link>
                </p>
              )}
            </section>
          </>
        )}

        <details className="group rounded-lg border bg-white p-4 shadow-xs">
          <summary className="cursor-pointer text-sm font-medium">
            Everything in both plans
          </summary>
          <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            {PLAN_SHARED_FEATURES.map((feature) => (
              <li key={feature} className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                <span className="text-muted-foreground">{feature}</span>
              </li>
            ))}
          </ul>
        </details>

        <section className="flex flex-col gap-3 rounded-lg border bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              <ShoppingBag className="size-4" />
            </div>
            <div>
              <p className="text-sm font-medium">
                Store add-on · {storeAddonPriceLabel(organization?.storeAccess)}
              </p>
              <p className="text-sm text-muted-foreground">
                Order updates, cash-on-delivery confirmations and cart reminders
                for your online store. Renews with your plan.
              </p>
            </div>
          </div>
          <Button asChild variant="outline" size="sm" className="shrink-0">
            <Link href="/store">See the Store page</Link>
          </Button>
        </section>
      </div>
    </AppLayout>
  );
}
