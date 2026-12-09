"use client";

import { Check, ExternalLink, Minus, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import type { BillingPlan } from "@/client-api/types/organizations.type";
import { OwnerOnlyNotice } from "@/components/billing/OwnerOnlyNotice";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useBillingPlans } from "@/hooks/useBillingPlans";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { useHasUsedFreeTrial } from "@/hooks/useHasUsedFreeTrial";
import { usePlanActions } from "@/hooks/usePlanActions";
import AppLayout from "@/layouts/AppLayout";
import {
  buildPlanAction,
  formatDate,
  formatPaise,
  getFreePlan,
  getPlanByTier,
  PLAN_SHARED_FEATURES
} from "@/lib/billing";
import { formatCount } from "@/lib/displayFormat";
import { getPlanStatus, type PlanStatus } from "@/lib/planStatus";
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
  | { kind: "disabled"; label: string };

/** The six differences, as rows of the compare view. */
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
    label: "Store",
    value: (plan) => (plan.features.storeIncluded ? "Included" : "Store add-on")
  }
];

const priceText = (plan: BillingPlan) => {
  if (plan.byRequest) return { price: "Custom price", note: "Set up for you" };
  if (!plan.pricePaise) return { price: "—", note: "" };
  return {
    price: `${formatPaise(plan.pricePaise)}/month`,
    note: `+ GST (${formatPaise(plan.chargePaise)} a month in all)`
  };
};

function PlanButtonView({
  button,
  isBusy,
  className
}: {
  button: PlanButton;
  isBusy?: boolean;
  className?: string;
}) {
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

function StatusLine({ plan }: { plan: PlanStatus }) {
  return (
    <p className="text-sm text-muted-foreground">
      {plan.key === "no_plan" ||
      plan.key === "ended" ||
      plan.key === "free_ended" ? (
        "You don't have a plan yet."
      ) : (
        <>
          You&apos;re on{" "}
          <span className="font-medium text-foreground">{plan.planName}</span>
          {plan.tag ? ` (${plan.tag.toLowerCase()})` : ""}.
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
  const { plans, isLoading, isError, refetch } = useBillingPlans();
  const planActions = usePlanActions();
  const [phoneTier, setPhoneTier] = useState<"basic" | "pro">("pro");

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
  const preferDirectSubscribe = trialUnavailable || hasUsedTrial;
  const periodEnd = formatDate(organization?.subscriptionCurrentPeriodEnd);

  const buttonFor = (plan: BillingPlan): PlanButton => {
    if (plan.byRequest) {
      return {
        kind: "link",
        label: "Contact us",
        href: "/settings/help?category=billing&subject=Enterprise%20plan"
      };
    }
    const tier = plan.tier as "basic" | "pro";
    const isCurrent = tier === currentTier;
    switch (status.key) {
      case "free":
        return isCurrent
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
          : {
              kind: "disabled",
              label: `From ${formatDate(organization?.scheduledPlanChangeAt)}`
            };
      case "upgrade_waiting":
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
        return {
          kind: "disabled",
          label: isCurrent ? "Current plan" : "Change on its way"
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
    return {
      kind: "link",
      label: action.label,
      href:
        action.kind === "change"
          ? `/checkout?tier=${tier}`
          : `/checkout?tier=${tier}${action.kind === "subscribe" ? "&intent=subscribe" : ""}`,
      primary: tier === "pro" || isCurrent
    };
  };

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
  const phonePlan = paid.find((plan) => plan.tier === phoneTier);

  return (
    <AppLayout>
      <div className="mx-auto max-w-5xl space-y-5">
        <div>
          <h1 className="font-heading text-2xl font-semibold sm:text-3xl">
            {currentTier === "none" ? "Choose a plan" : "Change plan"}
          </h1>
          <div className="mt-1">
            <StatusLine plan={status} />
          </div>
        </div>

        {isLoading ? (
          <Skeleton className="h-80" />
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
                      const { price, note } = priceText(plan);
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
                          <PlanButtonView
                            className="mt-3 w-full"
                            button={buttonFor(plan)}
                            isBusy={planActions.isBusy}
                          />
                          {trialOffered(plan) && (
                            <Link
                              href={`/checkout?tier=${plan.tier}&intent=subscribe`}
                              className="mt-2 block text-center text-xs text-muted-foreground hover:text-primary hover:underline"
                            >
                              Used a trial before? Subscribe instead
                            </Link>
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
                    {priceText(phonePlan).price}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {priceText(phonePlan).note}
                  </p>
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
                      href={`/checkout?tier=${phonePlan.tier}&intent=subscribe`}
                      className="mt-2 block text-center text-xs text-muted-foreground hover:text-primary hover:underline"
                    >
                      Used a trial before? Subscribe instead
                    </Link>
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
