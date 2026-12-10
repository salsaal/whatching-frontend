"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  PartyPopper,
  ReceiptText,
  Sparkles
} from "lucide-react";
import { useRouter } from "next/router";

import { syncBillingSubscription } from "@/client-api/functions/organizations";
import type {
  BillingPeriod,
  ChangePlanOutcome
} from "@/client-api/types/organizations.type";
import { Button } from "@/components/ui/button";
import AppLayout from "@/layouts/AppLayout";
import {
  formatCurrency,
  formatDate,
  getPlanByTier,
  getOrganizationStatusLabel,
  hasAuthorizedReplacement,
  humanizeBillingMessage,
  isSubscriptionCanceledWithAccess
} from "@/lib/billing";
import { isBillingPeriod, PERIOD_WORD } from "@/lib/billingPeriods";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

type LastCheckout = {
  tier?: string;
  planName?: string;
  /** How often it's paid; missing on monthly-only checkouts. */
  period?: BillingPeriod;
  action?: string;
  baseAmount?: number;
  gstAmount?: number;
  totalAmount?: number;
  startedAt?: string;
  outcomeMessage?: string;
  wentThroughRazorpay?: boolean;
  startsAt?: string | null;
  changeKind?: "upgrade" | "downgrade" | "replacement";
  changed?: boolean;
  outcome?: ChangePlanOutcome;
  effectiveAt?: string | null;
  appliesImmediately?: boolean;
};

