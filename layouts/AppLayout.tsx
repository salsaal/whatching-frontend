import { AlertCircle, Menu, Plug, X, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  getIntegrationStatus,
  getMyOrganizations,
  getOrganization
} from "@/client-api/functions/organizations";
import { UserAvatar, UserMenu } from "@/components/account/UserMenu";
import { AppSidebar } from "@/components/app/AppSidebar";
import { breadcrumbFor, isFullWidthPage } from "@/components/app/navigation";
import { WorkspacePausedNotice } from "@/components/app/WorkspacePausedNotice";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { useBookingLiveUpdates } from "@/hooks/useBookingLiveUpdates";
import { ContactPacksDialog } from "@/components/billing/ContactPacks";
import { PaymentFailedNotice } from "@/components/billing/PaymentFailedNotice";
import { useContactLimit } from "@/components/contacts/MakeRoom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  isSubscriptionCanceledWithAccess,
  formatDate,
  getDaysUntil,
  getComplimentaryNotice,
  getPaymentState
} from "@/lib/billing";
import { AppBannerKind, pickAppBanner } from "@/lib/appBanner";
import { contactLimitBanner, MAKE_ROOM_HREF } from "@/lib/contactLimit";
import { addContactsLabel } from "@/lib/contactPacks";
import {
  FREE_TRIAL_BUTTON,
  FREE_TRIAL_HREF,
  FREE_TRIAL_TEXT
} from "@/lib/freeTrial";
import { getTrialEndingNotice, planMenuLabel } from "@/lib/planStatus";
import { isShopifyLinked } from "@/lib/shopifyBilling";
import { toggleSidebar, useSidebarCollapsed } from "@/lib/sidebarState";
import { cn } from "@/lib/utils";
import { isWorkspacePaused } from "@/lib/workspacePause";
import { useContactPacksPicker } from "@/hooks/useContactPacks";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { useBillingPlans } from "@/hooks/useBillingPlans";
import { useFreeTrialOffer } from "@/hooks/useFreeTrialOffer";
import { usePlanPrompt } from "@/hooks/usePlanPrompt";
import { useStore } from "@/hooks/useStore";
import { useWorkspaceFromLink } from "@/hooks/useWorkspaceFromLink";
import { OtherAccountNotice } from "@/components/account/OtherAccountNotice";
import { useAuthStore } from "@/stores/authStore";
import { useOrganizationStore } from "@/stores/organizationStore";
import { AppMenuProvider } from "@/layouts/AppMenuContext";
import {
  formatUnreadBadge,
  selectUnreadChatCount,
  useInboxUnreadStore
} from "@/stores/inboxUnreadStore";

interface AppLayoutProps {
  children: React.ReactNode;
  hideHeader?: boolean;
  fullBleed?: boolean;
}

// A dismissed "Choose a plan" banner comes back after this long, so an org
// that's still on no plan gets a periodic nudge instead of silence forever.
const PLAN_BANNER_DISMISS_MS = 7 * 24 * 60 * 60 * 1000;

