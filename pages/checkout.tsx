"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { AlertCircle, ArrowLeft, ExternalLink, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/router";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  changeSubscriptionPlan,
  getTeam,
  previewPlanChange,
  purchaseSubscription,
  startFreeTrial
} from "@/client-api/functions/organizations";
import { getContactLimit } from "@/client-api/functions/subscribers";
import type {
  BillingPeriod,
  ChangePlanOutcome
} from "@/client-api/types/organizations.type";
import BillingProfileForm from "@/components/billing/BillingProfileForm";
import {
  InvoiceDetailsLine,
  useInvoiceDetails
} from "@/components/billing/InvoiceDetails";
import { OwnerOnlyNotice } from "@/components/billing/OwnerOnlyNotice";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useBillingPlans } from "@/hooks/useBillingPlans";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { useHasUsedFreeTrial } from "@/hooks/useHasUsedFreeTrial";
import { useTrialAvailability } from "@/hooks/useTrialAvailability";
import AppLayout from "@/layouts/AppLayout";
import {
  buildPlanAction,
  formatCurrency,
  formatDate,
  formatPaise,
  getChangeKind,
  getDowngradeSeatCheck,
  getPaymentState,
  getPlanByTier,
  humanizeBillingMessage,
  getFreePlan,
  isAdminGrantedPlan,
  isSubscriptionCanceledWithAccess,
  PaidPlanTier,
  resolveChangePlanOutcome
} from "@/lib/billing";
import {
  checkoutOptionsFor,
  isBillingPeriod,
  offeredPeriods,
  PERIOD_EVERY,
  PERIOD_WORD,
  periodOf,
  planPeriod,
  showsPeriodSwitch,
  YEARLY_BY_CARD
} from "@/lib/billingPeriods";
import { downgradeContactsNote } from "@/lib/contactLimit";
import { describeUpgradePrice } from "@/lib/planChangePreview";
import { getPlanStatus } from "@/lib/planStatus";
import { loadRazorpayCheckout } from "@/lib/razorpayCheckout";
import { isShopifyLinked } from "@/lib/shopifyBilling";
import { useAuthStore } from "@/stores/authStore";
import { Organization, useOrganizationStore } from "@/stores/organizationStore";

type ApiErrorPayload = {
  message?: string;
};

type PaidCheckoutResponseData = {
  subscriptionId?: string;
  replacementSubscriptionId?: string;
  key?: string;
  paymentUrl?: string;
  organization?: Organization;
  startsAt?: string | null;
  outcome?: ChangePlanOutcome;
  appliesImmediately?: boolean;
  upfrontAmountPaise?: number | null;
  changed?: boolean;
  scheduled?: boolean;
  requiresAuthorization?: boolean;
  paymentMethodReplacement?: boolean;
  effectiveAt?: string | null;
  planTier?: string;
  requestedPlanTier?: PaidPlanTier;
  requestedBillingPeriod?: BillingPeriod;
};

const checkoutStorageKey = "whatching:checkout:last";

const getErrorMessage = (error: unknown) => {
  const axiosError = error as AxiosError<ApiErrorPayload>;
  return humanizeBillingMessage(
    axiosError.response?.data?.message ||
      axiosError.message ||
      "That didn't work. Please try again."
  );
};

