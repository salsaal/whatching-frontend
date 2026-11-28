"use client";

import {
  Check,
  Clock3,
  CreditCard,
  Info,
  Rocket,
  ShieldCheck,
  ShoppingBag,
  XCircle,
  Zap
} from "lucide-react";
import { useRouter } from "next/router";
import type { ElementType } from "react";

import { OwnerOnlyNotice } from "@/components/billing/OwnerOnlyNotice";
import { PaymentFailedNotice } from "@/components/billing/PaymentFailedNotice";
import { ShopifyBilledCard } from "@/components/billing/ShopifyBilledCard";
import { Button } from "@/components/ui/button";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { useHasUsedFreeTrial } from "@/hooks/useHasUsedFreeTrial";
import AppLayout from "@/layouts/AppLayout";
import {
  buildPlanAction,
  formatDate,
  getPaymentState,
  getPlanByTier,
  getPrepaidUpgrade,
  humanizeBillingMessage,
  isAdminGrantedPlan,
  isSubscriptionCanceledWithAccess,
  plans,
  PlanDefinition
} from "@/lib/billing";
import { isShopifyBilled } from "@/lib/shopifyBilling";
import { STORE_ADDON_PLANS_TEXT, storeAddonPriceLabel } from "@/lib/storeAddon";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";
import { useOrganizationStore } from "@/stores/organizationStore";

const iconByPlan: Record<PlanDefinition["id"], ElementType> = {
  basic: Zap,
  pro: Rocket,
  enterprise: CreditCard
};