export default function AppLayout({
  children,
  hideHeader = false,
  fullBleed = false
}: AppLayoutProps) {
  const router = useRouter();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const openMobileMenu = useCallback(() => setIsMobileMenuOpen(true), []);
  const [planBannerDismissed, setPlanBannerDismissed] = useState(false);
  const [cancelBannerDismissed, setCancelBannerDismissed] = useState(false);
  const user = useAuthStore((state) => state.user);
  const {
    activeOrganization,
    organizations,
    integration,
    hasHydrated,
    setIntegration,
    setActiveOrganization,
    setOrganizations,
    upsertOrganization
  } = useOrganizationStore();

  const activeOrgId = activeOrganization?._id;

  const { data: organizationData } = useQuery({
    queryKey: ["organization", activeOrgId],
    queryFn: getOrganization,
    enabled: Boolean(activeOrgId),
    refetchOnMount: "always",
    refetchOnWindowFocus: true
  });

  // The layout renders on every page, so anything it fetches must be gated
  // by permission -- otherwise a member without integrations:view gets a
  // 403 on every single page. can() is false while membership loads, so the
  // request also waits until the answer is known.
  const { can, isOwner } = useCurrentMembership();
  // The Plans page, or Shopify admin for a workspace Shopify bills.
  const planPrompt = usePlanPrompt();
  // A new owner who hasn't had a trial is offered one instead.
  const { offerTrial } = useFreeTrialOffer();
  const canViewIntegration = can("integrations:view");
  const { data: integrationData, isLoading: isIntegrationLoading } = useQuery({
    queryKey: ["integration-status", activeOrgId],
    queryFn: getIntegrationStatus,
    enabled: Boolean(activeOrgId) && canViewIntegration,
    refetchOnMount: "always",
    refetchOnWindowFocus: true
  });

  // Without integrations:view, GET /organizations (no permission needed) is
  // the only source; skip the persisted integration so it can't be stale.
  const status =
    (canViewIntegration ? integration?.state : undefined) ||
    activeOrganization?.metaConfig?.status ||
    "pending";
  const isReady = status === "ready";
  const currentPlan = activeOrganization?.planTier || "none";
  const isNoPlan = currentPlan === "none";
  // Owners who'll likely open Plans soon (no plan, or on a trial): ask for
  // the prices now, so the cards are there when they do (cached 10 min).
  useBillingPlans({
    enabled:
      isOwner &&
      !isShopifyLinked(activeOrganization) &&
      (isNoPlan || activeOrganization?.subscriptionStatus === "trialing")
  });
  const paymentState = getPaymentState(activeOrganization);
  const complimentaryNotice = getComplimentaryNotice(activeOrganization);
  // Shown on every page, the full-screen ones (inbox, flow editors) too.
  // Those size themselves to the window, so while it's up the layout
  // becomes a full-height column and the page fits under it.
  const isPaused = isWorkspacePaused(activeOrganization);
  // Booking counts (Overview, Forms) update when a booking comes in.
  useBookingLiveUpdates();
  const pausedOnFullPage = isPaused && hideHeader;
  // Checkout and congratulations are mid-payment; plans and billing render
  // the same notice in their own layout.
  const shouldShowPaymentFailedBanner = ![
    "/checkout",
    "/congratulations",
    "/plans",
    "/settings/billing"
  ].includes(router.pathname);
  const canceledWithAccess =
    isSubscriptionCanceledWithAccess(activeOrganization);
  // Plans and Plan & billing say it in their own status line.
  const shouldShowCancelledPlanBanner =
    router.pathname === "/overview" ||
    (router.pathname.startsWith("/settings") &&
      router.pathname !== "/settings/billing");
  const cancelBannerKey =
    activeOrgId && activeOrganization?.subscriptionCurrentPeriodEnd
      ? `whatching:dismissed-cancel-banner:${activeOrgId}:${activeOrganization.subscriptionCurrentPeriodEnd}`
      : null;
  const planBannerKey = activeOrgId
    ? `whatching:dismissed-plan-banner:${activeOrgId}`
    : null;

  useEffect(() => {
    if (!cancelBannerKey || typeof window === "undefined") return;
    try {
      setCancelBannerDismissed(
        window.localStorage.getItem(cancelBannerKey) === "1"
      );
    } catch {
      // Ignore storage access errors (private browsing, etc).
    }
  }, [cancelBannerKey]);

  useEffect(() => {
    if (!planBannerKey || typeof window === "undefined") return;
    try {
      // Stored value is the dismissal timestamp. Older "1" flags parse to
      // epoch+1ms, i.e. already expired, so they get one fresh showing.
      const dismissedAt = Number(window.localStorage.getItem(planBannerKey));
      setPlanBannerDismissed(
        Number.isFinite(dismissedAt) &&
          dismissedAt > 0 &&
          Date.now() - dismissedAt < PLAN_BANNER_DISMISS_MS
      );
    } catch {
      // Ignore storage access errors (private browsing, etc).
    }
  }, [planBannerKey]);

  const dismissCancelBanner = () => {
    setCancelBannerDismissed(true);
    if (!cancelBannerKey) return;
    try {
      window.localStorage.setItem(cancelBannerKey, "1");
    } catch {
      // Ignore storage access errors (private browsing, etc).
    }
  };

  // "Almost full" can be dismissed for the day; over and stopped can't.
  const contactBanner = contactLimitBanner(
    activeOrganization?.contactLimitStatus
  );
  const todayKey = new Date().toISOString().slice(0, 10);
  const contactNearKey = activeOrgId
    ? `whatching:dismissed-contact-near:${activeOrgId}:${todayKey}`
    : null;
  const [contactNearDismissed, setContactNearDismissed] = useState(false);
  useEffect(() => {
    if (!contactNearKey || typeof window === "undefined") return;
    try {
      setContactNearDismissed(
        window.localStorage.getItem(contactNearKey) === "1"
      );
    } catch {
      // Ignore storage access errors (private browsing, etc).
    }
  }, [contactNearKey]);
  const dismissContactNear = () => {
    setContactNearDismissed(true);
    if (!contactNearKey) return;
    try {
      window.localStorage.setItem(contactNearKey, "1");
    } catch {
      // Ignore storage access errors (private browsing, etc).
    }
  };

  const dismissPlanBanner = () => {
    setPlanBannerDismissed(true);
    if (!planBannerKey) return;
    try {
      window.localStorage.setItem(planBannerKey, String(Date.now()));
    } catch {
      // Ignore storage access errors (private browsing, etc).
    }
  };
  const daysUntilAccessEnds = getDaysUntil(
    activeOrganization?.subscriptionCurrentPeriodEnd
  );

  useEffect(() => {
    if (organizationData?.data.organization) {
      upsertOrganization(organizationData.data.organization);
    }
  }, [organizationData, upsertOrganization]);

  useEffect(() => {
    if (integrationData?.data.integration) {
      setIntegration(integrationData.data.integration);
    }
  }, [integrationData, setIntegration]);

  // A full page load (typing /broadcasts) must not bounce to /workspaces
  // just because the selection wasn't in the store yet. Wait for both
  // persisted stores, try to restore the last organisation (from the saved
  // list, else the server), and only then redirect.
  const authHydrated = useAuthStore((state) => state.hasHydrated);
  const hasToken = useAuthStore((state) => Boolean(state.token));
  const restoreAttemptedRef = useRef(false);
  // A link that names its workspace (from the Shopify app) picks it itself.
  const workspaceLink = useWorkspaceFromLink();
  const linkNamesWorkspace = typeof router.query.workspace === "string";
  useEffect(() => {
    if (!hasHydrated || !authHydrated || activeOrganization) return;
    if (linkNamesWorkspace) return;
    if (restoreAttemptedRef.current) return;
    restoreAttemptedRef.current = true;

    const savedId =
      typeof window !== "undefined" ? localStorage.getItem("orgId") : null;
    const fromList = savedId
      ? organizations.find((item) => item._id === savedId)
      : null;
    if (fromList) {
      setActiveOrganization(fromList);
      return;
    }
    if (!savedId || !hasToken) {
      router.replace("/workspaces");
      return;
    }
    getMyOrganizations()
      .then((response) => {
        const list = response.data.organizations;
        const found = list.find((item) => item._id === savedId);
        setOrganizations(list);
        if (found) setActiveOrganization(found);
        else router.replace("/workspaces");
      })
      .catch(() => router.replace("/workspaces"));
  }, [
    activeOrganization,
    authHydrated,
    hasHydrated,
    hasToken,
    linkNamesWorkspace,
    organizations,
    router,
    setActiveOrganization,
    setOrganizations
  ]);

  const { isAvailable: isStoreAvailable } = useStore();
  // Chats with unread messages, kept live on every page (RealtimeProvider).
  const unreadChatBadge = formatUnreadBadge(
    useInboxUnreadStore(selectUnreadChatCount)
  );
  const savedCollapsed = useSidebarCollapsed();
  // The inbox and flow editors keep the sidebar as icons; "Show labels"
  // there lays it over the page until a click back on the page, Escape or
  // leaving. The saved choice for other pages isn't touched.
  const isFullWidth = isFullWidthPage(router.pathname);
  const [sidebarOverlay, setSidebarOverlay] = useState(false);
  const collapsed = isFullWidth ? !sidebarOverlay : savedCollapsed;
  const asideRef = useRef<HTMLElement>(null);
  const overlayWasOpen = useRef(false);
  useEffect(() => {
    if (!sidebarOverlay) {
      // Closed after being open: back to the button that opened it.
      if (overlayWasOpen.current) {
        overlayWasOpen.current = false;
        asideRef.current
          ?.querySelector<HTMLElement>('[aria-label="Show labels"]')
          ?.focus();
      }
      return;
    }
    overlayWasOpen.current = true;
    // Into the links: the current page's, else the first.
    const links = asideRef.current?.querySelector("nav");
    (
      links?.querySelector<HTMLElement>('[aria-current="page"]') ||
      links?.querySelector<HTMLElement>("a")
    )?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      // A menu open inside the sidebar handles its own Escape first.
      if (event.key === "Escape" && !event.defaultPrevented) {
        setSidebarOverlay(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sidebarOverlay]);
  const crumbs = breadcrumbFor(router.pathname);
  // "Plan & billing · Basic (trial, 4 days left)" in the account menu.
  const planMenu = { label: planMenuLabel(activeOrganization) };
  const trialEnding = getTrialEndingNotice(activeOrganization);

  // One banner at a time, the most urgent first. Pausing shows on the
  // full-screen pages too; the rest only with the top bar.
  const whatsappNeedsConnecting =
    Boolean(activeOrganization) &&
    !isIntegrationLoading &&
    !isReady &&
    // Overview has its own connect card.
    router.pathname !== "/overview";
  const showCancelledBanner =
    canceledWithAccess &&
    shouldShowCancelledPlanBanner &&
    !cancelBannerDismissed;
  // Contacts has its own plan box (after the WhatsApp banner), so only
  // one shows there.
  const showNoPlanBanner =
    isNoPlan &&
    paymentState !== "ended" &&
    !planBannerDismissed &&
    router.pathname !== "/contacts";
  const freeEnding =
    complimentaryNotice?.kind === "ending" ? complimentaryNotice : null;
  const bannerKind = pickAppBanner({
    isPaused,
    hideHeader,
    whatsappNeedsConnecting,
    paymentFailed: shouldShowPaymentFailedBanner && paymentState !== "ok",
    cancelled: showCancelledBanner,
    trialEnding: Boolean(trialEnding),
    freeEnding: Boolean(freeEnding),
    noPlan: showNoPlanBanner,
    contactLimit:
      contactBanner?.kind === "near" && contactNearDismissed
        ? null
        : contactBanner?.kind || null
  });
  // Over the limit, owners can add contacts to the plan (contact packs).
  const isContactOverBanner =
    bannerKind === "contactOver" || bannerKind === "contactStopped";
  const { data: contactLimitData } = useContactLimit({
    enabled: isOwner && isContactOverBanner
  });
  const contactPacks = contactLimitData?.data.contactLimit.packs;
  const openContactPacks = useContactPacksPicker((state) => state.open);
  // Make room is on the Contacts page; See plans is the plan prompt.
  const contactLimitButtons = (
    <>
      {can("contacts:manage") && (
        <Button asChild size="sm" className="h-8 shrink-0">
          <Link href={MAKE_ROOM_HREF}>Make room</Link>
        </Button>
      )}
      {isOwner && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 shrink-0"
          onClick={planPrompt.open}
        >
          {planPrompt.label("See plans")}
        </Button>
      )}
      {isOwner && contactPacks?.canBuy && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 shrink-0"
          onClick={openContactPacks}
        >
          {addContactsLabel(contactPacks)}
        </Button>
      )}
    </>
  );
  const banners: Record<AppBannerKind, () => React.ReactNode> = {
    whatsapp: () => (
      <div className="mx-auto flex max-w-7xl flex-col gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950 sm:flex-row sm:items-center">
        <Plug className="hidden size-4 shrink-0 text-amber-600 sm:block" />
        <p className="min-w-0 flex-1">
          {status === "pending"
            ? "WhatsApp isn't connected yet, so nothing can be sent or received."
            : `WhatsApp needs attention: Meta reports this connection as ${status.replace(/_/g, " ")}.`}
          {!isOwner && " Ask the workspace owner to connect it."}
        </p>
        {isOwner && (
          <Button
            type="button"
            size="sm"
            className="h-8 shrink-0"
            onClick={() => router.push("/overview?connectMeta=1")}
          >
            Connect now
          </Button>
        )}
      </div>
    ),
    paymentFailed: () => (
      <div className="mx-auto max-w-7xl">
        <PaymentFailedNotice variant="banner" />
      </div>
    ),
    contactStopped: () => (
      <div className="mx-auto flex max-w-7xl flex-col gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-950 sm:flex-row sm:items-center">
        <AlertCircle className="hidden size-4 shrink-0 text-red-600 sm:block" />
        <p className="min-w-0 flex-1">{contactBanner?.text}</p>
        <div className="flex shrink-0 flex-wrap gap-2">
          {contactLimitButtons}
        </div>
      </div>
    ),
    contactOver: () => (
      <div className="mx-auto flex max-w-7xl flex-col gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950 sm:flex-row sm:items-center">
        <AlertCircle className="hidden size-4 shrink-0 text-amber-600 sm:block" />
        <p className="min-w-0 flex-1">{contactBanner?.text}</p>
        <div className="flex shrink-0 flex-wrap gap-2">
          {contactLimitButtons}
        </div>
      </div>
    ),
    contactNear: () => (
      <div className="mx-auto flex max-w-7xl items-center gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
        <AlertCircle className="size-4 shrink-0 text-amber-600" />
        <p className="min-w-0 flex-1">{contactBanner?.text}</p>
        <Button asChild size="sm" variant="outline" className="h-8 shrink-0">
          <Link href="/contacts">Open contacts</Link>
        </Button>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="size-8 shrink-0 text-amber-900"
          tooltip="Dismiss for today"
          onClick={dismissContactNear}
        >
          <X className="size-4" />
        </Button>
      </div>
    ),
    cancelled: () => (
      <div className="mx-auto flex max-w-7xl flex-col gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-950 sm:flex-row sm:items-center">
        <AlertCircle className="size-4 shrink-0 text-red-600" />
        <p className="min-w-0 flex-1">
          Your plan is cancelled. Paid features will stop working on{" "}
          <span className="font-semibold">
            {formatDate(activeOrganization?.subscriptionCurrentPeriodEnd)}
          </span>
          {typeof daysUntilAccessEnds === "number"
            ? ` (${daysUntilAccessEnds} day${daysUntilAccessEnds === 1 ? "" : "s"} left).`
            : "."}
        </p>
        {isOwner && (
          <Button asChild size="sm" className="h-8 shrink-0">
            <Link href="/settings/billing">Keep my plan</Link>
          </Button>
        )}
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="size-8 shrink-0 text-red-900"
          tooltip="Dismiss"
          onClick={dismissCancelBanner}
        >
          <X className="size-4" />
        </Button>
      </div>
    ),
    trialEnding: () => (
      <div className="mx-auto flex max-w-7xl flex-col gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950 sm:flex-row sm:items-center">
        <AlertCircle className="hidden size-4 shrink-0 text-amber-600 sm:block" />
        <p className="min-w-0 flex-1">
          Your {trialEnding?.planName} trial ends on{" "}
          <span className="font-semibold">
            {formatDate(trialEnding?.endsAt)}
          </span>
          . Nothing is charged unless you subscribe.
          {!isOwner && " Ask your workspace owner to subscribe."}
        </p>
        {isOwner && trialEnding && (
          <Button asChild size="sm" className="h-8 shrink-0">
            <Link href={`/checkout?tier=${trialEnding.tier}&intent=subscribe`}>
              Subscribe to {trialEnding.planName}
            </Link>
          </Button>
        )}
      </div>
    ),
    freeEnding: () => (
      <div className="mx-auto flex max-w-7xl items-center gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
        <AlertCircle className="size-4 shrink-0 text-amber-600" />
        <p className="min-w-0 flex-1">
          Your free {freeEnding?.planName} plan ends on{" "}
          <span className="font-semibold">{formatDate(freeEnding?.until)}</span>
          .{" "}
          {isShopifyLinked(activeOrganization)
            ? "Choose a plan in Shopify to keep everything running."
            : "Contact us to switch to a paid plan."}
        </p>
        {isOwner &&
          (isShopifyLinked(activeOrganization) ? (
            <Button
              type="button"
              size="sm"
              className="h-8 shrink-0"
              onClick={planPrompt.open}
            >
              {planPrompt.label("Choose a plan")}
            </Button>
          ) : (
            <Button asChild size="sm" className="h-8 shrink-0">
              <Link href="/settings/help?category=billing">Contact us</Link>
            </Button>
          ))}
      </div>
    ),
    noPlan: () => (
      <div className="mx-auto flex max-w-7xl items-center gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
        <Zap className="size-4 shrink-0 text-amber-600" />
        <p className="min-w-0 flex-1">
          {complimentaryNotice?.kind === "ended"
            ? "Your free month from the Whatching team has ended. Choose a plan to continue."
            : offerTrial
              ? FREE_TRIAL_TEXT
              : "Choose a plan to unlock broadcasts, automation, analytics, and team features."}
        </p>
        {offerTrial && complimentaryNotice?.kind !== "ended" ? (
          <Button asChild size="sm" className="h-8 shrink-0">
            <Link href={FREE_TRIAL_HREF}>{FREE_TRIAL_BUTTON}</Link>
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            className="h-8 shrink-0"
            onClick={planPrompt.open}
          >
            {planPrompt.label("View plans")}
          </Button>
        )}
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="size-8 shrink-0 text-amber-900"
          tooltip="Dismiss"
          onClick={dismissPlanBanner}
        >
          <X className="size-4" />
        </Button>
      </div>
    )
  };
  const banner = bannerKind ? banners[bannerKind]() : null;

  if (workspaceLink.notMember) return <OtherAccountNotice />;

  return (
    <AppMenuProvider value={openMobileMenu}>
      <div className="min-h-screen bg-[#f7faf8] text-foreground">
        {isFullWidth && sidebarOverlay && (
          <div
            aria-hidden
            className="fixed inset-0 z-30 hidden bg-slate-900/10 lg:block"
            onClick={() => setSidebarOverlay(false)}
          />
        )}
        <aside
          ref={asideRef}
          aria-label="Sidebar"
          className={cn(
            "fixed inset-y-0 left-0 z-40 hidden border-r bg-white transition-[width] duration-200 lg:block",
            collapsed ? "w-[72px]" : "w-60",
            isFullWidth && sidebarOverlay && "shadow-xl"
          )}
        >
          <AppSidebar
            collapsed={collapsed}
            onToggle={
              isFullWidth
                ? () => setSidebarOverlay((open) => !open)
                : toggleSidebar
            }
            unreadBadge={unreadChatBadge}
            isStoreAvailable={isStoreAvailable}
            plan={planMenu}
          />
        </aside>

        <div
          className={cn(
            "transition-[padding] duration-200",
            isFullWidth || collapsed ? "lg:pl-[72px]" : "lg:pl-60",
            pausedOnFullPage && "flex h-dvh flex-col"
          )}
        >
          {!hideHeader && (
            <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-white/95 px-3 backdrop-blur sm:px-6 lg:px-8">
              <Button
                variant="ghost"
                size="icon"
                className="size-10 shrink-0 lg:hidden"
                aria-label="Open menu"
                onClick={openMobileMenu}
              >
                <Menu className="size-5" />
              </Button>
              <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
                <ol className="flex min-w-0 items-center gap-1.5 text-sm">
                  {crumbs.map((crumb, index) => {
                    const last = index === crumbs.length - 1;
                    return (
                      <li
                        key={crumb}
                        className={cn(
                          "flex min-w-0 items-center gap-1.5",
                          !last && "hidden sm:flex"
                        )}
                      >
                        <span
                          aria-current={last ? "page" : undefined}
                          className={cn(
                            "truncate",
                            last
                              ? "font-semibold text-foreground"
                              : "text-muted-foreground"
                          )}
                        >
                          {crumb}
                        </span>
                        {!last && (
                          <span aria-hidden className="text-muted-foreground">
                            /
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </nav>
              <NotificationBell />
              <div className="shrink-0 lg:hidden">
                <UserMenu
                  plan={planMenu}
                  triggerLabel={`Account: ${user?.name || "you"}`}
                  trigger={
                    <span className="flex size-10 items-center justify-center rounded-full hover:bg-muted">
                      <UserAvatar name={user?.name} className="size-8" />
                    </span>
                  }
                />
              </div>
            </header>
          )}

          {isPaused && (
            <div
              className={cn(
                "shrink-0",
                hideHeader ? "px-3 pt-3" : "px-4 pt-3 sm:px-6 lg:px-8"
              )}
            >
              <WorkspacePausedNotice
                className={hideHeader ? undefined : "mx-auto max-w-7xl"}
              />
            </div>
          )}

          {banner && <div className="px-4 pt-3 sm:px-6 lg:px-8">{banner}</div>}

          <main
            className={cn(
              fullBleed ? "p-0" : "px-4 py-6 sm:px-6 lg:px-8",
              pausedOnFullPage && "min-h-0 flex-1 *:h-full!"
            )}
          >
            {children}
          </main>
        </div>

        <Dialog open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
          <DialogContent
            aria-describedby={undefined}
            showCloseButton={false}
            className="top-0 left-0 h-dvh max-h-dvh w-[86vw] max-w-xs translate-x-0 translate-y-0 gap-0 rounded-none border-0 p-0 shadow-lg data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left"
          >
            <DialogTitle className="sr-only">Menu</DialogTitle>
            <AppSidebar
              onNavigate={() => setIsMobileMenuOpen(false)}
              unreadBadge={unreadChatBadge}
              isStoreAvailable={isStoreAvailable}
              plan={planMenu}
            />
          </DialogContent>
        </Dialog>
        {isOwner && <ContactPacksDialog />}
      </div>
    </AppMenuProvider>
  );
}
