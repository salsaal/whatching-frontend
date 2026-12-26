"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { Download, ExternalLink, Mail } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { getDashboardAnalytics } from "@/client-api/functions/analytics";
import {
  cancelSubscription,
  downloadInvoicePdf,
  getBillingHistory,
  getBillingSummary,
  listInvoices,
  retryInvoice,
  syncBillingSubscription
} from "@/client-api/functions/organizations";
import type {
  Invoice,
  UpcomingPayment
} from "@/client-api/types/organizations.type";
import { ApproveByCardButton } from "@/components/billing/ApproveByCardButton";
import { InvoiceDetailsLine } from "@/components/billing/InvoiceDetails";
import { OwnerOnlyNotice } from "@/components/billing/OwnerOnlyNotice";
import { AddOnsToRestore } from "@/components/billing/AddOnsToRestore";
import { ContactPacksRow } from "@/components/billing/ContactPacks";
import { StoreAddonCard } from "@/components/billing/StoreAddonCard";
import { SettingsBackLink } from "@/components/settings/SettingsBackLink";
import { QueryErrorState } from "@/components/shared/QueryErrorState";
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
import { useContactPackOffer } from "@/hooks/useContactPacks";
import { usePlanActions } from "@/hooks/usePlanActions";
import AppLayout from "@/layouts/AppLayout";
import {
  formatDate,
  formatPaise,
  getPendingReplacement,
  humanizeBillingMessage,
  isAdminGrantedPlan
} from "@/lib/billing";
import {
  paidPeriodText,
  periodOf,
  planPeriod,
  waitingPeriodOf
} from "@/lib/billingPeriods";
import {
  mergePayments,
  PAYMENT_STATUS_TEXT,
  type PaymentRow
} from "@/lib/billingPayments";
import { formatCount } from "@/lib/displayFormat";
import {
  getBillingHeadline,
  getPlanStatus,
  type BillingHeadline,
  type PlanStatus
} from "@/lib/planStatus";
import { isShopifyBilled, isShopifyLinked } from "@/lib/shopifyBilling";
import { cn, formatTokenCount } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

const errorText = (error: unknown, fallback: string) =>
  humanizeBillingMessage(
    (error as AxiosError<{ message?: string }>).response?.data?.message ||
      fallback
  );

function Section({
  title,
  children,
  className
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-lg border bg-white p-4 shadow-xs sm:p-5",
        className
      )}
    >
      <h2 className="text-sm font-semibold text-muted-foreground">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

const HEADLINE_CLASS: Record<PlanStatus["tone"], string> = {
  neutral: "text-foreground",
  amber: "text-amber-800",
  red: "text-red-700"
};

const TONE_CLASS: Record<PlanStatus["tone"], string> = {
  neutral: "text-muted-foreground",
  amber: "rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-950",
  red: "rounded-md border border-red-200 bg-red-50 p-3 text-red-950"
};

/** "₹2,499 + ₹449.82 GST", or "Pro plan ₹4,718.82 + Store add-on ₹499". */
const usePaymentHint = (payment?: UpcomingPayment | null) => {
  const { plans } = useBillingPlans();
  if (!payment) return null;
  if (payment.items.length > 1) {
    return payment.items
      .map((item) => `${item.label} ${formatPaise(item.amountPaise)}`)
      .join(" + ");
  }
  const item = payment.items[0];
  if (item?.kind !== "plan") return null;
  const plan = plans.find((candidate) =>
    item.label.toLowerCase().startsWith(candidate.name.toLowerCase())
  );
  // Whichever period this amount is ("Pro plan, yearly" is the yearly one).
  const price = [planPeriod(plan, "monthly"), ...(plan?.periods || [])].find(
    (option) => option && option.chargePaise === item.amountPaise
  );
  return price
    ? `${formatPaise(price.pricePaise)} + ${formatPaise(price.chargePaise - price.pricePaise)} GST`
    : null;
};