export default function PlansPage() {
  const router = useRouter();
  const activeOrganization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const { isOwner, isLoading: isMembershipLoading } = useCurrentMembership();
  const trialUnavailable = useAuthStore((state) => state.trialUnavailable);
  const { hasUsedTrial } = useHasUsedFreeTrial();
  const preferDirectSubscribe = trialUnavailable || hasUsedTrial;
  const currentPlan = activeOrganization?.planTier || "none";
  const isTrialing = activeOrganization?.subscriptionStatus === "trialing";
  const canceledWithAccess =
    isSubscriptionCanceledWithAccess(activeOrganization);
  const paymentState = getPaymentState(activeOrganization);
  // change-plan 409s for a granted plan, and a direct subscribe could replace
  // the grant with an unpaid checkout, so Basic/Pro go through support.
  const isGranted = isAdminGrantedPlan(activeOrganization);
  // See the matching comment in settings/billing.tsx: the checkout URL stays
  // populated even after the mandate payment clears, so only
  // pendingRazorpaySubscriptionStatus tells us whether action is still needed.
  // After an autopay upgrade is paid, Pro already applies; the scheduled
  // change only moves the autopay over at the next renewal.
  const prepaidUpgrade = getPrepaidUpgrade(activeOrganization);
  const pendingReplacementNeedsAuthorization =
    Boolean(activeOrganization?.pendingRazorpaySubscriptionCheckoutUrl) &&
    activeOrganization?.pendingRazorpaySubscriptionStatus !== "authenticated";

  if (!isMembershipLoading && !isOwner) {
    return (
      <AppLayout>
        <OwnerOnlyNotice />
      </AppLayout>
    );
  }

  // Shopify bills this workspace: no Razorpay checkout may be reachable
  // (Shopify App Store rule 1.2.1), so the plans point to Shopify instead.
  if (isShopifyBilled(activeOrganization)) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-7xl space-y-6">
          <section className="rounded-lg bg-white p-6 shadow-xs">
            <p className="text-sm font-medium text-primary">Plans</p>
            <h1 className="mt-1 font-heading text-3xl font-semibold">
              Your Whatching plan
            </h1>
          </section>
          <ShopifyBilledCard />
        </div>
      </AppLayout>
    );
  }

  const openCheckout = (plan: PlanDefinition, intent?: "subscribe") => {
    if (plan.id === "enterprise") {
      router.push({
        pathname: "/settings/help",
        query: {
          category: "billing",
          subject: "Enterprise plan enquiry"
        }
      });
      return;
    }

    router.push({
      pathname: "/checkout",
      query: { tier: plan.id, ...(intent ? { intent } : {}) }
    });
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-7xl space-y-6">
        <section className="rounded-lg bg-white p-6 shadow-xs">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-medium text-primary">Plans</p>
              <h1 className="mt-1 font-heading text-3xl font-semibold">
                Choose a Whatching plan
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
                Review broadcast list sizes, team access, automation features,
                GST, and checkout requirements before starting or changing a
                plan.
              </p>
            </div>
            <div className="rounded-md border bg-muted/40 px-4 py-3 text-sm">
              <p className="text-xs text-muted-foreground">Current plan</p>
              <p className="mt-1 font-heading font-semibold">
                {currentPlan === "none"
                  ? "No plan"
                  : getPlanByTier(currentPlan)?.name || currentPlan}
                {isTrialing ? " trial" : ""}
                {paymentState === "grace" ? " · Payment failed" : ""}
              </p>
            </div>
          </div>
        </section>

        <PaymentFailedNotice variant="banner" />

        {activeOrganization?.lastPlanChangeFailureReason && (
          <section className="rounded-lg border border-destructive/25 bg-destructive/5 p-4 text-sm text-destructive">
            <div className="flex items-start gap-3">
              <XCircle className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-medium">Your last plan change failed</p>
                <p className="mt-1">
                  {humanizeBillingMessage(
                    activeOrganization.lastPlanChangeFailureReason
                  )}
                </p>
              </div>
            </div>
          </section>
        )}

        {prepaidUpgrade ? (
          <section className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
            <span className="font-semibold">Pro</span>. Autopay switches to Pro
            on{" "}
            <span className="font-semibold">
              {formatDate(
                activeOrganization?.scheduledPlanChangeAt ||
                  activeOrganization?.pendingRazorpaySubscriptionStartsAt ||
                  prepaidUpgrade.until
              )}
            </span>
            .
          </section>
        ) : activeOrganization?.scheduledPlanTier &&
          pendingReplacementNeedsAuthorization ? (
          <section className="flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between">
            <p>
              You started switching to{" "}
              <span className="font-semibold capitalize">
                {activeOrganization.pendingRazorpaySubscriptionTier}
              </span>
              , but it needs a new Razorpay authorization to take effect. Your
              current plan keeps running until then -- nothing changes
              automatically.
            </p>
            <Button size="sm" onClick={() => router.push("/settings/billing")}>
              Complete in Billing
            </Button>
          </section>
        ) : activeOrganization?.scheduledPlanTier ? (
          <section className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            A plan change to{" "}
            <span className="font-semibold capitalize">
              {activeOrganization.scheduledPlanTier}
            </span>{" "}
            is scheduled for{" "}
            <span className="font-semibold">
              {formatDate(activeOrganization.scheduledPlanChangeAt)}
            </span>
            .
          </section>
        ) : null}

        {canceledWithAccess && (
          <section className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-950">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-red-600" />
              <p>
                Your current subscription is cancelled and remains usable until{" "}
                <span className="font-semibold">
                  {formatDate(activeOrganization?.subscriptionCurrentPeriodEnd)}
                </span>
                . You can choose a new plan once it ends.
              </p>
            </div>
          </section>
        )}

        {isGranted && (
          <section className="flex flex-col gap-3 rounded-lg border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Info className="mt-0.5 size-4 shrink-0 text-sky-600" />
              <p>
                Your plan is managed by the Whatching team until{" "}
                <span className="font-semibold">
                  {formatDate(activeOrganization?.subscriptionCurrentPeriodEnd)}
                </span>
                .
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="shrink-0"
              onClick={() =>
                router.push({
                  pathname: "/settings/help",
                  query: { category: "billing" }
                })
              }
            >
              Contact support
            </Button>
          </section>
        )}

        <section className="grid gap-5 lg:grid-cols-3">
          {plans.map((plan) => {
            const Icon = iconByPlan[plan.id];
            const action = buildPlanAction(plan, activeOrganization, {
              preferDirectSubscribe
            });
            // While a payment is failing the current tier's button is the
            // pay-again action, so it must stay enabled.
            const isCurrentPlan =
              plan.id === currentPlan &&
              !isTrialing &&
              !canceledWithAccess &&
              paymentState === "ok";
            const isBlockedByCancellation =
              canceledWithAccess && plan.id !== "enterprise";
            const isManaged = isGranted && plan.id !== "enterprise";

            return (
              <article
                key={plan.id}
                className={cn(
                  "flex flex-col rounded-lg bg-white p-6 shadow-xs",
                  plan.highlighted && !isCurrentPlan && "bg-emerald-50",
                  isCurrentPlan && "bg-primary/10 ring-1 ring-primary/20"
                )}
              >
                <div>
                  <div className="mb-4 flex size-11 items-center justify-center rounded-sm bg-primary/10 text-primary">
                    <Icon className="size-5" />
                  </div>
                  <h2 className="font-heading text-xl font-semibold">
                    {plan.name}
                  </h2>
                  <p className="mt-2 min-h-10 text-sm text-muted-foreground">
                    {plan.description}
                  </p>
                  <p className="mt-6 font-heading text-3xl font-semibold">
                    {plan.priceLabel}
                    {plan.monthlyPrice ? (
                      <span className="ml-1 text-sm font-normal text-muted-foreground">
                        /month
                      </span>
                    ) : null}
                  </p>
                  {plan.monthlyPrice ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      +18% GST, added at checkout.
                    </p>
                  ) : null}
                </div>

                <Button
                  variant={plan.highlighted ? "default" : "outline"}
                  className="mt-6 w-full"
                  disabled={
                    isManaged || isCurrentPlan || isBlockedByCancellation
                  }
                  onClick={() => openCheckout(plan)}
                >
                  {isManaged
                    ? "Managed by Whatching"
                    : isCurrentPlan
                      ? "Current plan"
                      : isBlockedByCancellation
                        ? "Available after period ends"
                        : action.label}
                </Button>

                {action.kind === "trial" &&
                  !isManaged &&
                  !isCurrentPlan &&
                  !isBlockedByCancellation && (
                    <button
                      type="button"
                      className="mt-2 text-center text-xs text-muted-foreground underline-offset-2 hover:text-primary hover:underline"
                      onClick={() => openCheckout(plan, "subscribe")}
                    >
                      Already used a trial? Subscribe directly instead
                    </button>
                  )}

                <ul className="mt-6 flex-1 space-y-3">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex gap-2 text-sm">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                      <span className="text-muted-foreground">{feature}</span>
                    </li>
                  ))}
                </ul>

                {plan.bonusFeatures ? (
                  <div className="mt-5 border-t pt-5">
                    <p className="mb-3 text-sm font-semibold">
                      {plan.bonusFeatures.title}
                    </p>
                    <ul className="space-y-3">
                      {plan.bonusFeatures.items.map((feature) => (
                        <li key={feature} className="flex gap-2 text-sm">
                          <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                          <span className="text-muted-foreground">
                            {feature}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {plan.comingSoon?.length ? (
                  <div className="mt-5 border-t pt-5">
                    <p className="mb-3 text-sm font-semibold">Coming soon</p>
                    <ul className="space-y-3">
                      {plan.comingSoon.map((feature) => (
                        <li key={feature} className="flex gap-2 text-sm">
                          <Clock3 className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                          <span className="text-muted-foreground">
                            {feature}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </article>
            );
          })}
        </section>

        <section className="flex gap-4 rounded-lg bg-white p-6 shadow-xs">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-sm bg-primary/10 text-primary">
            <ShoppingBag className="size-5" />
          </div>
          <div>
            <h2 className="font-heading text-lg font-semibold">
              Store add-on:{" "}
              {storeAddonPriceLabel(activeOrganization?.storeAccess)}
            </h2>
            <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
              {STORE_ADDON_PLANS_TEXT}
            </p>
          </div>
        </section>
      </div>
    </AppLayout>
  );
}
