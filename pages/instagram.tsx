"use client";

import {
  Check,
  ExternalLink,
  ImageIcon,
  Instagram,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCcw,
  Search,
  Settings2,
  X
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient
} from "@tanstack/react-query";
import { useRouter } from "next/router";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { toast } from "sonner";

import {
  connectInstagramLogin,
  createInstagramCommentRule,
  deleteInstagramCommentRule,
  disableInstagramCommentRule,
  enableInstagramCommentRule,
  getInstagramCanvases,
  getInstagramCommentRules,
  getInstagramMedia,
  disconnectInstagram,
  getInstagramStatus,
  syncInstagramMedia,
  syncInstagramStatus,
  updateInstagramCommentRule
} from "@/client-api/functions/instagram";
import {
  InstagramCommentRule,
  InstagramCommentRulePayload,
  InstagramMedia,
  InstagramStatusResponse
} from "@/client-api/types/instagram.type";
import { InstagramFlowsList } from "@/components/instagram/InstagramFlowsList";
import { InstagramMediaThumb } from "@/components/instagram/InstagramMediaThumb";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CardGridLoadingSkeleton } from "@/components/ui/loading-skeletons";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ImageWithFallback } from "@/components/shared/ImageWithFallback";
import AppLayout from "@/layouts/AppLayout";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";
import { PermissionGate } from "@/components/common/NoAccess";
import { describeCommentRule, repliesToEveryComment } from "@/lib/commentRules";
import { formatCount, formatWhen } from "@/lib/displayFormat";
import {
  commentRuleProblem,
  connectErrorText,
  connectWarningText,
  DISCONNECT_TEXT,
  LOGIN_EXPIRED_TEXT,
  LOGIN_UNAVAILABLE_TEXT,
  loginErrorText,
  MEDIA_NOT_ELIGIBLE_TEXT,
  mediaShortLabel,
  mediaTypeLabel,
  PROFILE_REFRESH_FAILED_TEXT
} from "@/lib/instagram";
import { MobileMenuButton } from "@/layouts/AppMenuContext";

// Every tab can be linked to with ?tab=.
const URL_TABS = ["profile", "settings", "canvas", "rules", "media"] as const;
type PageTab = (typeof URL_TABS)[number];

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

const formatDate = (date?: string | null) =>
  date ? formatWhen(date) : "Never";

// The server's own sentence, never "Network Error" or a status code.
const getErrorMessage = (
  error: unknown,
  fallback = "That didn't work. Please try again."
) =>
  (error as { response?: { data?: { message?: string } } }).response?.data
    ?.message || fallback;

const emptyRule: InstagramCommentRulePayload = {
  name: "",
  status: "enabled",
  scope: "all_media",
  keywordMode: "any",
  keywords: [],
  publicReplyText: "",
  privateReplyText: "",
  sendPublicReply: true,
  sendPrivateReply: true,
  cooldownSeconds: 0,
  mediaIds: []
};

const INSTAGRAM_MEDIA_PAGE_SIZE = 36;
const INSTAGRAM_RULES_PAGE_SIZE = 30;