function YourPlan({
  plan,
  status,
  paidPeriod,
  next,
  isSummaryLoading,
  onResume,
  onKeepCurrent,
  isBusy
}: {
  plan: PlanStatus;
  /** The one status line and the next step (L). */
  status: BillingHeadline;
  /** "paid yearly" next to the name; null for monthly. */
  paidPeriod: string | null;
  next: UpcomingPayment | null;
  isSummaryLoading: boolean;
  onResume: () => void;
  onKeepCurrent: (tier: "basic" | "pro") => void;
  isBusy: boolean;
}) {
  const hint = usePaymentHint(next);
  const action = status.action !== undefined ? status.action : plan.action;
  const button = (() => {
    if (!action) return null;
    if (action.kind === "link") {
      return (
        <Button asChild size="sm" className="shrink-0">
          <Link href={action.href}>{action.label}</Link>
        </Button>
      );
    }
    if (action.kind === "external") {
      return (
        <Button asChild size="sm" className="shrink-0">
          <a href={action.href} target="_blank" rel="noreferrer">
            {action.label}
            <ExternalLink className="size-4" />
          </a>
        </Button>
      );
    }
    if (action.kind === "approve_card") {
      return <ApproveByCardButton action={action} className="shrink-0" />;
    }
    return (
      <Button
        size="sm"
        className="shrink-0"
        isLoading={isBusy}
        disabled={isBusy}
        onClick={() =>
          action.kind === "resume" ? onResume() : onKeepCurrent(action.tier)
        }
      >
        {action.label}
      </Button>
    );
  })();
  // The headline already says "Free trial" or "Free … from Whatching".
  const tagInHeadline =
    status.headline && ["trial", "trial_subscribed", "free"].includes(plan.key);
  const label = [
    plan.planName,
    !tagInHeadline && plan.tag,
    paidPeriod && `${paidPeriod.charAt(0).toUpperCase()}${paidPeriod.slice(1)}`
  ]
    .filter(Boolean)
    .join(" · ");
  const paymentLine = isSummaryLoading ? (
    <Skeleton className="mt-2 h-5 w-48" />
  ) : next ? (
    <p className="mt-1 text-sm">
      <span className="font-medium">
        {next.totalPaise !== null
          ? `${formatPaise(next.totalPaise)} on ${formatDate(next.date)}`
          : `Next payment on ${formatDate(next.date)}`}
      </span>
      {hint && <span className="text-muted-foreground"> ({hint})</span>}
    </p>
  ) : null;

  // Older answers without billingState: the plan's name, then its note.
  if (!status.headline) {
    const buttonByName = !plan.note;
    return (
      <Section title="Your plan">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-heading text-2xl font-semibold">{label}</p>
            {paymentLine}
          </div>
          {buttonByName && button}
        </div>
        {plan.note && (
          <div
            className={cn(
              "mt-3 flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between",
              TONE_CLASS[plan.tone]
            )}
          >
            <p>{plan.note}</p>
            {button}
          </div>
        )}
        <YourPlanFooter plan={plan} action={action} />
      </Section>
    );
  }

  // One status line at the top, then the next step with its button.
  const boxed = status.nextStep && status.nextStepTone !== "neutral";
  return (
    <Section title="Your plan">
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <div className="mt-1 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p
            className={cn(
              "font-heading text-xl font-semibold",
              HEADLINE_CLASS[status.headlineTone]
            )}
          >
            {status.headline}
          </p>
          {paymentLine}
          {status.nextStep && !boxed && (
            <p className="mt-1 text-sm text-muted-foreground">
              {status.nextStep}
            </p>
          )}
        </div>
        {!boxed && button}
      </div>
      {boxed && (
        <div
          className={cn(
            "mt-3 flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between",
            TONE_CLASS[status.nextStepTone]
          )}
        >
          <p>{status.nextStep}</p>
          {button}
        </div>
      )}
      <YourPlanFooter plan={plan} action={action} />
    </Section>
  );
}

function YourPlanFooter({
  plan,
  action
}: {
  plan: PlanStatus;
  action: PlanStatus["action"];
}) {
  return (
    <>
      {plan.canChangePlan &&
        !(action?.kind === "link" && action.href === "/plans") && (
          <Link
            href="/plans"
            className="mt-3 inline-block text-sm font-medium text-primary hover:underline"
          >
            Compare plans
          </Link>
        )}
      <ContactPacksRow className="mt-4 border-t pt-4" />
    </>
  );
}