export default function CheckoutPage() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const trialUnavailable = useAuthStore((state) => state.trialUnavailable);
  const markTrialUnavailable = useAuthStore(
    (state) => state.markTrialUnavailable
  );
  const activeOrganization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const upsertOrganization = useOrganizationStore(
    (state) => state.upsertOrganization
  );
  const { isOwner, isLoading: isMembershipLoading } = useCurrentMembership();
  const { hasUsedTrial, isLoading: isTrialCheckLoading } =
    useHasUsedFreeTrial();
  const trialAvailability = useTrialAvailability();
  // Trial or paid is only known once the workspace, the membership and both
  // trial checks are in; until then a skeleton, so a new owner never sees
  // the paid version (invoice details) flash before "Try Pro free".
  const isDecidingTrial =
    !router.isReady ||
    !activeOrganization ||
    isMembershipLoading ||
    isTrialCheckLoading ||
    trialAvailability.isLoading;
  const billingPlans = useBillingPlans();
  const plan = useMemo(() => getPlanByTier(router.query.tier), [router.query]);
  const paidPlan =
    plan && (plan.id === "basic" || plan.id === "pro")
      ? { ...plan, id: plan.id as PaidPlanTier }
      : null;
  const preferDirectSubscribe =
    router.query.intent === "subscribe" ||
    trialUnavailable ||
    hasUsedTrial ||
    trialAvailability.unavailable;
  const action = plan
    ? buildPlanAction(plan, activeOrganization, { preferDirectSubscribe })
    : null;
  // Why there's no free trial, where one would otherwise be offered.
  const trialUnavailableNote =
    plan &&
    trialAvailability.message &&
    router.query.intent !== "subscribe" &&
    buildPlanAction(plan, activeOrganization, {
      preferDirectSubscribe: trialUnavailable || hasUsedTrial
    }).kind === "trial"
      ? trialAvailability.message
      : "";
  const isPaidAction =
    action?.kind === "subscribe" || action?.kind === "change";
  const isTrialAction = action?.kind === "trial";
  const canceledWithAccess =
    isSubscriptionCanceledWithAccess(activeOrganization);
  // How often to pay: from the Plans page's switch, else the workspace's own
  // period. With monthly only offered, nothing is sent and it reads as before.
  const periodsOn = showsPeriodSwitch(billingPlans.plans, activeOrganization);
  const currentPeriod = periodOf(activeOrganization);
  const billingPlan = billingPlans.planFor(paidPlan?.id);
  const askedPeriod = isBillingPeriod(router.query.period)
    ? router.query.period
    : currentPeriod;
  const period: BillingPeriod =
    periodsOn &&
    offeredPeriods(billingPlan ? [billingPlan] : []).includes(askedPeriod)
      ? askedPeriod
      : "monthly";
  const periodQuery = periodsOn ? { period } : {};
  const isNotMonthly = period !== "monthly";
  const isCurrentActivePlan =
    Boolean(plan) &&
    activeOrganization?.planTier === plan?.id &&
    period === currentPeriod &&
    activeOrganization?.subscriptionStatus === "active" &&
    !activeOrganization?.subscriptionCancelAtPeriodEnd;
  // Prices from the backend (GET /billing/plans): the same as the charge.
  const periodPrice = planPeriod(billingPlan, period);
  const priceParts = periodPrice
    ? {
        chargePaise: periodPrice.chargePaise,
        pricePaise: periodPrice.pricePaise,
        gstPaise: periodPrice.chargePaise - periodPrice.pricePaise
      }
    : null;
  const totals = priceParts
    ? {
        baseAmount: priceParts.pricePaise / 100,
        gstAmount: priceParts.gstPaise / 100,
        totalAmount: priceParts.chargePaise / 100
      }
    : null;
  const monthlyTotal = priceParts ? formatPaise(priceParts.chargePaise) : "";
  // "₹2,948.82 a month", "₹8,138.46 a quarter", "₹29,721.84 a year".
  const recurring = `${monthlyTotal} ${PERIOD_EVERY[period]}`;
  const gstHint = priceParts
    ? `${formatPaise(priceParts.pricePaise)} + ${formatPaise(priceParts.gstPaise)} GST`
    : "";
  const isChange = action?.kind === "change";
  // Paying differently starts at the renewal, with or without a new plan.
  const isPeriodChange = isChange && period !== currentPeriod;
  const isDowngrade =
    isChange &&
    activeOrganization?.planTier === "pro" &&
    paidPlan?.id === "basic";
  const isUpgrade =
    isChange &&
    !isPeriodChange &&
    activeOrganization?.planTier === "basic" &&
    paidPlan?.id === "pro";
  const restOfPeriod = isNotMonthly
    ? "the rest of this billing period"
    : "the rest of this billing month";
  const nextRenewal = activeOrganization?.subscriptionCurrentPeriodEnd
    ? formatDate(activeOrganization.subscriptionCurrentPeriodEnd)
    : null;
  // Subscribing during a trial sets the plan up now; the first charge is at
  // the trial end.
  const isTrialSubscribe =
    action?.kind === "subscribe" &&
    activeOrganization?.subscriptionStatus === "trialing";
  const trialEndDate = formatDate(activeOrganization?.trialEndsAt);
  const paymentState = getPaymentState(activeOrganization);
  const currentPlanName =
    getPlanByTier(activeOrganization?.planTier)?.name || "current";
  // Set when the backend says the plan is team-managed even though the org
  // we have doesn't look granted (e.g. it changed since we loaded it).
  const [grantBlockedMessage, setGrantBlockedMessage] = useState("");
  const isGranted =
    isAdminGrantedPlan(activeOrganization) || Boolean(grantBlockedMessage);
  // Basic has fewer team members; the backend 409s a downgrade over the
  // limit, so check first and let the owner choose who to remove.
  const {
    data: teamData,
    isLoading: isTeamLoading,
    refetch: refetchTeam
  } = useQuery({
    queryKey: ["team", activeOrganization?._id],
    queryFn: getTeam,
    enabled: Boolean(activeOrganization?._id && isDowngrade && !isGranted),
    refetchOnMount: "always",
    refetchOnWindowFocus: true
  });
  const activeAgentCount = (teamData?.data.team || []).filter(
    (member) => member.role === "agent" && member.status === "active"
  ).length;
  const seatCheck =
    isDowngrade && !isGranted && teamData
      ? getDowngradeSeatCheck(
          activeAgentCount,
          billingPlans.planFor("basic")?.limits.teamMembers,
          "Basic"
        )
      : { excess: 0, message: "" };
  const [downgradeBlockedMessage, setDowngradeBlockedMessage] = useState("");
  const seatMessage = seatCheck.message || downgradeBlockedMessage;
  // Contact limit: more contacts than Basic includes is a warning, not a
  // block (7 days to set some aside after the change).
  const { data: contactLimitData } = useQuery({
    queryKey: ["contact-limit", activeOrganization?._id],
    queryFn: getContactLimit,
    enabled: Boolean(activeOrganization?._id && isDowngrade && !isGranted)
  });
  const contactsNote =
    isDowngrade && !isGranted
      ? downgradeContactsNote(
          contactLimitData?.data.contactLimit.counted,
          billingPlans.planFor("basic")?.limits.broadcastContacts,
          "Basic"
        )
      : "";

  // What the upgrade costs today and after, before it's approved (K).
  const upgradePreview = useQuery({
    queryKey: ["plan-change-preview", activeOrganization?._id, paidPlan?.id],
    queryFn: () => previewPlanChange(paidPlan?.id as PaidPlanTier),
    enabled: Boolean(
      activeOrganization?._id && isOwner && isUpgrade && !isGranted
    ),
    refetchOnMount: "always",
    meta: { showToast: false }
  });
  const upgradePrice = describeUpgradePrice(upgradePreview.data?.data);

  // The invoice details are saved on their own (one line, or the form when
  // they're missing); paying waits for them.
  const invoiceDetails = useInvoiceDetails();
  const profile = invoiceDetails.profile;

  const startTrialMutation = useMutation({
    mutationFn: (tier: PaidPlanTier) => startFreeTrial({ tier }),
    meta: { showToast: false },
    onSuccess: (res) => {
      upsertOrganization(res.data.organization);
      toast.success(res.message || "Free trial started.");
      router.push({
        pathname: "/congratulations",
        query: { tier: res.data.trial?.tier || paidPlan?.id, trial: "1" }
      });
    },
    onError: (error) => {
      const message = getErrorMessage(error);
      if (message.toLowerCase().includes("already been used")) {
        markTrialUnavailable();
      }
      toast.error(message);
    }
  });

  const paidCheckoutMutation = useMutation({
    mutationFn: async (tier: PaidPlanTier) =>
      action?.kind === "change"
        ? changeSubscriptionPlan({ tier, ...periodQuery })
        : purchaseSubscription({ tier, ...periodQuery }),
    meta: { showToast: false },
    onSuccess: async (res, tier) => {
      const responseData = res.data as PaidCheckoutResponseData | undefined;
      const subscriptionId =
        responseData?.replacementSubscriptionId || responseData?.subscriptionId;
      const razorpayKey = responseData?.key;
      const startsAt = responseData?.startsAt ?? null;
      const effectiveAt = responseData?.effectiveAt ?? null;
      const outcome =
        action?.kind === "change"
          ? resolveChangePlanOutcome(responseData)
          : undefined;
      const changeKind = getChangeKind(
        outcome,
        responseData?.requestedPlanTier
      );
      const changeDetails =
        action?.kind === "change"
          ? {
              outcome,
              changeKind,
              changed: outcome === "upgraded",
              appliesImmediately: Boolean(responseData?.appliesImmediately),
              effectiveAt
            }
          : {};
      // A replacement that is already authorised only waits for its start
      // date; there is nothing to pay.
      const needsPayment =
        Boolean(subscriptionId && razorpayKey) &&
        !(
          outcome === "replacement_pending" &&
          !responseData?.requiresAuthorization
        );
      const callbackUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}/congratulations?tier=${tier}`
          : `/congratulations?tier=${tier}`;

      if (responseData?.organization) {
        upsertOrganization(responseData.organization);
      }

      if (!needsPayment || !subscriptionId || !razorpayKey) {
        const requestedName =
          getPlanByTier(responseData?.requestedPlanTier)?.name ||
          paidPlan?.name;
        const outcomeMessage = isTrialSubscribe
          ? `Your ${paidPlan?.name} plan${isNotMonthly ? `, paid ${PERIOD_WORD[period]},` : ""} is set up and starts on ${formatDate(
              startsAt ?? activeOrganization?.trialEndsAt
            )}.`
          : outcome === "period_change_scheduled" && res.message
            ? humanizeBillingMessage(res.message)
            : changeKind === "upgrade"
              ? outcome === "upgraded"
                ? `You're on Pro now. The difference for ${restOfPeriod} is charged with it.`
                : "Your upgrade to Pro is on its way. Pro starts as soon as the payment is confirmed."
              : changeKind && effectiveAt
                ? `Your plan changes to ${requestedName} on ${formatDate(
                    effectiveAt
                  )}. You keep ${currentPlanName} until then.`
                : res.message
                  ? humanizeBillingMessage(res.message)
                  : "Done. Your plan will update in a moment.";
        toast.success(outcomeMessage);

        if (typeof window !== "undefined") {
          window.localStorage.setItem(
            checkoutStorageKey,
            JSON.stringify({
              // The thank-you page only shows a checkout of this workspace.
              organizationId: activeOrganization?._id,
              tier,
              action: action?.kind,
              planName: paidPlan?.name,
              period,
              outcomeMessage,
              startsAt,
              ...changeDetails,
              wentThroughRazorpay: false,
              startedAt: new Date().toISOString()
            })
          );
        }

        router.push({
          pathname: "/congratulations",
          query: { tier, status: "completed" }
        });
        return;
      }

      if (typeof window !== "undefined") {
        const checkoutSnapshot = {
          organizationId: activeOrganization?._id,
          tier,
          action: action?.kind,
          planName: paidPlan?.name,
          period,
          callbackUrl,
          subscriptionId,
          startsAt,
          // The amount for a change is worked out by the payment provider,
          // so only a fresh subscribe records what was paid.
          ...(action?.kind === "subscribe"
            ? {
                baseAmount: totals?.baseAmount,
                gstAmount: totals?.gstAmount,
                totalAmount: totals?.totalAmount
              }
            : changeDetails),
          wentThroughRazorpay: true,
          startedAt: new Date().toISOString()
        };

        window.localStorage.setItem(
          checkoutStorageKey,
          JSON.stringify(checkoutSnapshot)
        );

        if (outcome === "replacement_requires_authorization") {
          const upfrontPaise = responseData?.upfrontAmountPaise;
          toast.info(
            responseData?.appliesImmediately && upfrontPaise
              ? `Pay ${formatCurrency(upfrontPaise / 100)} now for ${restOfPeriod} and Pro starts right away. Your autopay moves to Pro from ${formatDate(
                  effectiveAt
                )}.`
              : // Razorpay takes a refundable ₹5 to approve a new autopay.
                isPeriodChange && period === "yearly"
                ? `Approve your yearly plan with your card now (a refundable ₹5). It's charged from ${formatDate(effectiveAt)}, when this period ends.`
                : `Approve the new autopay now (a refundable ₹5). Your new plan is charged from ${formatDate(effectiveAt)}.`,
            { duration: 10000 }
          );
        }

        try {
          await loadRazorpayCheckout();

          if (!window.Razorpay) {
            throw new Error("The payment window couldn't open.");
          }

          const checkout = new window.Razorpay({
            key: razorpayKey,
            subscription_id: subscriptionId,
            name: "Whatching",
            description: isNotMonthly
              ? `${paidPlan?.name || "Whatching"} plan, paid ${PERIOD_WORD[period]}`
              : `${paidPlan?.name || "Whatching"} subscription`,
            // Yearly: cards only (see CARD_ONLY_CHECKOUT).
            ...checkoutOptionsFor(periodPrice),
            prefill: {
              name: user?.name || profile?.legalName,
              email: profile?.billingEmail || user?.email || "",
              contact: user?.phoneNumber || ""
            },
            notes: {
              organizationId: activeOrganization?._id || "",
              planTier: tier,
              ...(periodsOn ? { billingPeriod: period } : {})
            },
            theme: { color: "#0f8f4f" },
            handler: (checkoutResponse) => {
              window.localStorage.setItem(
                checkoutStorageKey,
                JSON.stringify({
                  ...checkoutSnapshot,
                  razorpayPaymentId: checkoutResponse.razorpay_payment_id,
                  razorpaySubscriptionId:
                    checkoutResponse.razorpay_subscription_id,
                  returnedAt: new Date().toISOString()
                })
              );
              router.push({
                pathname: "/congratulations",
                query: { tier, status: "submitted" }
              });
            },
            modal: {
              confirm_close: true,
              ondismiss: () => {
                toast.info(
                  "Payment window closed. Nothing changed; you can try again any time."
                );
              }
            }
          });

          checkout.open();
        } catch (error) {
          toast.error(getErrorMessage(error));
        }
      }
    },
    onError: (error) => {
      const message = getErrorMessage(error);
      const isConflict = (error as AxiosError).response?.status === 409;
      if (isConflict && /managed by the Whatching team/i.test(message)) {
        setGrantBlockedMessage(message);
      } else if (isDowngrade && isConflict) {
        setDowngradeBlockedMessage(message);
        refetchTeam();
      }
      toast.error(message);
    }
  });

  const isProceeding =
    startTrialMutation.isPending || paidCheckoutMutation.isPending;
  const needsInvoiceDetails =
    isPaidAction && !invoiceDetails.isLoading && !invoiceDetails.isComplete;
  const proceedDisabled =
    !paidPlan ||
    isCurrentActivePlan ||
    canceledWithAccess ||
    isGranted ||
    (isDowngrade && !isGranted && (isTeamLoading || seatCheck.excess > 0)) ||
    isProceeding ||
    (isPaidAction &&
      (invoiceDetails.isLoading || !invoiceDetails.isComplete)) ||
    (isPaidAction && !isDowngrade && !priceParts && !isUpgrade);
  const [isDowngradeConfirmOpen, setIsDowngradeConfirmOpen] = useState(false);

  const confirmDowngrade = () => {
    setIsDowngradeConfirmOpen(false);
    if (paidPlan) paidCheckoutMutation.mutate(paidPlan.id);
  };

  const handleProceed = () => {
    if (!paidPlan || isGranted) return;
    if (isTrialAction) {
      startTrialMutation.mutate(paidPlan.id);
      return;
    }
    if (!isPaidAction || !invoiceDetails.isComplete) return;
    if (isDowngrade) {
      setIsDowngradeConfirmOpen(true);
      return;
    }
    paidCheckoutMutation.mutate(paidPlan.id);
  };

  if (!isMembershipLoading && !isOwner) {
    return (
      <AppLayout>
        <OwnerOnlyNotice />
      </AppLayout>
    );
  }

  // Linked to Shopify: never a checkout here (Shopify App Store rule 1.2.1).
  if (isShopifyLinked(activeOrganization)) {
    const status = getPlanStatus(activeOrganization);
    return (
      <AppLayout>
        <div className="mx-auto max-w-xl rounded-lg border bg-white p-6 shadow-xs">
          <h1 className="font-heading text-2xl font-semibold">
            Plans are chosen in Shopify
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            This workspace is linked to Shopify, so plans and add-ons are bought
            in the Whatching app inside Shopify.
          </p>
          {status.action?.kind === "external" && (
            <Button asChild className="mt-5">
              <a href={status.action.href} target="_blank" rel="noreferrer">
                {status.action.label}
                <ExternalLink className="size-4" />
              </a>
            </Button>
          )}
        </div>
      </AppLayout>
    );
  }

  if (isDecidingTrial) {
    return (
      <AppLayout>
        <div
          className="mx-auto max-w-xl space-y-4"
          aria-busy="true"
          aria-label="Loading checkout"
        >
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-8 w-72" />
          <Skeleton className="h-44 rounded-lg" />
          <Skeleton className="h-10 w-40" />
        </div>
      </AppLayout>
    );
  }

  if (!plan || !paidPlan) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-xl rounded-lg border bg-white p-6 shadow-xs">
          <h1 className="font-heading text-2xl font-semibold">
            Choose Basic or Pro
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Enterprise is set up with the Whatching team.
          </p>
          <Button asChild className="mt-5">
            <Link href="/plans">Back to plans</Link>
          </Button>
        </div>
      </AppLayout>
    );
  }

  // What's paid today and after, per kind of checkout.
  const title = isTrialAction
    ? `Try ${paidPlan.name} free for 7 days`
    : isPeriodChange
      ? activeOrganization?.planTier === paidPlan.id
        ? `Switch to paying ${PERIOD_WORD[period]}`
        : `Move to ${paidPlan.name}, paid ${PERIOD_WORD[period]}`
      : isUpgrade
        ? `Upgrade to ${paidPlan.name}`
        : isDowngrade
          ? `Move to ${paidPlan.name}`
          : paymentState === "grace" &&
              activeOrganization?.planTier === paidPlan.id
            ? `Pay for ${paidPlan.name} again`
            : `Subscribe to ${paidPlan.name}${isNotMonthly ? `, paid ${PERIOD_WORD[period]}` : ""}`;
  const lines: Array<{ label: string; value: string; hint?: string }> =
    isTrialAction
      ? [
          { label: "Today", value: "Nothing to pay. No card needed." },
          {
            label: "After 7 days",
            value: "The trial ends. Nothing is charged unless you subscribe."
          }
        ]
      : isPeriodChange
        ? [
            {
              label: "Today",
              // Razorpay can't change most plans in place (UPI, bank
              // autopay, Indian cards): a new autopay is approved instead.
              value:
                period === "yearly"
                  ? "Approve with your card (a refundable ₹5)."
                  : "Approve the new autopay (a refundable ₹5)."
            },
            {
              label: `From ${nextRenewal || "your next renewal"}`,
              value: recurring,
              hint: gstHint
                ? `${gstHint}. You keep your current plan until then.`
                : "You keep your current plan until then."
            }
          ]
        : isUpgrade
          ? [
              {
                label: "Today",
                value: upgradePrice
                  ? upgradePrice.todayText || "Nothing extra"
                  : upgradePreview.isLoading
                    ? "Working it out…"
                    : `The difference for ${restOfPeriod}.`
              },
              {
                label: `From ${
                  upgradePrice?.renewalAt
                    ? formatDate(upgradePrice.renewalAt)
                    : nextRenewal || "your next renewal"
                }`,
                value: upgradePrice?.renewalText || recurring,
                hint: gstHint
              }
            ]
          : isDowngrade
            ? [
                {
                  label: "Today",
                  value: "Approve the new autopay (a refundable ₹5)."
                },
                {
                  label: `From ${nextRenewal || "your next renewal"}`,
                  value: recurring,
                  hint: `You keep ${currentPlanName} until then.`
                }
              ]
            : isTrialSubscribe
              ? [
                  // Approving an autopay that starts later takes a refundable ₹5.
                  {
                    label: "Today",
                    value: "A refundable ₹5 to approve the autopay."
                  },
                  {
                    label: `From ${trialEndDate}`,
                    value: recurring,
                    hint: gstHint
                  }
                ]
              : [
                  { label: "Today", value: monthlyTotal, hint: gstHint },
                  {
                    label: "Then",
                    value: `${recurring} on the same date. Cancel any time.`
                  }
                ];
  const buttonLabel = isProceeding
    ? "Processing"
    : isGranted
      ? "Managed by Whatching"
      : isTrialAction
        ? "Start free trial"
        : isPeriodChange || isDowngrade
          ? "Continue to approve"
          : isUpgrade
            ? upgradePrice?.todayText
              ? `Upgrade and pay ${upgradePrice.todayText}`
              : `Upgrade to ${paidPlan.name}`
            : isTrialSubscribe
              ? `Set up ${paidPlan.name}`
              : monthlyTotal
                ? `Pay ${monthlyTotal}`
                : "Continue";
  const blockedNote = isGranted
    ? grantBlockedMessage ||
      `Your plan is free from Whatching until ${formatDate(
        getFreePlan(activeOrganization)?.until ||
          activeOrganization?.subscriptionCurrentPeriodEnd
      )}. Contact us to change it.`
    : canceledWithAccess
      ? `Your plan is cancelled and works until ${formatDate(
          activeOrganization?.subscriptionCurrentPeriodEnd
        )}. Keep it from Plan & billing, or choose a new plan after that date.`
      : isCurrentActivePlan && paymentState === "ok"
        ? "This is already your plan."
        : "";

  return (
    <AppLayout>
      <div className="mx-auto max-w-xl space-y-4">
        <Link
          href="/plans"
          className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back to plans
        </Link>
        <h1 className="font-heading text-2xl font-semibold sm:text-3xl">
          {title}
        </h1>
        {trialUnavailableNote && (
          <p className="text-sm text-muted-foreground">
            {trialUnavailableNote}
          </p>
        )}

        <section className="rounded-lg border bg-white p-4 shadow-xs sm:p-5">
          {billingPlans.isLoading && !isTrialAction ? (
            <div className="space-y-2">
              <Skeleton className="h-6" />
              <Skeleton className="h-6" />
            </div>
          ) : (
            <dl className="divide-y">
              {lines.map((line) => (
                <div
                  key={line.label}
                  className="flex flex-col gap-0.5 py-2 first:pt-0 last:pb-0 sm:flex-row sm:justify-between sm:gap-4"
                >
                  <dt className="text-sm text-muted-foreground">
                    {line.label}
                  </dt>
                  <dd className="text-sm sm:text-right">
                    <span className="font-medium">{line.value}</span>
                    {line.hint && (
                      <span className="block text-xs text-muted-foreground">
                        {line.hint}
                      </span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {isUpgrade && upgradePrice && (
            <p className="mt-3 border-t pt-3 text-sm">
              {upgradePrice.sentence}
            </p>
          )}
          {isUpgrade && period === "yearly" ? (
            <p className="mt-3 text-xs text-muted-foreground">
              {upgradePrice
                ? "You'll approve Pro with your card when you pay."
                : "You'll approve Pro with your card and see today's amount before you pay."}
            </p>
          ) : isUpgrade ? (
            <p className="mt-3 text-xs text-muted-foreground">
              {!upgradePrice
                ? "You'll approve a new autopay for Pro and see today's amount before you pay."
                : upgradePrice.todayText
                  ? "With an Indian card, you'll approve a new autopay for Pro as you pay."
                  : "With an Indian card, you'll approve a new autopay for Pro (a refundable ₹5)."}
            </p>
          ) : null}
          {period === "yearly" && !isTrialAction && (
            <p className="mt-3 text-xs text-muted-foreground">
              {YEARLY_BY_CARD}
            </p>
          )}
          {paymentState === "grace" && (
            <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
              Your {currentPlanName} plan keeps working
              {activeOrganization?.paymentGraceUntil
                ? ` until ${formatDate(activeOrganization.paymentGraceUntil)}`
                : ""}{" "}
              while you pay again. The new method replaces the one that failed.
            </p>
          )}
        </section>

        {isPaidAction && !isGranted && (
          <section className="rounded-lg border bg-white p-4 shadow-xs sm:p-5">
            {invoiceDetails.isLoading ? (
              <Skeleton className="h-5 w-64" />
            ) : needsInvoiceDetails ? (
              <>
                <h2 className="font-medium">Invoice details</h2>
                <p className="mt-1 mb-4 text-sm text-muted-foreground">
                  These go on your GST invoices. GSTIN is optional.
                </p>
                <BillingProfileForm saveLabel="Save invoice details" />
              </>
            ) : (
              <InvoiceDetailsLine />
            )}
          </section>
        )}

        {blockedNote && (
          <p className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600" />
            {blockedNote}
          </p>
        )}

        {contactsNote && (
          <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <p>{contactsNote}</p>
          </div>
        )}
        {isDowngrade && !isGranted && seatMessage && (
          <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <div>
              <p>{seatMessage}</p>
              <Link
                href="/settings/agents"
                className="mt-1 inline-block font-medium text-primary hover:underline"
              >
                Manage team
              </Link>
            </div>
          </div>
        )}

        <Button
          size="lg"
          className="w-full"
          disabled={proceedDisabled}
          onClick={handleProceed}
        >
          {isProceeding && <Loader2 className="size-4 animate-spin" />}
          {buttonLabel}
        </Button>
        {needsInvoiceDetails && (
          <p className="text-center text-xs text-muted-foreground">
            Save your invoice details to continue.
          </p>
        )}
        {isPaidAction && !proceedDisabled && (
          <p className="text-center text-xs text-muted-foreground">
            A secure payment window opens to finish.
          </p>
        )}

        <AlertDialog
          open={isDowngradeConfirmOpen}
          onOpenChange={setIsDowngradeConfirmOpen}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Move to {paidPlan.name}?</AlertDialogTitle>
              <AlertDialogDescription>
                {paidPlan.name} starts{" "}
                {nextRenewal
                  ? `on ${nextRenewal}`
                  : "when this billing month ends"}
                . You keep Pro until then. After that, anything over{" "}
                {paidPlan.name}&apos;s limits (extra team members or WhatsApp
                numbers) may stop working.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep Pro</AlertDialogCancel>
              <AlertDialogAction onClick={confirmDowngrade}>
                Move to {paidPlan.name}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AppLayout>
  );
}
