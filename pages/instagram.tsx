"use client";

import { Instagram, Loader2, RefreshCcw, Settings2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/router";
import { parseAsStringLiteral, useQueryState } from "nuqs";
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
import {
  InstagramHome,
  InstagramTab
} from "@/components/instagram/InstagramHome";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import AppLayout from "@/layouts/AppLayout";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";
import { PermissionGate } from "@/components/common/NoAccess";
import {
  connectErrorText,
  connectWarningText,
  DISCONNECT_TEXT,
  HEALTH_LABELS,
  instagramHealthOf,
  LOGIN_EXPIRED_TEXT,
  LOGIN_UNAVAILABLE_TEXT,
  loginErrorText,
  PROFILE_REFRESH_FAILED_TEXT
} from "@/lib/instagram";
import { MobileMenuButton } from "@/layouts/AppMenuContext";

// Every tab can be linked to with ?tab=. The older names (Profile, Flows,
// Comment Automation, Posts) still open the tab that took their place.
const URL_TABS = [
  "home",
  "comments",
  "dms",
  "settings",
  "profile",
  "canvas",
  "rules",
  "media"
] as const;
const OLD_TABS: Record<string, InstagramTab> = {
  profile: "home",
  canvas: "dms",
  rules: "comments",
  media: "comments"
};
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

export function InstagramPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const activeOrganization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const activeOrgId = activeOrganization?._id;
  // The tab lives in the URL (?tab=comments) so refresh and back keep it.
  const [urlTab, setUrlTab] = useQueryState(
    "tab",
    parseAsStringLiteral(URL_TABS).withDefault("home")
  );
  const activeTab: InstagramTab = OLD_TABS[urlTab] || (urlTab as InstagramTab);
  const setActiveTab = useCallback(
    (tab: InstagramTab) => void setUrlTab(tab),
    [setUrlTab]
  );
  const [isConnectOpen, setIsConnectOpen] = useState(false);
  const [isDisconnectOpen, setIsDisconnectOpen] = useState(false);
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
  // Settings checks for a live flow; comment replies link to the live one.
  const { data: canvasesData } = useQuery({
    queryKey: ["instagram-canvases", activeOrgId],
    queryFn: getInstagramCanvases,
    // Without Instagram on the plan the backend refuses it (403).
    enabled: Boolean(activeOrgId && isReady && enabledForPlan)
  });
  const canvases = useMemo(
    () => canvasesData?.data.canvases || [],
    [canvasesData?.data.canvases]
  );
  const activeFlow = canvases.find((canvas) => canvas.status === "active");
  const dmAssistantHref = activeFlow
    ? `/instagram/${activeFlow._id}`
    : "/instagram?tab=dms";

  // Wait for the status before bouncing, or a refresh on ?tab=settings
  // would always land on Home.
  useEffect(() => {
    if (!isStatusLoading && !isReady && activeTab !== "home") {
      setActiveTab("home");
    }
  }, [activeTab, isReady, isStatusLoading, setActiveTab]);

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
      // The server's warnings carry Meta's own words; say them plainly.
      response.data.warnings?.forEach((warning) =>
        toast.warning(connectWarningText(warning.code))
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
      router.replace("/instagram", undefined, { shallow: true });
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
      router.replace("/instagram", undefined, { shallow: true });
      return;
    }

    handledLoginCodeRef.current = code;
    connectMutation.mutate({ code, redirectUri });
    router.replace("/instagram", undefined, { shallow: true });
  }, [activeOrgId, connectMutation, router]);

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
      setActiveTab("home");
      toast.success("Instagram disconnected.");
    },
    onError: (error) =>
      toast.error(getErrorMessage(error, "Couldn't disconnect Instagram."))
  });

  const healthLabel = HEALTH_LABELS[health];

  return (
    <AppLayout hideHeader fullBleed>
      <div className="relative flex h-[calc(100vh-1px)] min-h-0 flex-col overflow-hidden bg-slate-50">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b bg-white px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <MobileMenuButton className="-ml-2" />
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 to-orange-400 text-white">
              <Instagram className="size-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold">Instagram</h1>
              <p className="hidden text-xs text-muted-foreground sm:block">
                Reply to comments and DMs automatically.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {/* Home's connection card says it already. */}
            {!(isReady && activeTab === "home") && (
              <span
                className={cn(
                  "rounded-full px-2.5 py-1 text-xs font-medium",
                  isStatusLoading
                    ? "bg-muted text-muted-foreground"
                    : healthLabel.className
                )}
              >
                {isStatusLoading ? "Checking" : healthLabel.label}
              </span>
            )}
            {(!isReady || health === "needs_reconnect") && (
              <Button
                variant="outline"
                onClick={() => setIsConnectOpen(true)}
                tooltip="Connect or reconnect an Instagram professional account"
                aria-label={isReady ? "Reconnect" : "Connect"}
              >
                <Settings2 className="size-4 sm:mr-2" />
                <span className="hidden sm:inline">
                  {isReady ? "Reconnect" : "Connect"}
                </span>
              </Button>
            )}
            {isReady && (
              <Button
                variant="outline"
                onClick={() => syncStatusMutation.mutate()}
                disabled={syncStatusMutation.isPending}
                tooltip="Check the connection and get the latest profile details"
                aria-label="Check connection"
              >
                {syncStatusMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin sm:mr-2" />
                ) : (
                  <RefreshCcw className="size-4 sm:mr-2" />
                )}
                <span className="hidden sm:inline">Check connection</span>
              </Button>
            )}
          </div>
        </div>

        {isReady && (
          <div className="shrink-0 border-b bg-white px-4 py-2 sm:px-5">
            <Tabs
              value={activeTab}
              onValueChange={(value) => setActiveTab(value as InstagramTab)}
            >
              <TabsList className="h-auto flex-wrap justify-start">
                {TABS.map((tab) => (
                  <TabsTrigger key={tab.value} value={tab.value}>
                    {tab.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>
        )}

        {!isReady ? (
          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
            <section className="mx-auto max-w-6xl rounded-xl bg-white p-6 shadow-xs">
              <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
                <div className="flex items-start gap-4">
                  <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-500 to-orange-400 text-white">
                    <Instagram className="size-7" />
                  </div>
                  <div>
                    <h2 className="font-heading text-2xl font-semibold">
                      Connect Instagram first
                    </h2>
                    <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
                      Connect an Instagram professional account to answer DMs
                      and reply to comments automatically. You&apos;ll sign in
                      with Instagram, and we never see your password.
                    </p>
                  </div>
                </div>
                <Button
                  className="cursor-pointer"
                  disabled={isStatusLoading}
                  onClick={() => setIsConnectOpen(true)}
                >
                  <Instagram className="mr-2 size-4" />
                  Connect Instagram
                </Button>
              </div>
            </section>
          </div>
        ) : !enabledForPlan && activeTab !== "settings" ? (
          // Settings stays open: it's where Instagram is disconnected.
          <div className="flex min-h-0 flex-1 items-start justify-center overflow-y-auto p-4 sm:p-5">
            <InstagramPlanCard />
          </div>
        ) : activeTab === "home" ? (
          <InstagramHome
            instagram={instagram}
            onReconnect={() => setIsConnectOpen(true)}
            onCheckAgain={() => syncStatusMutation.mutate()}
            isChecking={syncStatusMutation.isPending}
            onOpenTab={setActiveTab}
          />
        ) : activeTab === "comments" ? (
          <CommentRulesTab
            username={instagram?.username}
            dmAssistantHref={dmAssistantHref}
          />
        ) : activeTab === "dms" ? (
          <InstagramFlowsList username={instagram?.username} />
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
            <div className="mx-auto max-w-7xl">
              <InstagramSettingsTab
                canvases={canvases}
                onOpenMessageFlow={() => setActiveTab("dms")}
                onDisconnect={() => setIsDisconnectOpen(true)}
              />
            </div>
          </div>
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
            <div className="rounded-xl border bg-muted/30 p-4">
              <div className="flex items-start gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 to-orange-400 text-white">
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

function InstagramIndexPageContent() {
  return <InstagramPage />;
}

export default function InstagramIndexPage() {
  return (
    <PermissionGate permission="instagram:manage" feature="Instagram">
      <InstagramIndexPageContent />
    </PermissionGate>
  );
}
