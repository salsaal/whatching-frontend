import {
  AlertCircle,
  BarChart3,
  Bot,
  Check,
  ChevronsUpDown,
  Megaphone,
  Contact,
  Droplets,
  FileText,
  Images,
  Instagram,
  LayoutDashboard,
  Loader2,
  Menu,
  MessageCircle,
  Settings,
  Store,
  Target,
  X,
  Zap
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import {
  getIntegrationStatus,
  getMyOrganizations,
  getOrganization
} from "@/client-api/functions/organizations";
import { UserAvatar, UserMenu } from "@/components/account/UserMenu";
import { WorkspacePausedNotice } from "@/components/app/WorkspacePausedNotice";
import { PaymentFailedNotice } from "@/components/billing/PaymentFailedNotice";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { WhatsAppNumberSwitcher } from "@/components/whatsapp/WhatsAppNumberSwitcher";
import assets from "@/json/assets";
import {
  isSubscriptionCanceledWithAccess,
  formatDate,
  getDaysUntil,
  getComplimentaryNotice,
  getPaymentState,
  getPlanByTier
} from "@/lib/billing";
import { cn } from "@/lib/utils";
import { isWorkspacePaused } from "@/lib/workspacePause";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { usePlanPrompt } from "@/hooks/usePlanPrompt";
import { useStore } from "@/hooks/useStore";
import { useAuthStore } from "@/stores/authStore";
import { Organization, useOrganizationStore } from "@/stores/organizationStore";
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

const navigation = [
  { label: "Overview", href: "/overview", icon: LayoutDashboard },
  { label: "Analytics", href: "/analytics", icon: BarChart3 },
  { label: "Templates", href: "/templates", icon: FileText },
  { label: "Broadcasts", href: "/broadcasts", icon: Megaphone },
  { label: "Drip campaigns", href: "/drips", icon: Droplets },
  { label: "WhatsApp bot", href: "/bot", icon: Bot },
  { label: "Instagram", href: "/instagram", icon: Instagram },
  { label: "Conversations", href: "/conversations", icon: MessageCircle },
  { label: "Contacts", href: "/contacts", icon: Contact },
  { label: "Ad campaigns", href: "/campaigns", icon: Target },
  // Shown only once the store backend answers (see useStore).
  { label: "Store", href: "/store", icon: Store, needsStore: true },
  { label: "Media", href: "/media", icon: Images },
  { label: "Settings", href: "/settings", icon: Settings }
];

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

  const queryClient = useQueryClient();
  const handleSwitchOrganization = (organization: Organization) => {
    if (organization._id === activeOrgId) return;
    setActiveOrganization(organization);
    queryClient.invalidateQueries({ queryKey: ["membership"] });
    router.push("/overview");
  };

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
  const paymentState = getPaymentState(activeOrganization);
  const complimentaryNotice = getComplimentaryNotice(activeOrganization);
  // Shown on every page, the full-screen ones (inbox, flow editors) too.
  // Those size themselves to the window, so while it's up the layout
  // becomes a full-height column and the page fits under it.
  const isPaused = isWorkspacePaused(activeOrganization);
  const pausedOnFullPage = isPaused && hideHeader;
  const currentPlanName = getPlanByTier(currentPlan)?.name || currentPlan;
  const planChipLabel = isNoPlan
    ? "No plan"
    : `${currentPlanName}${paymentState === "grace" ? " · Payment failed" : ""}`;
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
  const shouldShowCancelledPlanBanner =
    router.pathname === "/overview" ||
    router.pathname === "/plans" ||
    router.pathname.startsWith("/settings");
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

  // A full page load (typing /broadcasts) must not bounce to /organisations
  // just because the selection wasn't in the store yet. Wait for both
  // persisted stores, try to restore the last organisation (from the saved
  // list, else the server), and only then redirect.
  const authHydrated = useAuthStore((state) => state.hasHydrated);
  const hasToken = useAuthStore((state) => Boolean(state.token));
  const restoreAttemptedRef = useRef(false);
  useEffect(() => {
    if (!hasHydrated || !authHydrated || activeOrganization) return;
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
      router.replace("/organisations");
      return;
    }
    getMyOrganizations()
      .then((response) => {
        const list = response.data.organizations;
        const found = list.find((item) => item._id === savedId);
        setOrganizations(list);
        if (found) setActiveOrganization(found);
        else router.replace("/organisations");
      })
      .catch(() => router.replace("/organisations"));
  }, [
    activeOrganization,
    authHydrated,
    hasHydrated,
    hasToken,
    organizations,
    router,
    setActiveOrganization,
    setOrganizations
  ]);

  const { isAvailable: isStoreAvailable } = useStore();
  const visibleNavigation = navigation.filter(
    (item) => !item.needsStore || isStoreAvailable
  );
  // Chats with unread messages, kept live on every page (RealtimeProvider).
  const unreadChatBadge = formatUnreadBadge(
    useInboxUnreadStore(selectUnreadChatCount)
  );

  const renderNavLinks = (mobile = false) => (
    <nav className={cn("space-y-1", mobile ? "px-0" : "px-3 pt-8 pb-4")}>
      {visibleNavigation.map((item) => {
        const Icon = item.icon;
        // Active on its own path and anything beneath it, so Bot covers
        // every /bot/* tab and Settings covers its sub-pages.
        const isActive =
          router.pathname === item.href ||
          router.pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => mobile && setIsMobileMenuOpen(false)}
            className={cn(
              "flex h-11 items-center gap-3 rounded-sm px-3 text-sm font-medium transition-colors",
              isActive
                ? mobile
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "bg-primary/10 text-primary shadow-xs"
                : mobile
                  ? "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              !mobile &&
                "lg:justify-center lg:gap-0 lg:px-0 lg:group-hover/sidebar:justify-start lg:group-hover/sidebar:gap-3 lg:group-hover/sidebar:px-3"
            )}
            title={item.label}
          >
            <span className="relative shrink-0">
              <Icon className="size-5" />
              {item.href === "/conversations" && unreadChatBadge && (
                <span
                  className="absolute -top-2 -right-2.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none font-semibold text-primary-foreground ring-2 ring-white"
                  aria-label={`${unreadChatBadge} unread ${
                    unreadChatBadge === "1" ? "chat" : "chats"
                  }`}
                >
                  {unreadChatBadge}
                </span>
              )}
            </span>
            <span
              className={cn(
                !mobile &&
                  "lg:w-0 lg:overflow-hidden lg:opacity-0 lg:transition-opacity lg:group-hover/sidebar:w-auto lg:group-hover/sidebar:opacity-100"
              )}
            >
              {item.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );

  // The avatar menu replaces the old Profile / Logout links: collapsed it's
  // just the avatar, and the name shows when the sidebar expands.
  const renderAccountMenu = (mobile = false) => (
    <div className={cn(mobile ? "px-0" : "px-3 pb-4")}>
      <UserMenu
        showSwitchOrganisation
        side={mobile ? "top" : "right"}
        align={mobile ? "start" : "end"}
        trigger={
          <span
            className={cn(
              "flex h-12 items-center gap-3 rounded-sm px-2 transition-colors hover:bg-muted",
              !mobile &&
                "lg:justify-center lg:gap-0 lg:px-0 lg:group-hover/sidebar:justify-start lg:group-hover/sidebar:gap-3 lg:group-hover/sidebar:px-2"
            )}
          >
            <UserAvatar name={user?.name} />
            <span
              className={cn(
                "min-w-0",
                !mobile &&
                  "lg:w-0 lg:overflow-hidden lg:opacity-0 lg:transition-opacity lg:group-hover/sidebar:w-auto lg:group-hover/sidebar:opacity-100"
              )}
            >
              <span className="block truncate text-sm font-medium">
                {user?.name}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {user?.email}
              </span>
            </span>
          </span>
        }
      />
    </div>
  );

  return (
    <AppMenuProvider value={openMobileMenu}>
      <div className="min-h-screen bg-[#f7faf8] text-foreground">
        <aside className="group/sidebar fixed inset-y-0 left-0 z-40 hidden w-20 flex-col overflow-hidden bg-white shadow-xs transition-all duration-200 hover:w-64 lg:flex">
          <button
            type="button"
            onClick={() => router.push("/organisations")}
            title="Switch organisation"
            className="relative flex h-18 w-full shrink-0 cursor-pointer items-center border-b px-4"
          >
            {/* Logo */}
            <div className="w-[150px] opacity-0 transition-opacity duration-200 group-hover/sidebar:opacity-100">
              <Image
                src={assets.whatchingLogo}
                alt="Whatching"
                width={150}
                height={42}
              />
            </div>

            {/* Icon */}
            <div className="absolute left-1/2 -translate-x-1/2 opacity-100 transition-opacity duration-200 group-hover/sidebar:opacity-0">
              <div className="flex size-10 items-center justify-center overflow-hidden rounded-sm bg-primary/10">
                {/* <MessageCircle className="size-5 text-primary" /> */}
                <Image
                  src={assets.whatchingIcon}
                  alt="Whatching"
                  height={200}
                  width={200}
                  className="h-[100px] w-[100px] object-cover text-primary"
                />
              </div>
            </div>
          </button>

          <div className="flex min-h-0 flex-1 flex-col justify-between overflow-y-auto">
            {renderNavLinks()}
            {renderAccountMenu()}
          </div>
        </aside>

        <div
          className={cn(
            "transition-all duration-200 lg:pl-20",
            pausedOnFullPage && "flex h-dvh flex-col"
          )}
        >
          {!hideHeader && (
            <header className="sticky top-0 z-20 bg-white/95 shadow-xs backdrop-blur">
              <div className="grid min-h-18 gap-3 px-4 py-3 sm:px-6 lg:grid-cols-[1fr_auto_1fr] lg:items-center lg:px-8">
                <div className="flex items-center gap-3">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-10 lg:hidden"
                    onClick={() => setIsMobileMenuOpen(true)}
                  >
                    <Menu className="size-5" />
                  </Button>
                  <div>
                    <p className="text-xs text-muted-foreground">
                      Organisation
                    </p>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          className="mt-1 flex cursor-pointer items-center gap-1 text-left font-heading text-lg font-semibold hover:text-primary"
                        >
                          <span className="max-w-[220px] truncate">
                            {activeOrganization?.name || "Select organisation"}
                          </span>
                          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-64">
                        <DropdownMenuLabel>
                          Switch organisation
                        </DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        {organizations.map((organization) => (
                          <DropdownMenuItem
                            key={organization._id}
                            onSelect={() =>
                              handleSwitchOrganization(organization)
                            }
                            className="justify-between gap-2"
                          >
                            <span className="truncate">
                              {organization.name}
                            </span>
                            {organization._id === activeOrgId && (
                              <Check className="size-4 shrink-0 text-primary" />
                            )}
                          </DropdownMenuItem>
                        ))}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onSelect={() => router.push("/organisations")}
                        >
                          Manage organisations
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-start gap-3 lg:justify-center">
                  <WhatsAppNumberSwitcher showManage />
                  <div className="flex items-center gap-2 rounded-sm bg-background px-3 py-2 shadow-xs">
                    {isIntegrationLoading ? (
                      <Loader2 className="size-4 animate-spin text-primary" />
                    ) : (
                      <span
                        className={cn(
                          "size-2.5 rounded-full",
                          isReady ? "bg-primary" : "bg-amber-500"
                        )}
                      />
                    )}
                    <span className="text-sm font-medium">
                      WhatsApp Business API:{" "}
                      <span className="capitalize">{status}</span>
                    </span>
                    {!isReady && isOwner && (
                      <Button
                        size="sm"
                        onClick={() => router.push("/overview?connectMeta=1")}
                      >
                        Connect now
                      </Button>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-start gap-3 lg:justify-end">
                  <div className="text-left lg:text-right">
                    <p className="text-xs text-muted-foreground">
                      Current plan
                    </p>
                    <p className="font-heading text-sm font-semibold whitespace-nowrap">
                      {planChipLabel}
                    </p>
                  </div>
                  <Button variant="outline" onClick={planPrompt.open}>
                    <BarChart3 className="size-4" />
                    {planPrompt.label("Explore plan")}
                  </Button>
                </div>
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

          {!hideHeader &&
            shouldShowPaymentFailedBanner &&
            paymentState !== "ok" && (
              <div className="px-4 pt-3 sm:px-6 lg:px-8">
                <div className="mx-auto max-w-7xl">
                  <PaymentFailedNotice variant="banner" />
                </div>
              </div>
            )}

          {!hideHeader && complimentaryNotice?.kind === "ending" && (
            <div className="px-4 pt-3 sm:px-6 lg:px-8">
              <div className="mx-auto flex max-w-7xl items-center gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
                <AlertCircle className="size-4 shrink-0 text-amber-600" />
                <p className="min-w-0 flex-1">
                  Your free {complimentaryNotice.planName} access ends on{" "}
                  <span className="font-semibold">
                    {formatDate(complimentaryNotice.until)}
                  </span>
                  . Choose a plan to keep everything running.
                </p>
                <Button
                  type="button"
                  size="sm"
                  className="h-8 shrink-0"
                  onClick={planPrompt.open}
                >
                  {planPrompt.label("Choose a plan")}
                </Button>
              </div>
            </div>
          )}

          {!hideHeader &&
            isNoPlan &&
            paymentState !== "ended" &&
            !planBannerDismissed && (
              <div className="px-4 pt-3 sm:px-6 lg:px-8">
                <div className="mx-auto flex max-w-7xl items-center gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
                  <Zap className="size-4 shrink-0 text-amber-600" />
                  <p className="min-w-0 flex-1">
                    {complimentaryNotice?.kind === "ended"
                      ? "Your free month from the Whatching team has ended. Choose a plan to continue."
                      : "Choose a plan to unlock broadcasts, automation, analytics, and team features."}
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 shrink-0"
                    onClick={planPrompt.open}
                  >
                    {planPrompt.label("View plans")}
                  </Button>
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
              </div>
            )}

          {!hideHeader &&
            canceledWithAccess &&
            shouldShowCancelledPlanBanner &&
            !cancelBannerDismissed && (
              <div className="px-4 pt-3 sm:px-6 lg:px-8">
                <div className="mx-auto flex max-w-7xl flex-col gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-950 sm:flex-row sm:items-center">
                  <AlertCircle className="size-4 shrink-0 text-red-600" />
                  <p className="min-w-0 flex-1">
                    Your plan is cancelled. Paid features will stop working on{" "}
                    <span className="font-semibold">
                      {formatDate(
                        activeOrganization?.subscriptionCurrentPeriodEnd
                      )}
                    </span>
                    {typeof daysUntilAccessEnds === "number"
                      ? ` (${daysUntilAccessEnds} day${daysUntilAccessEnds === 1 ? "" : "s"} left).`
                      : "."}
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 shrink-0"
                    onClick={planPrompt.open}
                  >
                    {planPrompt.label("Renew plan")}
                  </Button>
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
              </div>
            )}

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
          <DialogContent className="top-0 left-0 h-dvh max-h-dvh w-[86vw] max-w-sm translate-x-0 translate-y-0 rounded-none border-0 p-0 shadow-xs data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left">
            <div className="flex h-full flex-col bg-white">
              <div className="flex h-18 items-center px-5 shadow-xs">
                <Image
                  src={assets.whatchingLogo}
                  alt="Whatching"
                  width={150}
                  height={42}
                />
              </div>
              <div className="flex-1 overflow-y-auto p-4">
                {renderNavLinks(true)}
                <div className="mt-4 border-t pt-4">
                  {renderAccountMenu(true)}
                </div>
              </div>
              <div className="space-y-3 p-4 shadow-xs">
                <div className="rounded-sm bg-background p-3">
                  <p className="text-xs text-muted-foreground">Current plan</p>
                  <p className="mt-1 font-heading text-sm font-semibold">
                    {planChipLabel}
                  </p>
                </div>
                <div className="rounded-sm bg-background p-3">
                  <p className="text-xs text-muted-foreground">
                    WhatsApp Business API
                  </p>
                  <p className="mt-1 text-sm font-medium capitalize">
                    {status}
                  </p>
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </AppMenuProvider>
  );
}