function WhatYouPay({ payments }: { payments: UpcomingPayment[] }) {
  return (
    <div className="divide-y">
      {payments.map((payment) => (
        <div key={payment.date} className="py-2 first:pt-0 last:pb-0">
          {payment.items.map((item) => (
            <div
              key={item.label}
              className="flex items-baseline justify-between gap-3 py-1 text-sm"
            >
              <span>
                {item.label}
                {payment.items.length === 1 && (
                  <span className="text-muted-foreground">
                    {" "}
                    · next {formatDate(payment.date)}
                  </span>
                )}
                {item.kind === "store_addon" && (
                  <span className="ml-2">
                    <StoreAddonCard cancelOnly />
                  </span>
                )}
              </span>
              <span className="shrink-0 tabular-nums">
                {item.amountPaise !== null
                  ? formatPaise(item.amountPaise)
                  : "—"}
              </span>
            </div>
          ))}
          {payment.items.length > 1 && (
            <div className="flex items-baseline justify-between gap-3 border-t py-1 text-sm font-medium">
              <span>Together on {formatDate(payment.date)}</span>
              <span className="shrink-0 tabular-nums">
                {payment.totalPaise !== null
                  ? formatPaise(payment.totalPaise)
                  : "—"}
              </span>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function UsageRow({
  label,
  value,
  extra
}: {
  label: string;
  value: string;
  extra?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-1.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right">
        {value}
        {extra}
      </span>
    </div>
  );
}

const ofLimit = (used: number, limit: number | null, unit = "") =>
  limit === null
    ? `${formatCount(used)}${unit} · no limit`
    : `${formatCount(used)} of ${formatCount(limit)}${unit}`;

function WhatsIncluded() {
  const organizationId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  const { data, isLoading, isError } = useQuery({
    queryKey: ["billing-usage", organizationId],
    queryFn: () => getDashboardAnalytics({ range: "7d" }),
    enabled: Boolean(organizationId)
  });
  const usage = data?.data.dashboard.planUsage;

  if (isLoading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-5" />
        <Skeleton className="h-5" />
        <Skeleton className="h-5" />
      </div>
    );
  }
  if (isError || !usage) {
    return (
      <p className="text-sm text-muted-foreground">
        Usage couldn&apos;t be loaded right now.
      </p>
    );
  }
  return (
    <div className="divide-y">
      {/* Contact limit (9 Dec): the counted contacts; set-aside ones don't count. */}
      <UsageRow
        label="Sending list"
        value={`${ofLimit(usage.contacts.used, usage.contacts.limit, " contacts")}${
          usage.contacts.setAside
            ? ` · ${formatCount(usage.contacts.setAside)} set aside`
            : ""
        }`}
      />
      <UsageRow
        label="Team members"
        value={`${ofLimit(usage.agents.used, usage.agents.limit)}, plus you`}
      />
      <UsageRow
        label="WhatsApp numbers"
        value={ofLimit(
          usage.whatsappPhoneNumbers.used,
          usage.whatsappPhoneNumbers.limit
        )}
      />
      <UsageRow
        label="AI tokens"
        value={
          usage.aiTokens.limit === null
            ? `${formatTokenCount(usage.aiTokens.used)} · no limit`
            : `${formatTokenCount(usage.aiTokens.used)} of ${formatTokenCount(usage.aiTokens.limit)}`
        }
        extra={
          <>
            {usage.aiTokens.resetsAt && (
              <span className="text-muted-foreground">
                {" "}
                · resets {formatDate(usage.aiTokens.resetsAt)}
              </span>
            )}{" "}
            <Link
              href="/bot/ai#usage"
              className="font-medium whitespace-nowrap text-primary hover:underline"
            >
              Buy more
            </Link>
          </>
        }
      />
      <UsageRow
        label="Instagram"
        value={usage.features.instagramIntegration ? "Included" : "On Pro"}
      />
    </div>
  );
}

function PaymentsAndInvoices({ shopifyBilled }: { shopifyBilled: boolean }) {
  const organizationId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  const [showAll, setShowAll] = useState(false);
  const history = useQuery({
    queryKey: ["billing-history", organizationId],
    queryFn: () => getBillingHistory(),
    enabled: Boolean(organizationId),
    refetchOnMount: "always"
  });
  const invoices = useQuery({
    queryKey: ["invoices", organizationId],
    queryFn: () => listInvoices(),
    enabled: Boolean(organizationId),
    refetchOnMount: "always"
  });

  const { mutate: download, isPending: isDownloading } = useMutation({
    mutationFn: (invoice: Invoice) => downloadInvoicePdf(invoice._id),
    meta: { showToast: false },
    onSuccess: (blob, invoice) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${invoice.invoiceNumber}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    },
    onError: () => toast.error("The invoice couldn't be downloaded.")
  });
  const { mutate: emailAgain, isPending: isEmailing } = useMutation({
    mutationFn: (invoice: Invoice) => retryInvoice(invoice._id),
    meta: { showToast: false },
    onSuccess: () => {
      toast.success("We'll email the invoice again.");
      invoices.refetch();
    },
    onError: (error) =>
      toast.error(errorText(error, "The invoice couldn't be emailed."))
  });

  if (history.isLoading || invoices.isLoading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
      </div>
    );
  }
  if (history.isError && invoices.isError) {
    return <QueryErrorState message="Payments couldn't be loaded." />;
  }

  const rows = mergePayments(
    history.data?.data.transactions || [],
    invoices.data?.data.invoices || []
  );
  const shown = showAll ? rows : rows.slice(0, 6);

  return (
    <div>
      {rows.length ? (
        <ul className="divide-y">
          {shown.map((row: PaymentRow) => (
            <li
              key={row.id}
              className="flex items-start justify-between gap-3 py-2 text-sm"
            >
              <div className="min-w-0">
                <p className="break-words">{row.label}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDate(row.date)}
                  {row.invoice ? ` · ${row.invoice.invoiceNumber}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-0.5">
                <span className="font-medium tabular-nums">
                  {formatPaise(Math.round(row.amount * 100))}
                </span>
                <span
                  className={cn(
                    "text-xs",
                    row.status === "failed"
                      ? "text-destructive"
                      : "text-muted-foreground"
                  )}
                >
                  {PAYMENT_STATUS_TEXT[row.status]}
                </span>
                {row.invoice && (
                  <span className="flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      className="inline-flex cursor-pointer items-center gap-1 font-medium text-primary hover:underline disabled:opacity-60"
                      disabled={isDownloading}
                      onClick={() => download(row.invoice as Invoice)}
                    >
                      <Download className="size-3.5" />
                      PDF
                    </button>
                    {row.invoice.status === "failed" && (
                      <button
                        type="button"
                        className="inline-flex cursor-pointer items-center gap-1 font-medium text-primary hover:underline disabled:opacity-60"
                        disabled={isEmailing}
                        onClick={() => emailAgain(row.invoice as Invoice)}
                      >
                        <Mail className="size-3.5" />
                        Email again
                      </button>
                    )}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No payments yet.</p>
      )}
      {rows.length > shown.length && (
        <button
          type="button"
          className="mt-2 cursor-pointer text-sm font-medium text-primary hover:underline"
          onClick={() => setShowAll(true)}
        >
          Show all {formatCount(rows.length)}
        </button>
      )}
      {shopifyBilled && (
        <p className="mt-2 text-sm text-muted-foreground">
          What Shopify charges is on your Shopify bill.
        </p>
      )}
      {!shopifyBilled && <InvoiceDetailsLine className="mt-4 border-t pt-3" />}
    </div>
  );
}

export default function PlanAndBillingPage() {
  const queryClient = useQueryClient();
  const organization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const upsertOrganization = useOrganizationStore(
    (state) => state.upsertOrganization
  );
  const { isOwner, isLoading: isMembershipLoading } = useCurrentMembership();
  const [confirm, setConfirm] = useState<"cancel" | null>(null);
  const organizationId = organization?._id;

  const summary = useQuery({
    queryKey: ["billing-summary", organizationId],
    queryFn: () => getBillingSummary(),
    enabled: Boolean(organizationId) && isOwner,
    refetchOnMount: "always"
  });
  const payments = summary.data?.data.upcoming.payments || [];
  const next = summary.data?.data.upcoming.next || null;

  const refresh = () => {
    queryClient.invalidateQueries({
      queryKey: ["organization", organizationId]
    });
    queryClient.invalidateQueries({ queryKey: ["billing-summary"] });
    // Cancelling stops the Store add-on and contact packs too.
    queryClient.invalidateQueries({ queryKey: ["store-addon-offer"] });
    queryClient.invalidateQueries({ queryKey: ["contact-pack-offer"] });
    queryClient.invalidateQueries({ queryKey: ["billing-history"] });
    queryClient.invalidateQueries({ queryKey: ["invoices"] });
  };
  const contactPackOffer = useContactPackOffer({
    enabled: Boolean(organizationId) && !isShopifyLinked(organization)
  });

  // The status is checked when the page opens, so there's no Refresh
  // button: only for a workspace with a subscription to check.
  const hasSubscription = Boolean(
    organization?.razorpaySubscriptionId ||
      organization?.pendingRazorpaySubscriptionId
  );
  const syncedFor = useRef<string | null>(null);
  const { mutate: sync } = useMutation({
    mutationFn: () => syncBillingSubscription(),
    meta: { showToast: false },
    onSuccess: (res) => {
      upsertOrganization(res.data.organization);
      queryClient.invalidateQueries({ queryKey: ["billing-summary"] });
    }
  });
  useEffect(() => {
    if (!isOwner || !organizationId || !hasSubscription) return;
    if (isShopifyLinked(organization)) return;
    if (syncedFor.current === organizationId) return;
    syncedFor.current = organizationId;
    sync();
  }, [hasSubscription, isOwner, organization, organizationId, sync]);

  const planActions = usePlanActions();

  const { mutate: cancel, isPending: isCancelling } = useMutation({
    mutationFn: () => cancelSubscription(),
    meta: { showToast: false },
    onSuccess: (res) => {
      if (res.data?.organization) upsertOrganization(res.data.organization);
      toast.success(humanizeBillingMessage(res.message));
      refresh();
    },
    onError: (error) =>
      toast.error(errorText(error, "That didn't work. Please try again."))
  });

  if (!isMembershipLoading && !isOwner) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-3xl space-y-6">
          <SettingsBackLink />
          <OwnerOnlyNotice />
        </div>
      </AppLayout>
    );
  }

  const plan = getPlanStatus(organization);
  const linked = isShopifyLinked(organization);
  // A paid add-on is a line in "What you pay"; its row would repeat it.
  const addonInPayments = payments.some((payment) =>
    payment.items.some((item) => item.kind === "store_addon")
  );
  const shopifyBilled = isShopifyBilled(organization);
  const hasPlan = !["no_plan", "ended", "free_ended"].includes(plan.key);
  const pending = getPendingReplacement(organization);

  // The quiet link at the bottom: end the trial, cancel the plan, or cancel
  // a plan change still waiting for approval (the backend cancels that
  // first). Not for a free plan, Shopify, or a change already approved.
  const isTrialing = organization?.subscriptionStatus === "trialing";
  const trialOnly =
    isTrialing &&
    !organization?.razorpaySubscriptionId &&
    !organization?.pendingRazorpaySubscriptionCheckoutUrl;
  const canCancel =
    hasPlan &&
    !linked &&
    !isAdminGrantedPlan(organization) &&
    plan.key !== "cancelled" &&
    plan.key !== "enterprise" &&
    !pending?.approved &&
    (Boolean(organization?.razorpaySubscriptionId) ||
      Boolean(pending?.checkoutUrl) ||
      isTrialing);
  const cancelKind: "trial" | "change" | "plan" = trialOnly
    ? "trial"
    : pending && !pending.approved
      ? "change"
      : "plan";
  // What else stops with the plan: only what this workspace has.
  const renews = (kind: "store_addon" | "contact_packs") =>
    payments.some((payment) =>
      payment.items.some((item) => item.kind === kind)
    );
  const addon = organization?.storeAccess?.addon;
  const hasStoreAddon =
    renews("store_addon") ||
    (addon?.source === "razorpay" &&
      ["authenticated", "active", "past_due"].includes(addon.status));
  const hasContactPacks =
    renews("contact_packs") || (contactPackOffer.data?.data.renewing ?? 0) > 0;
  const alsoStops = [
    hasStoreAddon ? "the Store add-on" : "",
    hasContactPacks ? "your contact packs" : ""
  ].filter(Boolean);
  const alsoStopsText = alsoStops.length
    ? ` ${alsoStops.join(" and ").replace(/^./, (first) => first.toUpperCase())} ${hasContactPacks ? "stop" : "stops"} then too.`
    : "";
  const cancelText = {
    trial: {
      link: "End trial",
      title: "End your free trial now?",
      body: "Paid features stop right away, not when the trial ends. You can subscribe any time.",
      confirm: "End trial",
      keep: "Keep the trial"
    },
    change: {
      link: "Cancel the plan change",
      title: "Cancel the plan change?",
      body: `This cancels the change to ${pending?.tier === "basic" ? "Basic" : "Pro"} only. Your ${plan.planName} plan carries on as it is.`,
      confirm: "Cancel the change",
      keep: "Keep the change"
    },
    plan: {
      link: "Cancel plan",
      title: `Cancel ${plan.planName}?`,
      body: `${plan.planName} keeps working until ${formatDate(organization?.subscriptionCurrentPeriodEnd)}, then stops.${alsoStopsText} You can keep it any time before then.`,
      confirm: "Cancel plan",
      keep: `Keep ${plan.planName}`
    }
  }[cancelKind];

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-4">
        <SettingsBackLink />
        <h1 className="font-heading text-2xl font-semibold sm:text-3xl">
          Plan &amp; billing
        </h1>

        <YourPlan
          plan={plan}
          status={getBillingHeadline(organization, plan)}
          paidPeriod={hasPlan && !linked ? paidPeriodText(organization) : null}
          next={next}
          isSummaryLoading={summary.isLoading}
          onResume={planActions.resume}
          onKeepCurrent={planActions.keepCurrent}
          isBusy={planActions.isBusy}
        />

        <AddOnsToRestore />

        {summary.isError && hasPlan && (
          <Section title="What you pay">
            <p className="text-sm text-destructive">
              What you pay couldn&apos;t be loaded.{" "}
              <button
                type="button"
                className="cursor-pointer font-medium text-primary hover:underline disabled:opacity-60"
                disabled={summary.isFetching}
                onClick={() => summary.refetch()}
              >
                Try again
              </button>
            </p>
          </Section>
        )}

        {(payments.length > 0 || (hasPlan && !linked && !addonInPayments)) && (
          <Section
            title={
              !payments.length
                ? "Add-ons"
                : periodOf(organization) === "monthly" &&
                    !waitingPeriodOf(organization)
                  ? "What you pay each month"
                  : "What you pay"
            }
          >
            {payments.length > 0 && <WhatYouPay payments={payments} />}
            {hasPlan && !linked && !addonInPayments && (
              <div className={cn(payments.length > 0 && "mt-3 border-t pt-3")}>
                <StoreAddonCard />
              </div>
            )}
          </Section>
        )}

        {hasPlan && (
          <Section title="What's included">
            <WhatsIncluded />
          </Section>
        )}

        <Section title="Payments and invoices">
          <PaymentsAndInvoices shopifyBilled={shopifyBilled} />
        </Section>

        <p className="text-sm text-muted-foreground">
          WhatsApp (Meta) charges for messages separately from your Whatching
          plan; see{" "}
          <Link
            href="/analytics"
            className="font-medium text-primary hover:underline"
          >
            Analytics
          </Link>
          .
        </p>

        {canCancel && (
          <button
            type="button"
            className="cursor-pointer text-sm text-muted-foreground hover:text-destructive hover:underline"
            onClick={() => setConfirm("cancel")}
          >
            {cancelText.link}
          </button>
        )}
      </div>

      <AlertDialog
        open={confirm === "cancel"}
        onOpenChange={(open) => !open && setConfirm(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{cancelText.title}</AlertDialogTitle>
            <AlertDialogDescription>{cancelText.body}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{cancelText.keep}</AlertDialogCancel>
            <AlertDialogAction
              disabled={isCancelling}
              onClick={() => cancel()}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {cancelText.confirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}
