import { AlertTriangle, Instagram, Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/router";
import { toast } from "sonner";

import {
  connectInstagramLogin,
  disconnectInstagram,
  getInstagramCanvases,
  getInstagramStatus,
  syncInstagramStatus
} from "@/client-api/functions/instagram";
import { InstagramStatusResponse } from "@/client-api/types/instagram.type";
import { CommentRulesTab } from "@/components/instagram/CommentRulesTab";
import { InstagramHome } from "@/components/instagram/InstagramHome";
import { InstagramFlowsList } from "@/components/instagram/InstagramFlowsList";
import { InstagramPlanCard } from "@/components/instagram/InstagramPlanCard";
import { InstagramSettingsTab } from "@/components/instagram/InstagramSettingsTab";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import AppLayout from "@/layouts/AppLayout";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";
import { PermissionGate } from "@/components/common/NoAccess";
import {
  connectErrorText,
  connectWarningText,
  DISCONNECT_TEXT,
  HEALTH_LABELS,
  INSTAGRAM_TAB_HREFS,
  InstagramTab,
  instagramHealthOf,
  LOGIN_EXPIRED_TEXT,
  LOGIN_UNAVAILABLE_TEXT,
  loginErrorText,
  PROFILE_REFRESH_FAILED_TEXT
} from "@/lib/instagram";

const TABS: Array<{ value: InstagramTab; label: string }> = [
  { value: "home", label: "Home" },
  { value: "comments", label: "Comments" },
  { value: "dms", label: "DMs" },
  { value: "settings", label: "Settings" }
];

const INSTAGRAM_LOGIN_STATE_KEY = "whatching_instagram_login_state";
const INSTAGRAM_LOGIN_REDIRECT_KEY = "whatching_instagram_login_redirect_uri";
const instagramLoginScopes = [
  "instagram_business_basic",
  "instagram_business_manage_messages",
  "instagram_business_manage_comments"
];

const getInstagramRedirectUri = () =>
  typeof window === "undefined" ? "" : `${window.location.origin}/instagram`;

const createInstagramLoginState = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;

const getInstagramLoginUrl = (redirectUri: string, state: string) => {
  const appId = process.env.NEXT_PUBLIC_INSTAGRAM_APP_ID;
  if (!appId) return "";
  const params = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: instagramLoginScopes.join(","),
    enable_fb_login: "false",
    force_reauth: "true",
    state
  });
  return `https://www.instagram.com/oauth/authorize?${params.toString()}`;
};

// The server's own sentence, never "Network Error" or a status code.
const getErrorMessage = (
  error: unknown,
  fallback = "That didn't work. Please try again."
) =>
  (error as { response?: { data?: { message?: string } } }).response?.data
    ?.message || fallback;

/**
 * Instagram, in the same frame as the WhatsApp bot pages: a plain title,
 * link tabs with their own addresses (/instagram, /instagram/comments,
 * /instagram/dms, /instagram/settings) and the app's top bar. Instagram's
 * login comes back to /instagram, which finishes connecting.
 */