const checkoutStorageKey = "whatching:checkout:last";
const MAX_AUTO_SYNC_RETRIES = 2;
const AUTO_SYNC_RETRY_DELAY_MS = 3500;
// An older checkout left in storage is not the one that brought us here.
const LAST_CHECKOUT_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export default function CongratulationsPage() {
  const router = useRouter();
  const activeOrganization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const upsertOrganization = useOrganizationStore(
    (state) => state.upsertOrganization
  );
  const [lastCheckout, setLastCheckout] = useState<LastCheckout | null>(null);
  const [autoRetryCount, setAutoRetryCount] = useState(0);
  const isTrial = router.query.trial === "1";
  const queryPlan = useMemo(
    () => getPlanByTier(router.query.tier),
    [router.query.tier]
  );

  const syncMutation = useMutation({
    mutationFn: syncBillingSubscription,
    meta: { showToast: false },
    onSuccess: (res) => {
      upsertOrganization(res.data.organization);
    }
  });

  useEffect(() => {
    if (typeof window === "undefined") return;

    const stored = window.localStorage.getItem(checkoutStorageKey);
    if (!stored) return;

    try {
      const parsed = JSON.parse(stored) as LastCheckout;
      const startedAt = parsed.startedAt
        ? new Date(parsed.startedAt).getTime()
        : NaN;
      if (
        Number.isFinite(startedAt) &&
        Date.now() - startedAt < LAST_CHECKOUT_MAX_AGE_MS
      ) {
        setLastCheckout(parsed);
      }
    } catch {
      window.localStorage.removeItem(checkoutStorageKey);
    }
  }, []);

  useEffect(() => {
    if (!activeOrganization?._id || isTrial) return;
    syncMutation.mutate();
    // Run once when landing here; further attempts are driven by the
    // auto-retry effect below and the manual "Check again" button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeOrganization?._id, isTrial]);

  const canceledWithAccess =
    isSubscriptionCanceledWithAccess(activeOrganization);
  const isActive =
    (activeOrganization?.subscriptionStatus === "active" ||
      hasAuthorizedReplacement(activeOrganization)) &&
    !canceledWithAccess;
  // Subscribing during a trial: the org stays "trialing" until the trial
  // ends, so "active" never arrives here.
  const startsLater =
    !isTrial &&
    activeOrganization?.subscriptionStatus === "trialing" &&
    lastCheckout?.action === "subscribe";
  const startsAt = lastCheckout?.startsAt || activeOrganization?.trialEndsAt;
  const changeKind =
    lastCheckout?.action === "change" ? lastCheckout.changeKind : undefined;
  // An autopay upgrade paid up front: Pro now, new autopay from effectiveAt.
  const isPrepaidUpgrade =
    changeKind === "replacement" && Boolean(lastCheckout?.appliesImmediately);
  const isScheduledChange =
    changeKind === "downgrade" ||
    (changeKind === "replacement" && !isPrepaidUpgrade);
  const isUpgradePending =
    changeKind === "upgrade" &&
    (lastCheckout?.outcome
      ? lastCheckout.outcome === "upgrade_pending"
      : !lastCheckout?.changed) &&
    activeOrganization?.planTier !== "pro";
  const isDone = isActive || startsLater || Boolean(changeKind);

  // The Razorpay webhook that flips subscriptionStatus to "active" can lag
  // a few seconds behind the redirect back here. Retry the sync a couple of
  // times with a short delay instead of leaving the status stuck on
  // "syncing" until the user happens to find the Billing page's own sync
  // button.
  useEffect(() => {
    if (isTrial || isDone || syncMutation.isPending) return;
    if (autoRetryCount >= MAX_AUTO_SYNC_RETRIES) return;
    if (!activeOrganization?._id) return;

    const timeoutId = window.setTimeout(() => {
      setAutoRetryCount((count) => count + 1);
      syncMutation.mutate();
      // syncMutation identity is stable across renders (useMutation), and
      // re-running this effect only on its result would refire on every
      // render since the mutation object itself changes; count/isActive
      // are the actual retry-loop signals.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, AUTO_SYNC_RETRY_DELAY_MS);

    return () => window.clearTimeout(timeoutId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRetryCount, isDone, isTrial, activeOrganization?._id]);

  const planName =
    queryPlan?.name || lastCheckout?.planName || activeOrganization?.planTier;
  const wentThroughRazorpay = lastCheckout?.wentThroughRazorpay !== false;
  // "quarterly" or "yearly"; null for monthly (worded as before).
  const paidEvery =
    isBillingPeriod(lastCheckout?.period) && lastCheckout.period !== "monthly"
      ? PERIOD_WORD[lastCheckout.period]
      : null;
  const statusDescription = isTrial
    ? `Your ${planName || "Whatching"} trial is active for this workspace.`
    : startsLater
      ? `Your ${planName || "Whatching"} plan${paidEvery ? `, paid ${paidEvery},` : ""} starts on ${formatDate(startsAt)}, with its first payment. The ₹5 taken to approve the autopay is refunded.`
      : isPrepaidUpgrade
        ? `Pro is active. Your autopay switches to Pro on ${formatDate(lastCheckout?.effectiveAt)}.`
        : isScheduledChange
          ? lastCheckout?.outcome === "period_change_scheduled" &&
            lastCheckout.outcomeMessage
            ? humanizeBillingMessage(lastCheckout.outcomeMessage)
            : paidEvery
              ? `Your ${planName || "new"} plan, paid ${paidEvery}, starts on ${formatDate(lastCheckout?.effectiveAt)}. You keep your current plan until then.`
              : `Your plan changes to ${planName || "the new plan"} on ${formatDate(lastCheckout?.effectiveAt)}. You keep your current plan until then.`
          : changeKind === "upgrade"
            ? isUpgradePending
              ? "Pro turns on as soon as the payment is confirmed."
              : `You're on Pro now. The difference for the rest of this billing ${paidEvery ? "period" : "month"} is charged with it.`
            : wentThroughRazorpay
              ? paidEvery && isActive && lastCheckout?.action === "subscribe"
                ? `You're on ${planName || "your plan"}, paid ${paidEvery}.`
                : "Payment received. We're confirming it; this usually takes a few seconds."
              : lastCheckout?.outcomeMessage
                ? humanizeBillingMessage(lastCheckout.outcomeMessage)
                : "Your plan request was processed. Whatching will keep syncing the subscription status.";
  const heading = isTrial
    ? "Free trial started"
    : startsLater
      ? "Your plan is set up"
      : isPrepaidUpgrade
        ? "Plan upgraded"
        : isScheduledChange
          ? "Plan change scheduled"
          : changeKind === "upgrade"
            ? isUpgradePending
              ? "Upgrade submitted"
              : "Plan upgraded"
            : "Plan purchased";
  const statusLabel = isTrial
    ? "Free trial"
    : startsLater
      ? `Free trial, ${planName || "plan"} starts ${formatDate(startsAt)}`
      : getOrganizationStatusLabel(activeOrganization) || "Checking status";

  return (
    <AppLayout>
      <div className="relative mx-auto flex min-h-[calc(100vh-180px)] max-w-5xl items-center justify-center overflow-hidden rounded-lg bg-white p-6 shadow-xs">
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {Array.from({ length: 24 }).map((_, index) => (
            <span
              key={index}
              className={cn(
                "absolute top-8 block size-2 rounded-full opacity-80",
                index % 3 === 0
                  ? "bg-primary"
                  : index % 3 === 1
                    ? "bg-amber-400"
                    : "bg-sky-400"
              )}
              style={{
                left: `${8 + ((index * 37) % 84)}%`,
                animation: `checkout-confetti 1600ms ease-out ${index * 38}ms both`
              }}
            />
          ))}
        </div>

        <div className="relative z-10 w-full max-w-2xl text-center">
          <div className="mx-auto flex size-16 items-center justify-center rounded-md bg-primary/10 text-primary">
            {isTrial ? (
              <Sparkles className="size-8" />
            ) : (
              <PartyPopper className="size-8" />
            )}
          </div>

          <h1 className="mt-6 font-heading text-4xl font-semibold">
            {heading}
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            {statusDescription}
          </p>

          <div className="mt-6 grid gap-3 rounded-lg border bg-muted/30 p-4 text-left sm:grid-cols-2">
            <div>
              <p className="text-xs text-muted-foreground">Plan</p>
              <p className="mt-1 font-heading font-semibold">
                <span className="capitalize">{planName || "Whatching"}</span>
                {paidEvery && (
                  <span className="font-sans text-sm font-normal text-muted-foreground">
                    {" "}
                    · paid {paidEvery}
                  </span>
                )}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Subscription</p>
              <div className="mt-1 flex items-center gap-2 font-heading font-semibold">
                {syncMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin text-primary" />
                ) : isDone || isTrial ? (
                  <CheckCircle2 className="size-4 text-primary" />
                ) : (
                  <ReceiptText className="size-4 text-amber-600" />
                )}
                {statusLabel}
              </div>
            </div>

            {lastCheckout?.baseAmount && lastCheckout.action !== "change" ? (
              <>
                <div>
                  <p className="text-xs text-muted-foreground">Plan price</p>
                  <p className="mt-1 font-medium">
                    {formatCurrency(lastCheckout.baseAmount)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">GST 18%</p>
                  <p className="mt-1 font-medium">
                    {formatCurrency(lastCheckout.gstAmount || 0)}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-xs text-muted-foreground">
                    {!startsLater
                      ? "Total"
                      : paidEvery === "yearly"
                        ? "Yearly total"
                        : paidEvery === "quarterly"
                          ? "Quarterly total"
                          : "Monthly total"}
                  </p>
                  <p className="mt-1 font-heading text-xl font-semibold">
                    {formatCurrency(lastCheckout.totalAmount || 0)}
                  </p>
                </div>
              </>
            ) : null}
          </div>

          {syncMutation.isError ? (
            <p className="mt-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              Your payment was submitted. It can take a minute for your plan to
              switch on. Check Billing if it hasn&apos;t after that.
            </p>
          ) : null}

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
            {!isTrial && !isDone && (
              <Button
                variant="outline"
                disabled={syncMutation.isPending}
                onClick={() => {
                  setAutoRetryCount(0);
                  syncMutation.mutate();
                }}
              >
                {syncMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : null}
                Check status again
              </Button>
            )}
            <Button onClick={() => router.push("/overview")}>
              Go to dashboard
              <ArrowRight className="size-4" />
            </Button>
            <Button
              variant="outline"
              onClick={() => router.push("/settings/billing")}
            >
              View billing
            </Button>
          </div>
        </div>

        <style jsx>{`
          @keyframes checkout-confetti {
            0% {
              transform: translate3d(0, -24px, 0) rotate(0deg);
              opacity: 0;
            }
            15% {
              opacity: 1;
            }
            100% {
              transform: translate3d(0, 440px, 0) rotate(540deg);
              opacity: 0;
            }
          }
        `}</style>
      </div>
    </AppLayout>
  );
}