export function InstagramPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const mediaLoadMoreRef = useRef<HTMLDivElement | null>(null);
  const rulesLoadMoreRef = useRef<HTMLDivElement | null>(null);
  const ruleMediaLoadMoreRef = useRef<HTMLDivElement | null>(null);
  const activeOrganization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const activeOrgId = activeOrganization?._id;
  // The tab lives in the URL (?tab=settings) so refresh and back keep it.
  const [urlTab, setUrlTab] = useQueryState(
    "tab",
    parseAsStringLiteral(URL_TABS).withDefault("profile")
  );
  const activeTab: PageTab = urlTab;
  const setActiveTab = useCallback(
    (tab: PageTab) => void setUrlTab(tab),
    [setUrlTab]
  );
  const [isConnectOpen, setIsConnectOpen] = useState(false);
  const [isDisconnectOpen, setIsDisconnectOpen] = useState(false);
  // Searches go out a moment after typing stops.
  const [mediaSearchInput, setMediaSearchInput] = useState("");
  const [mediaSearch, setMediaSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(
      () => setMediaSearch(mediaSearchInput.trim()),
      300
    );
    return () => clearTimeout(timer);
  }, [mediaSearchInput]);
  const [mediaTypeFilter, setMediaTypeFilter] = useState("all");
  // The post picker has its own search, apart from the Posts tab's.
  const [pickerSearchInput, setPickerSearchInput] = useState("");
  const [pickerSearch, setPickerSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(
      () => setPickerSearch(pickerSearchInput.trim()),
      300
    );
    return () => clearTimeout(timer);
  }, [pickerSearchInput]);
  // Posts seen so far, so a chosen post shows its caption, not its id.
  const [knownMedia, setKnownMedia] = useState<Record<string, InstagramMedia>>(
    {}
  );
  const [ruleDraft, setRuleDraft] =
    useState<InstagramCommentRulePayload>(emptyRule);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [isRuleDialogOpen, setIsRuleDialogOpen] = useState(false);
  const [keywordInput, setKeywordInput] = useState("");
  const [isRuleMediaPickerOpen, setIsRuleMediaPickerOpen] = useState(false);
  const [ruleToArchive, setRuleToArchive] =
    useState<InstagramCommentRule | null>(null);
  const [pendingRuleMediaIds, setPendingRuleMediaIds] = useState<string[]>([]);
  const handledLoginCodeRef = useRef("");

  const { data: statusData, isLoading: isStatusLoading } = useQuery({
    queryKey: ["instagram-status", activeOrgId],
    queryFn: getInstagramStatus,
    enabled: Boolean(activeOrgId)
  });
  const instagram = statusData?.data.instagram;
  const isReady = instagram?.status === "ready";
  const enabledForPlan = statusData?.data.enabledForPlan !== false;
  // The Settings tab checks whether a flow is switched on.
  const { data: canvasesData } = useQuery({
    queryKey: ["instagram-canvases", activeOrgId],
    queryFn: getInstagramCanvases,
    enabled: Boolean(activeOrgId && isReady)
  });
  const canvases = useMemo(
    () => canvasesData?.data.canvases || [],
    [canvasesData?.data.canvases]
  );
  const {
    data: mediaData,
    isLoading: isMediaLoading,
    isFetchingNextPage: isFetchingMoreMedia,
    hasNextPage: hasMoreMedia,
    fetchNextPage: fetchMoreMedia
  } = useInfiniteQuery({
    queryKey: ["instagram-media", activeOrgId, mediaSearch, mediaTypeFilter],
    queryFn: ({ pageParam }) =>
      getInstagramMedia({
        page: pageParam,
        limit: INSTAGRAM_MEDIA_PAGE_SIZE,
        search: mediaSearch,
        mediaType: mediaTypeFilter
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const pagination = lastPage.data.pagination;
      return pagination.page < pagination.pages
        ? pagination.page + 1
        : undefined;
    },
    enabled: Boolean(activeOrgId && isReady && activeTab === "media")
  });
  const {
    data: pickerData,
    isLoading: isPickerLoading,
    isFetchingNextPage: isFetchingMorePicker,
    hasNextPage: hasMorePicker,
    fetchNextPage: fetchMorePicker
  } = useInfiniteQuery({
    queryKey: ["instagram-media", activeOrgId, "picker", pickerSearch],
    queryFn: ({ pageParam }) =>
      getInstagramMedia({
        page: pageParam,
        limit: INSTAGRAM_MEDIA_PAGE_SIZE,
        search: pickerSearch
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const pagination = lastPage.data.pagination;
      return pagination.page < pagination.pages
        ? pagination.page + 1
        : undefined;
    },
    enabled: Boolean(activeOrgId && isReady && isRuleMediaPickerOpen)
  });
  const {
    data: rulesData,
    isLoading: isRulesLoading,
    isFetchingNextPage: isFetchingMoreRules,
    hasNextPage: hasMoreRules,
    fetchNextPage: fetchMoreRules
  } = useInfiniteQuery({
    queryKey: ["instagram-comment-rules", activeOrgId],
    queryFn: ({ pageParam }) =>
      getInstagramCommentRules({
        page: pageParam,
        limit: INSTAGRAM_RULES_PAGE_SIZE
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const pagination = lastPage.data.pagination;
      return pagination.page < pagination.pages
        ? pagination.page + 1
        : undefined;
    },
    enabled: Boolean(activeOrgId && isReady)
  });

  const rules = useMemo(() => {
    const uniqueRules = new Map<string, InstagramCommentRule>();
    rulesData?.pages
      .flatMap((page) => page.data.rules || [])
      .forEach((rule) => uniqueRules.set(rule._id, rule));
    return Array.from(uniqueRules.values());
  }, [rulesData?.pages]);
  const media = useMemo(() => {
    const uniqueMedia = new Map<string, InstagramMedia>();
    mediaData?.pages
      .flatMap((page) => page.data.media || [])
      .forEach((item) => uniqueMedia.set(item._id, item));
    return Array.from(uniqueMedia.values());
  }, [mediaData?.pages]);
  const pickerMedia = useMemo(() => {
    const uniqueMedia = new Map<string, InstagramMedia>();
    pickerData?.pages
      .flatMap((page) => page.data.media || [])
      .forEach((item) => uniqueMedia.set(item._id, item));
    return Array.from(uniqueMedia.values());
  }, [pickerData?.pages]);
  useEffect(() => {
    const sentinel = rulesLoadMoreRef.current;
    if (!sentinel || !hasMoreRules || activeTab !== "rules") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !isFetchingMoreRules) {
          fetchMoreRules();
        }
      },
      { rootMargin: "200px 0px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [activeTab, fetchMoreRules, hasMoreRules, isFetchingMoreRules]);

  useEffect(() => {
    const sentinel = activeTab === "media" ? mediaLoadMoreRef.current : null;
    if (!sentinel || !hasMoreMedia) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !isFetchingMoreMedia) {
          fetchMoreMedia();
        }
      },
      { rootMargin: "200px 0px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [activeTab, fetchMoreMedia, hasMoreMedia, isFetchingMoreMedia]);

  useEffect(() => {
    const sentinel = isRuleMediaPickerOpen
      ? ruleMediaLoadMoreRef.current
      : null;
    if (!sentinel || !hasMorePicker) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !isFetchingMorePicker) {
          fetchMorePicker();
        }
      },
      { rootMargin: "200px 0px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    fetchMorePicker,
    hasMorePicker,
    isFetchingMorePicker,
    isRuleMediaPickerOpen
  ]);

  // Wait for the status before bouncing, or a refresh on ?tab=settings
  // would always land on Profile.
  useEffect(() => {
    if (!isStatusLoading && !isReady && activeTab !== "profile") {
      setActiveTab("profile");
    }
  }, [activeTab, isReady, isStatusLoading, setActiveTab]);

  useEffect(() => {
    if (!isReady) return;
    setIsConnectOpen(false);
    sessionStorage.removeItem(INSTAGRAM_LOGIN_STATE_KEY);
    sessionStorage.removeItem(INSTAGRAM_LOGIN_REDIRECT_KEY);
  }, [isReady]);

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
      queryClient.invalidateQueries({ queryKey: ["instagram-status"] });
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

  const syncStatusMutation = useMutation({
    mutationFn: syncInstagramStatus,
    meta: { showToast: false },
    onSuccess: (response) => {
      if (response.data.profileSyncError) {
        toast.error(PROFILE_REFRESH_FAILED_TEXT);
      } else {
        toast.success("Profile refreshed.");
      }
      queryClient.invalidateQueries({ queryKey: ["instagram-status"] });
    },
    onError: (error) => toast.error(getErrorMessage(error))
  });

  const disconnectMutation = useMutation({
    mutationFn: disconnectInstagram,
    meta: { showToast: false },
    onSuccess: (response) => {
      // Write the now-disconnected config straight into the status cache so
      // the Profile tab drops to the Connect flow at once instead of showing
      // the old profile card until the refetch lands.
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
      queryClient.invalidateQueries({ queryKey: ["instagram-status"] });
      setIsDisconnectOpen(false);
      setActiveTab("profile");
      toast.success("Instagram disconnected.");
    },
    onError: (error) =>
      toast.error(getErrorMessage(error, "Couldn't disconnect Instagram."))
  });

  const syncMediaMutation = useMutation({
    mutationFn: () => syncInstagramMedia({ limit: 50 }),
    meta: { showToast: false },
    onSuccess: (data) => {
      const count = data.data.synced || 0;
      toast.success(
        count
          ? `Got ${formatCount(count)} post${count === 1 ? "" : "s"} from Instagram.`
          : "Your posts are up to date."
      );
      queryClient.invalidateQueries({ queryKey: ["instagram-media"] });
    },
    onError: (error) => toast.error(getErrorMessage(error))
  });

  const saveRuleMutation = useMutation({
    mutationFn: () =>
      editingRuleId
        ? updateInstagramCommentRule({
            ruleId: editingRuleId,
            payload: ruleDraft
          })
        : createInstagramCommentRule(ruleDraft),
    meta: { showToast: false },
    onSuccess: () => {
      toast.success(
        editingRuleId
          ? "Comment automation updated"
          : "Comment automation created"
      );
      setRuleDraft(emptyRule);
      setEditingRuleId(null);
      setKeywordInput("");
      setIsRuleDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["instagram-comment-rules"] });
    },
    onError: (error) => toast.error(getErrorMessage(error))
  });

  const ruleStatusMutation = useMutation({
    mutationFn: ({
      ruleId,
      action
    }: {
      ruleId: string;
      action: "enable" | "disable" | "delete";
    }) => {
      if (action === "enable") return enableInstagramCommentRule(ruleId);
      if (action === "disable") return disableInstagramCommentRule(ruleId);
      return deleteInstagramCommentRule(ruleId);
    },
    meta: { showToast: false },
    onSuccess: (_response, variables) => {
      if (variables.action === "delete") {
        setRuleToArchive(null);
        toast.success("Comment automation deleted.");
      }
      queryClient.invalidateQueries({ queryKey: ["instagram-comment-rules"] });
    },
    onError: (error) => toast.error(getErrorMessage(error))
  });

  const rememberMedia = (items: InstagramMedia[] = []) =>
    setKnownMedia((current) => ({
      ...current,
      ...Object.fromEntries(items.map((item) => [item.mediaId, item]))
    }));

  const editRule = (rule: InstagramCommentRule) => {
    rememberMedia(rule.media);
    setEditingRuleId(rule._id);
    setRuleDraft({
      name: rule.name,
      status: rule.status,
      scope: rule.scope,
      mediaIds: rule.mediaIds,
      keywordMode: rule.keywordMode,
      keywords: rule.keywords,
      publicReplyText: rule.publicReplyText || "",
      privateReplyText: rule.privateReplyText || "",
      sendPublicReply: rule.sendPublicReply,
      sendPrivateReply: rule.sendPrivateReply,
      cooldownSeconds: rule.cooldownSeconds
    });
    setKeywordInput("");
    setIsRuleDialogOpen(true);
  };

  const openNewRule = () => {
    setEditingRuleId(null);
    setRuleDraft({ ...emptyRule, mediaIds: [], keywords: [] });
    setKeywordInput("");
    setIsRuleDialogOpen(true);
  };

  const closeRuleDialog = () => {
    setIsRuleDialogOpen(false);
    setIsRuleMediaPickerOpen(false);
    setEditingRuleId(null);
    setRuleDraft({ ...emptyRule, mediaIds: [], keywords: [] });
    setKeywordInput("");
  };

  const addKeyword = () => {
    const keyword = keywordInput.trim();
    if (!keyword) return;
    const exists = (ruleDraft.keywords || []).some(
      (item) => item.toLowerCase() === keyword.toLowerCase()
    );
    if (exists) {
      toast.error("That keyword is already added.");
      return;
    }
    setRuleDraft((draft) => ({
      ...draft,
      keywords: [...(draft.keywords || []), keyword]
    }));
    setKeywordInput("");
  };

  const openRuleMediaPicker = () => {
    setPendingRuleMediaIds([...(ruleDraft.mediaIds || [])]);
    setPickerSearchInput("");
    setIsRuleMediaPickerOpen(true);
  };

  const confirmRuleMediaSelection = () => {
    rememberMedia(
      pickerMedia.filter((item) => pendingRuleMediaIds.includes(item.mediaId))
    );
    setRuleDraft((draft) => ({
      ...draft,
      mediaIds: pendingRuleMediaIds
    }));
    setIsRuleMediaPickerOpen(false);
  };

  const submitRule = () => {
    const error = commentRuleProblem(ruleDraft);
    if (error) {
      toast.error(error);
      return;
    }
    saveRuleMutation.mutate();
  };

  const renderProfile = () => (
    <div className="min-h-0 flex-1 overflow-y-auto p-5">
      <div className="mx-auto max-w-6xl space-y-5">
        {!isReady ? (
          <section className="rounded-xl bg-white p-6 shadow-xs">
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
                <Instagram className="mr-2 size-4" />
                Connect Instagram
              </Button>
            </div>
          </section>
        ) : (
          <>
            <section className="overflow-hidden rounded-xl bg-white shadow-xs">
              <div className="h-28 bg-gradient-to-r from-pink-500 via-rose-500 to-orange-400" />
              <div className="flex flex-col gap-4 px-5 pb-5 sm:flex-row sm:items-end sm:justify-between">
                <div className="-mt-10 flex items-end gap-4">
                  <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-4 border-white bg-pink-50 text-pink-600 shadow-sm">
                    <ImageWithFallback
                      src={instagram?.profilePictureUrl}
                      alt={instagram?.username || "Instagram profile"}
                      className="size-full object-cover"
                      fallback={<Instagram className="size-10" />}
                    />
                  </div>
                  <div className="pb-1">
                    <h2 className="font-heading text-2xl font-semibold">
                      {instagram?.name ||
                        instagram?.username ||
                        "Instagram profile"}
                    </h2>
                    {instagram?.username && (
                      <p className="text-sm text-muted-foreground">
                        @{instagram.username}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </section>

            <section className="grid gap-4 md:grid-cols-3">
              {[
                ["Followers", instagram?.followersCount ?? 0],
                ["Following", instagram?.followsCount ?? 0],
                ["Media", instagram?.mediaCount ?? 0]
              ].map(([label, value]) => (
                <div
                  key={String(label)}
                  className="rounded-lg bg-white p-4 shadow-xs"
                >
                  <p className="text-sm text-muted-foreground">
                    {String(label)}
                  </p>
                  <p className="mt-2 font-heading text-3xl font-semibold tabular-nums">
                    {formatCount(Number(value))}
                  </p>
                </div>
              ))}
            </section>

            <section className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
              <div className="rounded-lg bg-white p-5 shadow-xs">
                <h3 className="font-semibold">Profile details</h3>
                <div className="mt-4 space-y-4 text-sm">
                  <div>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">
                      Bio
                    </p>
                    <p className="mt-1 whitespace-pre-wrap">
                      {instagram?.biography || "No biography synced yet."}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">
                      Website
                    </p>
                    {instagram?.website ? (
                      <a
                        href={instagram.website}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex items-center gap-1 break-all text-primary hover:underline"
                      >
                        {instagram.website}
                        <ExternalLink className="size-3.5" />
                      </a>
                    ) : (
                      <p className="mt-1 text-muted-foreground">
                        Not available
                      </p>
                    )}
                  </div>
                </div>
              </div>
              <div className="rounded-lg bg-white p-5 shadow-xs">
                <h3 className="font-semibold">Connection</h3>
                <div className="mt-4 space-y-3 text-sm">
                  {[
                    [
                      "Account",
                      instagram?.username ? `@${instagram.username}` : ""
                    ],
                    ["Connected", formatDate(instagram?.connectedAt)],
                    [
                      "Profile updated",
                      formatDate(instagram?.lastProfileSyncAt)
                    ],
                    ["Last checked", formatDate(instagram?.lastHealthCheckAt)]
                  ].map(([label, value]) => (
                    <div
                      key={String(label)}
                      className="flex justify-between gap-4"
                    >
                      <span className="text-muted-foreground">
                        {String(label)}
                      </span>
                      <span className="max-w-[55%] truncate text-right font-medium">
                        {String(value || "-")}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );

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
              <h1 className="truncate text-lg font-semibold">
                Instagram Automation
              </h1>
              <p className="hidden text-xs text-muted-foreground sm:block">
                Message flows, media and comment automations.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Badge
              variant={isReady ? "default" : "outline"}
              className={cn(isReady && "bg-emerald-600")}
            >
              {isStatusLoading
                ? "Checking"
                : isReady
                  ? "Ready"
                  : "Not connected"}
            </Badge>
            {!isReady && (
              <Button
                variant="outline"
                onClick={() => setIsConnectOpen(true)}
                tooltip="Connect or reconnect an Instagram professional account"
                aria-label="Connect"
              >
                <Settings2 className="size-4 sm:mr-2" />
                <span className="hidden sm:inline">Connect</span>
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => syncStatusMutation.mutate()}
              disabled={!isReady || syncStatusMutation.isPending}
              tooltip="Get the latest profile details from Instagram"
              aria-label="Refresh profile"
            >
              {syncStatusMutation.isPending ? (
                <Loader2 className="size-4 animate-spin sm:mr-2" />
              ) : (
                <RefreshCcw className="size-4 sm:mr-2" />
              )}
              <span className="hidden sm:inline">Refresh profile</span>
            </Button>
          </div>
        </div>

        <div className="shrink-0 border-b bg-white px-4 py-2 sm:px-5">
          <Tabs
            value={activeTab}
            onValueChange={(value) => {
              if (value !== "profile" && !isReady) {
                setActiveTab("profile");
                toast.error("Connect Instagram first.");
                return;
              }
              setActiveTab(value as PageTab);
            }}
          >
            <TabsList className="h-auto flex-wrap justify-start">
              <TabsTrigger value="profile">Profile</TabsTrigger>
              <TabsTrigger value="settings" disabled={!isReady}>
                Settings
              </TabsTrigger>
              <TabsTrigger value="canvas" disabled={!isReady}>
                Flows
              </TabsTrigger>
              <TabsTrigger value="rules" disabled={!isReady}>
                Comment Automation
              </TabsTrigger>
              <TabsTrigger value="media" disabled={!isReady}>
                Posts
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {(activeTab === "canvas" || activeTab === "rules") &&
          isReady &&
          !enabledForPlan && (
            <div className="border-b bg-amber-50 px-5 py-2 text-xs text-amber-800">
              Your current plan doesn&apos;t include Instagram automation. You
              can keep building flows, but saving and applying changes will be
              blocked until you upgrade.
            </div>
          )}

        {activeTab === "profile" && renderProfile()}

        {activeTab === "canvas" && isReady && (
          <InstagramFlowsList username={instagram?.username} />
        )}

        {activeTab === "settings" && isReady && (
          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            <div className="mx-auto max-w-7xl">
              <InstagramSettingsTab
                canvases={canvases}
                onOpenMessageFlow={() => setActiveTab("canvas")}
                onDisconnect={() => setIsDisconnectOpen(true)}
              />
            </div>
          </div>
        )}

        {activeTab === "rules" && isReady && (
          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            <div className="mx-auto max-w-7xl space-y-5">
              <div className="flex flex-col gap-4 rounded-xl bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-heading text-2xl font-semibold">
                    Comment automations
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Trigger public replies and private DMs from matching
                    Instagram comments.
                  </p>
                </div>
                <Button
                  onClick={openNewRule}
                  title="Create a new Instagram comment automation"
                >
                  <Plus className="size-4" />
                  Add comment automation
                </Button>
              </div>

              <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
                {isRulesLoading ? (
                  <div className="lg:col-span-2 xl:col-span-3">
                    <CardGridLoadingSkeleton
                      count={6}
                      className="lg:grid-cols-2 xl:grid-cols-3"
                    />
                  </div>
                ) : rules.length ? (
                  rules.map((rule) => (
                    <div
                      key={rule._id}
                      className="group flex flex-col rounded-xl border bg-white p-5 shadow-xs transition hover:border-primary/40 hover:shadow-md"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="mb-2 flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                            <MessageCircle className="size-5" />
                          </div>
                          <h3 className="truncate font-heading text-lg font-semibold">
                            {rule.name}
                          </h3>
                          <p className="mt-1 text-sm text-muted-foreground">
                            {describeCommentRule(rule)}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <Switch
                            checked={rule.status === "enabled"}
                            disabled={
                              ruleStatusMutation.isPending &&
                              ruleStatusMutation.variables?.ruleId === rule._id
                            }
                            onCheckedChange={(checked) =>
                              ruleStatusMutation.mutate({
                                ruleId: rule._id,
                                action: checked ? "enable" : "disable"
                              })
                            }
                            aria-label={`${rule.status === "enabled" ? "Pause" : "Activate"} ${rule.name}`}
                            title={`${rule.status === "enabled" ? "Pause" : "Activate"} this comment automation`}
                          />
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {rule.status === "enabled" ? "Active" : "Paused"}
                          </span>
                        </div>
                      </div>
                      <div className="mt-5 flex min-h-7 flex-wrap gap-1.5">
                        {(rule.keywords || []).map((keyword) => (
                          <Badge key={keyword} variant="secondary">
                            {keyword}
                          </Badge>
                        ))}
                        {repliesToEveryComment(rule) && (
                          <span className="rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-900">
                            No keywords, so every comment gets a reply.
                          </span>
                        )}
                      </div>
                      <div className="mt-5 grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded-lg bg-muted/40 p-2.5">
                          <p className="text-muted-foreground">Match</p>
                          <p className="mt-0.5 font-medium">
                            {repliesToEveryComment(rule)
                              ? "Every comment"
                              : (rule.keywords || []).length === 1
                                ? "The keyword"
                                : rule.keywordMode === "all"
                                  ? "All keywords"
                                  : "Any keyword"}
                          </p>
                        </div>
                        <div className="rounded-lg bg-muted/40 p-2.5">
                          <p className="text-muted-foreground">Replies</p>
                          <p className="mt-0.5 font-medium">
                            {rule.sendPublicReply && rule.sendPrivateReply
                              ? "Public + DM"
                              : rule.sendPublicReply
                                ? "Public"
                                : "Private DM"}
                          </p>
                        </div>
                      </div>
                      <div className="mt-auto flex items-center justify-between gap-2 pt-5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => editRule(rule)}
                          title="Edit this comment automation"
                        >
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive"
                          onClick={() => setRuleToArchive(rule)}
                          title="Delete this comment automation"
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-dashed bg-white p-12 text-center lg:col-span-2 xl:col-span-3">
                    <MessageCircle className="mx-auto size-9 text-primary" />
                    <p className="mt-3 font-medium">
                      No comment automations yet
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Create one to automatically respond to matching comments.
                    </p>
                    <Button className="mt-4" onClick={openNewRule}>
                      <Plus className="size-4" />
                      Add comment automation
                    </Button>
                  </div>
                )}
              </div>
              <div ref={rulesLoadMoreRef} className="h-px" />
              {isFetchingMoreRules && (
                <CardGridLoadingSkeleton
                  count={3}
                  className="lg:grid-cols-2 xl:grid-cols-3"
                />
              )}
              {!hasMoreRules && rules.length > 0 && (
                <p className="text-center text-xs text-muted-foreground">
                  That&apos;s all your comment automations.
                </p>
              )}
            </div>
          </div>
        )}

        {activeTab === "media" && isReady && (
          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold">Your posts</h2>
                <p className="text-sm text-muted-foreground">
                  Posts and reels you can use in comment automations.
                </p>
              </div>
              <Button
                onClick={() => syncMediaMutation.mutate()}
                disabled={syncMediaMutation.isPending}
                tooltip="Get your latest posts and reels from Instagram"
              >
                {syncMediaMutation.isPending ? (
                  <Loader2 className="mr-2 size-4 animate-spin" />
                ) : (
                  <RefreshCcw className="mr-2 size-4" />
                )}
                Get latest posts
              </Button>
            </div>
            <div className="mb-4 flex flex-wrap gap-3">
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="pl-9"
                  value={mediaSearchInput}
                  onChange={(event) => setMediaSearchInput(event.target.value)}
                  placeholder="Search captions"
                  aria-label="Search your posts"
                />
              </div>
              <Select
                value={mediaTypeFilter}
                onValueChange={setMediaTypeFilter}
              >
                <SelectTrigger className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  <SelectItem value="IMAGE">Photos</SelectItem>
                  <SelectItem value="VIDEO">Videos and reels</SelectItem>
                  <SelectItem value="CAROUSEL_ALBUM">Carousels</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {isMediaLoading ? (
              <CardGridLoadingSkeleton
                count={8}
                className="lg:grid-cols-3 xl:grid-cols-4"
              />
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {media.map((item) => (
                    <InstagramMediaCard key={item.mediaId} item={item} />
                  ))}
                </div>
                <div ref={mediaLoadMoreRef} className="h-px" />
                {isFetchingMoreMedia && (
                  <CardGridLoadingSkeleton
                    count={4}
                    className="lg:grid-cols-3 xl:grid-cols-4"
                  />
                )}
                {!hasMoreMedia && media.length > 0 && (
                  <p className="mt-4 text-center text-xs text-muted-foreground">
                    That&apos;s all your Instagram posts.
                  </p>
                )}
              </>
            )}
          </div>
        )}
      </div>

      <AlertDialog
        open={Boolean(ruleToArchive)}
        onOpenChange={(open) => {
          if (!open && !ruleStatusMutation.isPending) setRuleToArchive(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this comment automation?</AlertDialogTitle>
            <AlertDialogDescription>
              {ruleToArchive ? `“${ruleToArchive.name}”` : "This automation"}{" "}
              stops replying to comments and is removed from this list.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={ruleStatusMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={ruleStatusMutation.isPending || !ruleToArchive}
              onClick={(event) => {
                event.preventDefault();
                if (!ruleToArchive) return;
                ruleStatusMutation.mutate({
                  ruleId: ruleToArchive._id,
                  action: "delete"
                });
              }}
            >
              {ruleStatusMutation.isPending && (
                <Loader2 className="size-4 animate-spin" />
              )}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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

      <Dialog
        open={isRuleDialogOpen}
        onOpenChange={(open) => {
          if (!open) closeRuleDialog();
        }}
      >
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {editingRuleId
                ? "Edit comment automation"
                : "Add comment automation"}
            </DialogTitle>
            <DialogDescription>
              Choose where comments are matched and what Instagram should send
              when a keyword is found.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 py-1">
            <div className="space-y-2">
              <Label>Automation name</Label>
              <Input
                value={ruleDraft.name}
                placeholder="Auto-reply to pricing comments"
                onChange={(event) =>
                  setRuleDraft((draft) => ({
                    ...draft,
                    name: event.target.value
                  }))
                }
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Scope</Label>
                <Select
                  value={ruleDraft.scope}
                  onValueChange={(value) =>
                    setRuleDraft((draft) => ({
                      ...draft,
                      scope: value as InstagramCommentRulePayload["scope"]
                    }))
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all_media">All media</SelectItem>
                    <SelectItem value="specific_media">
                      Specific media
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Keyword match</Label>
                <Select
                  value={ruleDraft.keywordMode}
                  onValueChange={(value) =>
                    setRuleDraft((draft) => ({
                      ...draft,
                      keywordMode:
                        value as InstagramCommentRulePayload["keywordMode"]
                    }))
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">Any keyword</SelectItem>
                    <SelectItem value="all">All keywords</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {ruleDraft.scope === "specific_media" && (
              <div className="rounded-xl border bg-muted/20 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <Label>Instagram posts</Label>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {(ruleDraft.mediaIds || []).length
                        ? `${ruleDraft.mediaIds?.length} post${ruleDraft.mediaIds?.length === 1 ? "" : "s"} selected`
                        : "Choose the posts this automation should watch."}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={openRuleMediaPicker}
                    title="Open the Instagram post selector"
                  >
                    <ImageIcon className="size-4" />
                    Choose posts
                  </Button>
                </div>
                {!!ruleDraft.mediaIds?.length && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {ruleDraft.mediaIds.map((mediaId) => {
                      const selectedMedia = knownMedia[mediaId];
                      return (
                        <Badge
                          key={mediaId}
                          variant="secondary"
                          className="max-w-56 gap-1.5"
                        >
                          <span className="truncate">
                            {mediaShortLabel(selectedMedia)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setRuleDraft((draft) => ({
                                ...draft,
                                mediaIds: (draft.mediaIds || []).filter(
                                  (item) => item !== mediaId
                                )
                              }))
                            }
                            aria-label="Remove selected post"
                            title="Remove this post"
                          >
                            <X className="size-3" />
                          </button>
                        </Badge>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label>Keywords</Label>
              {!!ruleDraft.keywords?.length && (
                <div className="flex flex-wrap gap-2 rounded-xl border bg-muted/30 p-3">
                  {ruleDraft.keywords.map((keyword) => (
                    <Badge key={keyword} className="gap-1.5">
                      {keyword}
                      <button
                        type="button"
                        onClick={() =>
                          setRuleDraft((draft) => ({
                            ...draft,
                            keywords: (draft.keywords || []).filter(
                              (item) => item !== keyword
                            )
                          }))
                        }
                        aria-label={`Remove ${keyword}`}
                        title={`Remove ${keyword}`}
                      >
                        <X className="size-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <Input
                  value={keywordInput}
                  placeholder="Write a keyword and press Enter"
                  onChange={(event) => setKeywordInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === ",") {
                      event.preventDefault();
                      addKeyword();
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={addKeyword}
                  disabled={!keywordInput.trim()}
                  title="Add this keyword"
                >
                  <Plus className="size-4" />
                  Add
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Each keyword is matched on its own.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">Public reply</p>
                    <p className="text-xs text-muted-foreground">
                      Reply below the matching comment.
                    </p>
                  </div>
                  <Switch
                    checked={Boolean(ruleDraft.sendPublicReply)}
                    onCheckedChange={(checked) =>
                      setRuleDraft((draft) => ({
                        ...draft,
                        sendPublicReply: checked
                      }))
                    }
                    title="Toggle the public comment reply"
                  />
                </div>
                {ruleDraft.sendPublicReply && (
                  <Textarea
                    className="mt-3 max-h-[220px] overflow-y-auto"
                    value={ruleDraft.publicReplyText}
                    maxLength={2200}
                    placeholder="Check your messages!"
                    onChange={(event) =>
                      setRuleDraft((draft) => ({
                        ...draft,
                        publicReplyText: event.target.value
                      }))
                    }
                  />
                )}
              </div>
              <div className="rounded-xl border p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">Private DM</p>
                    <p className="text-xs text-muted-foreground">
                      Send a private Instagram message.
                    </p>
                  </div>
                  <Switch
                    checked={Boolean(ruleDraft.sendPrivateReply)}
                    onCheckedChange={(checked) =>
                      setRuleDraft((draft) => ({
                        ...draft,
                        sendPrivateReply: checked
                      }))
                    }
                    title="Toggle the private Instagram message"
                  />
                </div>
                {ruleDraft.sendPrivateReply && (
                  <Textarea
                    className="mt-3 max-h-[220px] overflow-y-auto"
                    value={ruleDraft.privateReplyText}
                    maxLength={1000}
                    placeholder="Here are the details you asked for..."
                    onChange={(event) =>
                      setRuleDraft((draft) => ({
                        ...draft,
                        privateReplyText: event.target.value
                      }))
                    }
                  />
                )}
              </div>
            </div>

            <div className="max-w-52 space-y-2">
              <Label>Cooldown seconds</Label>
              <Input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={String(ruleDraft.cooldownSeconds || 0)}
                onChange={(event) =>
                  setRuleDraft((draft) => ({
                    ...draft,
                    cooldownSeconds: Number(
                      event.target.value.replace(/\D/g, "")
                    )
                  }))
                }
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={closeRuleDialog}>
              Cancel
            </Button>
            <Button onClick={submitRule} disabled={saveRuleMutation.isPending}>
              {saveRuleMutation.isPending && (
                <Loader2 className="size-4 animate-spin" />
              )}
              {editingRuleId ? "Update automation" : "Create automation"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={isRuleMediaPickerOpen}
        onOpenChange={setIsRuleMediaPickerOpen}
      >
        <DialogContent className="max-h-[92vh] overflow-hidden sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle>Choose Instagram posts</DialogTitle>
            <DialogDescription>
              Pick the posts this automation watches.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                value={pickerSearchInput}
                onChange={(event) => setPickerSearchInput(event.target.value)}
                placeholder="Search captions"
                aria-label="Search posts to choose"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => syncMediaMutation.mutate()}
              disabled={syncMediaMutation.isPending}
            >
              {syncMediaMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RefreshCcw className="size-4" />
              )}
              Get latest posts
            </Button>
          </div>
          <div className="max-h-[56vh] overflow-y-auto pr-1">
            {isPickerLoading ? (
              <CardGridLoadingSkeleton
                count={8}
                className="md:grid-cols-3 lg:grid-cols-4"
              />
            ) : pickerMedia.length ? (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
                {pickerMedia.map((item) => {
                  const selected = pendingRuleMediaIds.includes(item.mediaId);
                  const eligible = item.isCommentAutomationEligible !== false;
                  return (
                    <button
                      key={item.mediaId}
                      type="button"
                      disabled={!eligible}
                      onClick={() =>
                        setPendingRuleMediaIds((current) =>
                          selected
                            ? current.filter(
                                (mediaId) => mediaId !== item.mediaId
                              )
                            : [...current, item.mediaId]
                        )
                      }
                      className={cn(
                        "relative overflow-hidden rounded-xl border-2 bg-white text-left transition",
                        selected
                          ? "border-primary ring-2 ring-primary/20"
                          : "border-transparent hover:border-primary/40",
                        !eligible && "cursor-not-allowed opacity-50"
                      )}
                      aria-pressed={selected}
                      title={
                        eligible
                          ? selected
                            ? "Remove this post from the selection"
                            : "Choose this post"
                          : MEDIA_NOT_ELIGIBLE_TEXT
                      }
                    >
                      <div className="aspect-square bg-muted">
                        <InstagramMediaThumb item={item} />
                      </div>
                      <div className="p-3">
                        <p className="line-clamp-2 text-sm">
                          {item.caption || "No caption"}
                        </p>
                        {!eligible && (
                          <p className="mt-1 text-xs text-amber-800">
                            {MEDIA_NOT_ELIGIBLE_TEXT}
                          </p>
                        )}
                      </div>
                      {selected && (
                        <span className="absolute right-2 top-2 flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md">
                          <Check className="size-4" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
                {pickerSearch
                  ? `No post matches “${pickerSearch}”.`
                  : "No posts yet. Use Get latest posts to bring them in from Instagram."}
              </div>
            )}
            <div ref={ruleMediaLoadMoreRef} className="h-px" />
            {isFetchingMorePicker && (
              <CardGridLoadingSkeleton
                count={4}
                className="md:grid-cols-3 lg:grid-cols-4"
              />
            )}
            {!hasMorePicker && pickerMedia.length > 0 && (
              <p className="py-3 text-center text-xs text-muted-foreground">
                That&apos;s all your Instagram posts.
              </p>
            )}
          </div>
          <DialogFooter className="items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              {pendingRuleMediaIds.length} selected
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setIsRuleMediaPickerOpen(false)}
              >
                Cancel
              </Button>
              <Button onClick={confirmRuleMediaSelection}>Done</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isConnectOpen} onOpenChange={setIsConnectOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Connect Instagram</DialogTitle>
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
                    can answer for you.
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

function InstagramMediaCard({ item }: { item: InstagramMedia }) {
  const comments = item.commentsCount || 0;
  return (
    <div className="overflow-hidden rounded-xl border bg-white shadow-xs">
      <div className="aspect-square bg-muted">
        <InstagramMediaThumb item={item} iconClassName="size-10" />
      </div>
      <div className="p-3">
        <div className="flex items-center justify-between gap-2">
          <Badge variant="secondary">{mediaTypeLabel(item)}</Badge>
          {item.permalink && (
            <a
              href={item.permalink}
              target="_blank"
              rel="noreferrer"
              aria-label="Open on Instagram"
              title="Open on Instagram"
              className="cursor-pointer text-muted-foreground hover:text-primary"
            >
              <ExternalLink className="size-4" />
            </a>
          )}
        </div>
        <p className="mt-2 line-clamp-2 text-sm">
          {item.caption || "No caption"}
        </p>
        <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {formatCount(comments)} comment{comments === 1 ? "" : "s"}
          </span>
          <span>{formatDate(item.timestamp)}</span>
        </div>
        {item.isCommentAutomationEligible === false && (
          <div className="mt-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
            {MEDIA_NOT_ELIGIBLE_TEXT}
          </div>
        )}
      </div>
    </div>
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