export function InstagramPage({ tab: activeTab }: { tab: InstagramTab }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const activeOrganization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const activeOrgId = activeOrganization?._id;
  const openTab = (tab: InstagramTab) =>
    void router.push(INSTAGRAM_TAB_HREFS[tab]);
  const [isConnectOpen, setIsConnectOpen] = useState(false);
  const [isDisconnectOpen, setIsDisconnectOpen] = useState(false);
  // What the server warned about when connecting, shown on Home's card.
  const [connectWarnings, setConnectWarnings] = useState<string[]>([]);
  const handledLoginCodeRef = useRef("");

  const { data: statusData, isLoading: isStatusLoading } = useQuery({
    queryKey: ["instagram-status", activeOrgId],
    queryFn: getInstagramStatus,
    enabled: Boolean(activeOrgId)
  });
  const instagram = statusData?.data.instagram;
  const isReady = instagram?.status === "ready";
  const enabledForPlan = statusData?.data.enabledForPlan !== false;
  const health = instagramHealthOf(instagram);
  // Comment replies link to the flow answering DMs.
  const { data: canvasesData } = useQuery({
    queryKey: ["instagram-canvases", activeOrgId],
    queryFn: getInstagramCanvases,
    // Without Instagram on the plan the backend refuses it (403).
    enabled: Boolean(activeOrgId && isReady && enabledForPlan)
  });
  const activeFlow = (canvasesData?.data.canvases || []).find(
    (canvas) => canvas.status === "active"
  );
  const dmAssistantHref = activeFlow
    ? `/instagram/${activeFlow._id}`
    : INSTAGRAM_TAB_HREFS.dms;

  // Wait for the status before bouncing, or a refresh on
  // /instagram/settings would always land on Home.
  useEffect(() => {
    if (!isStatusLoading && !isReady && activeTab !== "home") {
      void router.replace(INSTAGRAM_TAB_HREFS.home);
    }
  }, [activeTab, isReady, isStatusLoading, router]);

  useEffect(() => {
    if (!isReady) return;
    setIsConnectOpen(false);
    sessionStorage.removeItem(INSTAGRAM_LOGIN_STATE_KEY);
    sessionStorage.removeItem(INSTAGRAM_LOGIN_REDIRECT_KEY);
  }, [isReady]);

  const refreshInstagram = () => {
    queryClient.invalidateQueries({ queryKey: ["instagram-status"] });
    queryClient.invalidateQueries({ queryKey: ["instagram-overview"] });
  };

  const connectMutation = useMutation({
    mutationFn: connectInstagramLogin,
    // Every mutation in this file already shows its own specific
    // success/error toast -- suppress the global MutationCache's generic
    // duplicate (pages/_app.tsx).
    meta: { showToast: false },
    onSuccess: (response) => {
      toast.success("Instagram connected.");
      setIsConnectOpen(false);
      sessionStorage.removeItem(INSTAGRAM_LOGIN_STATE_KEY);
      sessionStorage.removeItem(INSTAGRAM_LOGIN_REDIRECT_KEY);
      // The server's warnings carry Meta's own words; say them plainly,
      // once each, on Home's account card instead of stacked toasts.
      setConnectWarnings(
        Array.from(
          new Set(
            (response.data.warnings || []).map((warning) =>
              connectWarningText(warning.code)
            )
          )
        )
      );
      refreshInstagram();
    },
    onError: (error) => toast.error(connectErrorText(error))
  });

  const startInstagramLogin = () => {
    const redirectUri = getInstagramRedirectUri();
    const state = createInstagramLoginState();
    const loginUrl = getInstagramLoginUrl(redirectUri, state);

    if (!loginUrl) {
      toast.error(LOGIN_UNAVAILABLE_TEXT);
      return;
    }

    sessionStorage.setItem(INSTAGRAM_LOGIN_STATE_KEY, state);
    sessionStorage.setItem(INSTAGRAM_LOGIN_REDIRECT_KEY, redirectUri);
    window.location.assign(loginUrl);
  };

  useEffect(() => {
    if (!router.isReady || !activeOrgId) return;
    const code = typeof router.query.code === "string" ? router.query.code : "";
    const state =
      typeof router.query.state === "string" ? router.query.state : "";
    const error =
      typeof router.query.error === "string" ? router.query.error : "";

    if (error) {
      toast.error(loginErrorText(error));
      router.replace(INSTAGRAM_TAB_HREFS[activeTab], undefined, {
        shallow: true
      });
      return;
    }

    if (!code || handledLoginCodeRef.current === code) return;
    const expectedState =
      sessionStorage.getItem(INSTAGRAM_LOGIN_STATE_KEY) || "";
    const redirectUri =
      sessionStorage.getItem(INSTAGRAM_LOGIN_REDIRECT_KEY) ||
      getInstagramRedirectUri();

    if (expectedState && state && expectedState !== state) {
      toast.error(LOGIN_EXPIRED_TEXT);
      router.replace(INSTAGRAM_TAB_HREFS[activeTab], undefined, {
        shallow: true
      });
      return;
    }

    handledLoginCodeRef.current = code;
    connectMutation.mutate({ code, redirectUri });
    router.replace(INSTAGRAM_TAB_HREFS[activeTab], undefined, {
      shallow: true
    });
  }, [activeOrgId, activeTab, connectMutation, router]);

  // "Check again": refreshes the profile and, once access works, the
  // subscription and alerts too (backend d9af40f).
  const syncStatusMutation = useMutation({
    mutationFn: syncInstagramStatus,
    meta: { showToast: false },
    onSuccess: (response) => {
      const next = response.data.instagram;
      if (response.data.profileSyncError) {
        toast.error(PROFILE_REFRESH_FAILED_TEXT);
      } else if (next?.health && next.health !== "working") {
        toast.warning(next.healthText || "Instagram still needs attention.");
      } else {
        toast.success("Instagram is working.");
      }
      refreshInstagram();
    },
    onError: (error) => toast.error(getErrorMessage(error))
  });

  const disconnectMutation = useMutation({
    mutationFn: disconnectInstagram,
    meta: { showToast: false },
    onSuccess: (response) => {
      // Write the now-disconnected config straight into the status cache so
      // the page drops to the Connect card at once instead of showing the
      // old account until the refetch lands.
      queryClient.setQueryData<InstagramStatusResponse>(
        ["instagram-status", activeOrgId],
        (current) =>
          current
            ? {
                ...current,
                data: { ...current.data, instagram: response.data.instagram }
              }
            : current
      );
      refreshInstagram();
      setIsDisconnectOpen(false);
      setConnectWarnings([]);
      void router.push(INSTAGRAM_TAB_HREFS.home);
      toast.success("Instagram disconnected.");
    },
    onError: (error) =>
      toast.error(getErrorMessage(error, "Couldn't disconnect Instagram."))
  });

  const healthLabel = HEALTH_LABELS[health];
  const subtitle = `Comment replies, DM flows and AI for ${
    instagram?.username ? `@${instagram.username}` : "Instagram"
  }`;

  return (
    <AppLayout>
      <div className="mx-auto max-w-7xl space-y-4">
        {/* A plain title and link tabs, like the WhatsApp bot pages. */}
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
            <Instagram className="size-5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-heading text-2xl font-semibold">Instagram</h1>
            <p className="break-words text-sm text-muted-foreground">
              {subtitle}
            </p>
          </div>
        </div>
        {isReady && (
          <nav
            aria-label="Instagram"
            className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0"
          >
            <div className="flex min-w-max gap-1 border-b text-sm font-medium">
              {TABS.map((tab) => (
                <Link
                  key={tab.value}
                  href={INSTAGRAM_TAB_HREFS[tab.value]}
                  aria-current={tab.value === activeTab ? "page" : undefined}
                  className={cn(
                    "-mb-px border-b-2 px-3 py-2",
                    tab.value === activeTab
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  )}
                >
                  {tab.label}
                </Link>
              ))}
            </div>
          </nav>
        )}

        {/* Away from Home, a problem with the connection says so once,
            with the way to fix it on Home. */}
        {isReady && activeTab !== "home" && health !== "working" && (
          <div
            className={cn(
              "flex flex-col gap-2 rounded-lg px-4 py-3 text-sm sm:flex-row sm:items-center",
              health === "needs_reconnect"
                ? "bg-red-50 text-red-900"
                : "bg-amber-50 text-amber-900"
            )}
          >
            <AlertTriangle className="hidden size-4 shrink-0 sm:block" />
            <p className="min-w-0 flex-1">
              <span className="font-medium">{healthLabel.label}.</span>{" "}
              {instagram?.healthText ||
                "Something isn't right with this Instagram connection."}
            </p>
            <Link
              href={INSTAGRAM_TAB_HREFS.home}
              className="shrink-0 font-medium underline"
            >
              {health === "needs_reconnect" ? "Reconnect on Home" : "See Home"}
            </Link>
          </div>
        )}

        {isStatusLoading ? (
          <div className="space-y-4" aria-busy="true" aria-label="Loading">
            <div className="h-28 animate-pulse rounded-lg bg-muted" />
            <div className="h-48 animate-pulse rounded-lg bg-muted" />
          </div>
        ) : !isReady ? (
          <section className="rounded-lg bg-white p-6 shadow-xs">
            <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
              <div className="flex items-start gap-4">
                <div className="flex size-12 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <Instagram className="size-6" />
                </div>
                <div>
                  <h2 className="font-heading text-xl font-semibold">
                    Connect Instagram first
                  </h2>
                  <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                    Connect an Instagram professional account to answer DMs and
                    reply to comments automatically. You&apos;ll sign in with
                    Instagram, and we never see your password.
                  </p>
                </div>
              </div>
              <Button
                className="cursor-pointer"
                onClick={() => setIsConnectOpen(true)}
              >
                <Instagram className="size-4" />
                Connect Instagram
              </Button>
            </div>
          </section>
        ) : !enabledForPlan && activeTab !== "settings" ? (
          // Settings stays open: it's where Instagram is disconnected.
          <div className="flex justify-center py-6">
            <InstagramPlanCard />
          </div>
        ) : activeTab === "home" ? (
          <InstagramHome
            instagram={instagram}
            onReconnect={() => setIsConnectOpen(true)}
            onCheckAgain={() => syncStatusMutation.mutate()}
            isChecking={syncStatusMutation.isPending}
            onOpenTab={openTab}
            connectWarnings={connectWarnings}
            onDismissWarnings={() => setConnectWarnings([])}
          />
        ) : activeTab === "comments" ? (
          <CommentRulesTab
            username={instagram?.username}
            dmAssistantHref={dmAssistantHref}
          />
        ) : activeTab === "dms" ? (
          <InstagramFlowsList username={instagram?.username} />
        ) : (
          <InstagramSettingsTab
            username={instagram?.username}
            canvases={canvasesData?.data.canvases || []}
            onOpenMessageFlow={() => openTab("dms")}
            onDisconnect={() => setIsDisconnectOpen(true)}
          />
        )}
      </div>

      <AlertDialog
        open={isDisconnectOpen}
        onOpenChange={(open) => {
          if (!open && !disconnectMutation.isPending)
            setIsDisconnectOpen(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Disconnect @{instagram?.username || "this account"}?
            </AlertDialogTitle>
            <AlertDialogDescription>{DISCONNECT_TEXT}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={disconnectMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={disconnectMutation.isPending}
              onClick={(event) => {
                event.preventDefault();
                disconnectMutation.mutate();
              }}
            >
              {disconnectMutation.isPending && (
                <Loader2 className="size-4 animate-spin" />
              )}
              Disconnect
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={isConnectOpen} onOpenChange={setIsConnectOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {isReady ? "Reconnect Instagram" : "Connect Instagram"}
            </DialogTitle>
            <DialogDescription>
              Sign in with your Instagram professional account. We never see
              your password.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-lg border bg-muted/30 p-4">
              <div className="flex items-start gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <Instagram className="size-5" />
                </div>
                <div>
                  <p className="font-medium">What Whatching can use</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Your profile, your DMs and the comments on your posts, so it
                    can answer for you. Allow all of them when Instagram asks.
                  </p>
                </div>
              </div>
            </div>
            <Button
              className="w-full cursor-pointer"
              onClick={startInstagramLogin}
              disabled={connectMutation.isPending}
            >
              {connectMutation.isPending && (
                <Loader2 className="mr-2 size-4 animate-spin" />
              )}
              Continue with Instagram
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}

/** The page for one tab, behind the Instagram permission. */
export function InstagramTabPage({ tab }: { tab: InstagramTab }) {
  return (
    <PermissionGate permission="instagram:manage" feature="Instagram">
      <InstagramPage tab={tab} />
    </PermissionGate>
  );
}
