import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Circle,
  CreditCard,
  Loader2,
  RefreshCw,
  Send,
  Smartphone,
  Target,
  Users,
  Gauge
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/router";
import Script from "next/script";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { toast } from "sonner";

import { getDashboardAnalytics } from "@/client-api/functions/analytics";
import { listCampaigns } from "@/client-api/functions/campaigns";
import {
  connectMetaEmbeddedSignup,
  getAiTokenUsage,
  getWhatsAppOutboundReadiness,
  getWhatsAppPhoneNumbers,
  manualConnectWhatsAppNumber,
  syncMetaIntegration,
  testWhatsAppOutboundReadiness
} from "@/client-api/functions/organizations";
import type { OrganizationResponse } from "@/client-api/types/organizations.type";
import {
  TRIAL_ENDED_FALLBACK,
  TrialEndedNotice
} from "@/components/billing/TrialEndedNotice";
import { ConnectNumberChooser } from "@/components/whatsapp/ConnectNumberChooser";
import { signupFeatureExtras } from "@/lib/embeddedSignup";
import ManualConnectDialog from "@/components/whatsapp/ManualConnectDialog";
import {
  CONNECT_WORDS,
  readinessLabel
} from "@/components/whatsapp/numberWords";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { useContactLimit } from "@/components/contacts/MakeRoom";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { DAILY_LIMIT_LABEL, dailyLimit } from "@/lib/analyticsResults";
import AppLayout from "@/layouts/AppLayout";
import WhatsAppNumbersPanel from "@/components/whatsapp/WhatsAppNumbersPanel";
import { cn, formatCompactNumber, formatTokenCount } from "@/lib/utils";
import { formatCount, formatWhen } from "@/lib/displayFormat";
import { businessTimeZone } from "@/lib/timezones";
import {
  AccountStrip,
  type AccountStat
} from "@/components/overview/AccountStrip";
import { InboxSummary } from "@/components/overview/InboxSummary";
import { OverviewHeadline } from "@/components/overview/OverviewHeadline";
import { TodayBookings } from "@/components/overview/TodayBookings";
import { useOrganizationStore } from "@/stores/organizationStore";

interface EmbeddedSignupSession {
  wabaId: string;
  phoneNumberId: string;
  businessId?: string;
  event: string;
  data: {
    waba_id?: string;
    wabaId?: string;
    phone_number_id?: string;
    phoneNumberId?: string;
    business_id?: string;
    event?: string;
    [key: string]: unknown;
  };
  coexistenceEnabled: boolean;
}

interface FacebookAuthResponse {
  code?: string;
  accessToken?: string;
}

interface FacebookLoginResponse {
  status?: string;
  authResponse?: FacebookAuthResponse;
}

interface FacebookSdk {
  init: (options: {
    appId: string;
    autoLogAppEvents?: boolean;
    xfbml?: boolean;
    version: string;
  }) => void;
  login: (
    callback: (response: FacebookLoginResponse) => void,
    options: Record<string, unknown>
  ) => void;
}

declare global {
  interface Window {
    FB?: FacebookSdk;
    fbAsyncInit?: () => void;
  }
}

const facebookGraphVersion =
  process.env.NEXT_PUBLIC_META_GRAPH_VERSION || "v20.0";
const embeddedSignupVersion =
  process.env.NEXT_PUBLIC_META_EMBEDDED_SIGNUP_VERSION || "v4";

const whatsappBusinessAppOnboardingEvent =
  "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING";

const facebookAllowedOrigins = [
  "https://www.facebook.com",
  "https://web.facebook.com",
  "https://business.facebook.com"
];

const getEmbeddedSignupSession = (
  eventData: unknown
): EmbeddedSignupSession | null => {
  const payload =
    typeof eventData === "string" ? JSON.parse(eventData) : eventData;

  if (!payload || typeof payload !== "object") return null;

  const data = payload as {
    type?: string;
    event?: string;
    data?: {
      waba_id?: string;
      wabaId?: string;
      phone_number_id?: string;
      phoneNumberId?: string;
      business_id?: string;
      businessId?: string;
      event?: string;
      [key: string]: unknown;
    };
  };

  const signupEvent =
    data.event || (typeof data.data?.event === "string" ? data.data.event : "");
  if (data.type !== "WA_EMBEDDED_SIGNUP" || !signupEvent) {
    return null;
  }

  const wabaId = data.data?.waba_id || data.data?.wabaId || "";
  const phoneNumberId =
    data.data?.phone_number_id || data.data?.phoneNumberId || "";
  const businessId = data.data?.business_id || data.data?.businessId;

  if (!wabaId || !phoneNumberId) return null;

  return {
    wabaId,
    phoneNumberId,
    businessId,
    event: signupEvent,
    data: {
      ...data.data,
      waba_id: data.data?.waba_id || wabaId,
      wabaId,
      phone_number_id: data.data?.phone_number_id || phoneNumberId,
      phoneNumberId,
      ...(businessId ? { business_id: businessId } : {}),
      event: signupEvent
    },
    coexistenceEnabled: signupEvent === whatsappBusinessAppOnboardingEvent
  };
};

export default function OverviewPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isFacebookSdkReady, setIsFacebookSdkReady] = useState(false);
  const [signupSession, setSignupSession] =
    useState<EmbeddedSignupSession | null>(null);
  const [isPaymentPromptOpen, setIsPaymentPromptOpen] = useState(false);
  const [paymentMethodUrl, setPaymentMethodUrl] = useState<string | null>(null);
  const [verificationPhoneNumberRecordId, setVerificationPhoneNumberRecordId] =
    useState("");
  const [lastSignupError, setLastSignupError] = useState("");
  const [isManualConnectOpen, setIsManualConnectOpen] = useState(false);
  const [isChooserOpen, setIsChooserOpen] = useState(false);
  // Read by the Facebook window's callbacks, which outlive a render.
  const isChooserOpenRef = useRef(false);
  isChooserOpenRef.current = isChooserOpen;
  const [isAdvancedConnectOpen, setIsAdvancedConnectOpen] = useState(false);
  const pendingAuthResponseRef = useRef<FacebookAuthResponse | null>(null);
  const signupSessionRef = useRef<EmbeddedSignupSession | null>(null);
  const isConnectingRef = useRef(false);
  const autoStartConnectRef = useRef(false);
  const {
    activeOrganization,
    integration,
    upsertOrganization,
    setIntegration
  } = useOrganizationStore();
  const activeOrgId = activeOrganization?._id;
  const metaAppId = process.env.NEXT_PUBLIC_META_APP_ID;
  const metaConfigId = process.env.NEXT_PUBLIC_META_EMBEDDED_SIGNUP_CONFIG_ID;
  const isMetaReady =
    integration?.state === "ready" ||
    activeOrganization?.metaConfig?.status === "ready";
  // Overview is open to every member, so each widget's request is gated by
  // its own permission and the widget is hidden instead of 403ing.
  const { isOwner, isOwnerOrAdmin, can } = useCurrentMembership();
  const canViewNumbers = can("whatsapp_numbers:view");
  // Sending the test message: owners and admins with numbers and
  // templates access, as on the server.
  const canSendTest =
    Boolean(isOwnerOrAdmin) &&
    can("whatsapp_numbers:manage") &&
    can("templates:manage");
  const canViewCampaigns = can("contacts:view");
  const canSyncIntegration = can("integrations:manage");
  const { data: phoneNumbersData } = useQuery({
    queryKey: ["whatsapp-phone-numbers", activeOrgId],
    queryFn: getWhatsAppPhoneNumbers,
    enabled: Boolean(activeOrgId && isMetaReady) && canViewNumbers,
    refetchOnMount: "always"
  });
  // The same 7-day figures as the cards at the top (one request): contacts
  // and the daily limit come from here, so they match Analytics.
  const canViewDashboard = can("conversations:view");
  // Days are the business's (Settings → General), not this computer's.
  const timezone = businessTimeZone(
    useOrganizationStore((state) => state.activeOrganization?.timezone)
  );
  const { data: dashboardData, isLoading: isDashboardLoading } = useQuery({
    queryKey: ["analytics-dashboard", activeOrgId, "7d", timezone],
    queryFn: () => getDashboardAnalytics({ range: "7d", timezone }),
    enabled: Boolean(activeOrgId) && canViewDashboard
  });
  const dashboard = dashboardData?.data.dashboard;
  const { data: contactLimitData } = useContactLimit({
    enabled: can("contacts:view")
  });
  const contactLimit = contactLimitData?.data.contactLimit;
  const { data: campaignsData, isLoading: isCampaignsLoading } = useQuery({
    queryKey: ["campaigns", "overview-count"],
    queryFn: () => listCampaigns({ limit: 1 }),
    enabled: Boolean(activeOrgId) && canViewCampaigns
  });
  const { data: aiTokenUsageData, isLoading: isAiUsageLoading } = useQuery({
    queryKey: ["ai-token-usage", activeOrgId],
    queryFn: getAiTokenUsage,
    enabled: Boolean(activeOrgId) && isOwner
  });
  const verificationNumber = useMemo(() => {
    const phoneNumbers = phoneNumbersData?.data.phoneNumbers || [];
    return (
      phoneNumbers.find(
        (number) =>
          (number._id || number.id) === verificationPhoneNumberRecordId
      ) ||
      phoneNumbers.find(
        (number) =>
          number.phoneNumberId === integration?.phoneNumberId &&
          number.status === "active" &&
          number.connectionStatus === "ready"
      ) ||
      phoneNumbers.find(
        (number) =>
          number.isDefault &&
          number.status === "active" &&
          number.connectionStatus === "ready"
      ) ||
      phoneNumbers.find(
        (number) =>
          number.status === "active" && number.connectionStatus === "ready"
      )
    );
  }, [
    integration?.phoneNumberId,
    phoneNumbersData?.data.phoneNumbers,
    verificationPhoneNumberRecordId
  ]);
  // The header's line: how the numbers are, not just the workspace.
  const connection = useMemo(() => {
    const active = (phoneNumbersData?.data.phoneNumbers || []).filter(
      (number) => number.status === "active"
    );
    const needsAttention = active.filter(
      (number) => number.connectionStatus !== "ready"
    ).length;
    if (needsAttention > 0) {
      return {
        ok: false,
        text:
          active.length === 1
            ? "Your WhatsApp number needs attention"
            : `${needsAttention} of ${active.length} WhatsApp numbers need${
                needsAttention === 1 ? "s" : ""
              } attention`
      };
    }
    return {
      ok: true,
      text:
        active.length > 1
          ? `${active.length} WhatsApp numbers connected`
          : "WhatsApp is connected"
    };
  }, [phoneNumbersData?.data.phoneNumbers]);
  const readinessRecordId =
    verificationNumber?._id || verificationNumber?.id || "";
  const {
    data: readinessData,
    isLoading: isReadinessLoading,
    refetch: refetchReadiness
  } = useQuery({
    queryKey: ["whatsapp-outbound-readiness", readinessRecordId],
    queryFn: () => getWhatsAppOutboundReadiness(readinessRecordId),
    enabled: Boolean(readinessRecordId) && can("whatsapp_numbers:view"),
    // Only poll while a test is actually in flight waiting on Meta's
    // delivery webhook -- this was unconditional before, so every open
    // overview tab hit the backend every 4s forever, even for the steady
    // "ready"/"not_tested" states almost every visit is actually in.
    refetchInterval: (query) => {
      const status = query.state.data?.data.readiness?.status;
      return status === "testing" || status === "template_pending"
        ? 4000
        : false;
    },
    refetchOnWindowFocus: true
  });
  const readiness = readinessData?.data.readiness;
  const canStartBroadcast =
    readinessData?.data.canStartBroadcast === true ||
    readiness?.status === "ready";
  const effectivePaymentMethodUrl =
    (readinessData?.data.blocker?.details?.paymentSetupUrl as
      | string
      | undefined) ||
    paymentMethodUrl ||
    activeOrganization?.messagingBilling?.paymentSetupUrl;

  const { mutate: runReadinessTest, isPending: isTestingReadiness } =
    useMutation({
      mutationFn: () => {
        if (!readinessRecordId) {
          throw new Error("No active WhatsApp number is available.");
        }
        return testWhatsAppOutboundReadiness(readinessRecordId);
      },
      meta: { showToast: false },
      onSuccess: async (response) => {
        toast.success(
          response.message ||
            "Test message sent. Broadcasts turn on once WhatsApp confirms it was delivered."
        );
        await refetchReadiness();
      },
      onError: (error: AxiosError<{ message?: string }>) => {
        toast.error(
          error.response?.data?.message ||
            "Couldn't send the test message. Please try again in a moment."
        );
      }
    });

  const updateIntegrationFromOrganization = (
    organization: typeof activeOrganization
  ) => {
    if (!organization) return;

    setIntegration({
      state: organization.metaConfig?.status || "pending",
      wabaId: organization.metaConfig?.wabaId,
      phoneNumberId: organization.metaConfig?.phoneNumberId,
      businessAccountName: organization.metaConfig?.businessAccountName,
      displayPhoneNumber: organization.metaConfig?.displayPhoneNumber,
      connectedAt: organization.metaConfig?.connectedAt,
      lastHealthCheckAt: organization.metaConfig?.lastHealthCheckAt
    });
  };

  // One free trial per WhatsApp number: connecting one that had a trial in
  // another workspace ends this workspace's trial. Say so, and refresh the
  // plan everywhere (it's now none).
  const [trialEndedMessage, setTrialEndedMessage] = useState<string | null>(
    null
  );
  const showTrialEnded = (data: OrganizationResponse["data"]) => {
    if (!data.trialEnded) return;
    setTrialEndedMessage(data.trialEndedMessage || TRIAL_ENDED_FALLBACK);
    void queryClient.invalidateQueries({ queryKey: ["billing-summary"] });
    void queryClient.invalidateQueries({ queryKey: ["billing-usage"] });
    void queryClient.invalidateQueries({ queryKey: ["ai-token-usage"] });
  };

  // A problem while connecting through the Facebook window: in the chooser
  // when it's open, else a toast (the setup card that also shows it is
  // hidden once WhatsApp is set up, e.g. when adding a second number).
  const reportConnectProblem = useCallback((message: string) => {
    setLastSignupError(message);
    if (!isChooserOpenRef.current) toast.error(message);
  }, []);

  // An earlier problem isn't shown again when the chooser opens.
  const openChooser = () => {
    setLastSignupError("");
    setIsChooserOpen(true);
  };

  const { mutate: connectMetaMutate, isPending: isConnectingMeta } =
    useMutation({
      mutationFn: connectMetaEmbeddedSignup,
      meta: { showToast: false },
      onSuccess: async (data) => {
        const organization = data.data.organization;
        const connectedPhoneNumberId = signupSessionRef.current?.phoneNumberId;
        const connectedBusinessApp = Boolean(
          signupSessionRef.current?.coexistenceEnabled
        );
        const connectedPaymentUrl =
          organization.messagingBilling?.paymentSetupUrl || null;

        upsertOrganization(organization);
        updateIntegrationFromOrganization(organization);
        setSignupSession(null);
        signupSessionRef.current = null;
        pendingAuthResponseRef.current = null;
        toast.success(
          connectedBusinessApp
            ? "Connected your WhatsApp Business app number. You can keep replying from your phone. We're bringing in the contacts saved on it."
            : "WhatsApp connected."
        );
        showTrialEnded(data.data);
        setPaymentMethodUrl(connectedPaymentUrl);
        setIsPaymentPromptOpen(Boolean(connectedPaymentUrl));
        if (data.data.subscribedAppsWarning) {
          toast.warning(data.data.subscribedAppsWarning);
        }

        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: ["organization", activeOrgId]
          }),
          queryClient.invalidateQueries({
            queryKey: ["integration-status", activeOrgId]
          }),
          queryClient.invalidateQueries({
            queryKey: ["whatsapp-phone-numbers", activeOrgId]
          })
        ]);

        try {
          const phoneNumbers = await getWhatsAppPhoneNumbers();
          const connectedNumber = phoneNumbers.data.phoneNumbers.find(
            (number) => number.phoneNumberId === connectedPhoneNumberId
          );
          if (connectedNumber) {
            const connectedRecordId = connectedNumber._id || connectedNumber.id;
            setVerificationPhoneNumberRecordId(connectedRecordId);
            const verification =
              await testWhatsAppOutboundReadiness(connectedRecordId);
            await queryClient.invalidateQueries({
              queryKey: ["whatsapp-outbound-readiness", connectedRecordId]
            });
            toast.info(
              verification.message ||
                "Test message sent. Broadcasts turn on once WhatsApp confirms it was delivered."
            );
          }
        } catch {
          toast.warning(
            "The number is connected, but the test message couldn't be sent yet. Add a payment method, then send the test from Broadcast setup on Overview."
          );
        }
      },
      onError: (error: AxiosError<{ message?: string }>) => {
        pendingAuthResponseRef.current = null;
        reportConnectProblem(
          error.response?.data?.message || CONNECT_WORDS.failed
        );
      },
      onSettled: () => {
        isConnectingRef.current = false;
      }
    });

  const { mutate: syncIntegrationMutate, isPending: isSyncingIntegration } =
    useMutation({
      mutationFn: syncMetaIntegration,
      onSuccess: (data) => {
        setIntegration(data.data.integration);
      }
    });

  const { mutate: manualConnectMutate, isPending: isManualConnecting } =
    useMutation({
      mutationFn: manualConnectWhatsAppNumber,
      meta: { showToast: false },
      onSuccess: async (data) => {
        const organization = data.data.organization;
        upsertOrganization(organization);
        updateIntegrationFromOrganization(organization);
        setIsManualConnectOpen(false);
        toast.success("WhatsApp number connected");
        showTrialEnded(data.data);

        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: ["organization", activeOrgId]
          }),
          queryClient.invalidateQueries({
            queryKey: ["integration-status", activeOrgId]
          }),
          queryClient.invalidateQueries({
            queryKey: ["whatsapp-phone-numbers", activeOrgId]
          })
        ]);
      },
      onError: (error: AxiosError<{ message?: string }>) => {
        toast.error(error.response?.data?.message || CONNECT_WORDS.failed);
      }
    });

  const tryConnectMeta = useCallback(
    (
      session: EmbeddedSignupSession | null,
      authResponse: FacebookAuthResponse | null
    ) => {
      if (!session || !authResponse || isConnectingRef.current) return;

      if (!session.phoneNumberId) {
        reportConnectProblem(CONNECT_WORDS.noPhoneNumber);
        return;
      }

      const code = authResponse.code?.trim();

      if (!code) {
        reportConnectProblem(CONNECT_WORDS.notFinished);
        return;
      }

      isConnectingRef.current = true;
      setLastSignupError("");
      connectMetaMutate({
        code,
        authResponse: { ...authResponse },
        wabaId: session.wabaId,
        waba_id: session.wabaId,
        whatsappBusinessAccountId: session.wabaId,
        phoneNumberId: session.phoneNumberId,
        phone_number_id: session.phoneNumberId,
        businessPhoneNumberId: session.phoneNumberId,
        businessId: session.businessId,
        business_id: session.businessId,
        event: session.event,
        sessionEvent: session.event,
        signupEvent: session.event,
        data: session.data,
        coexistenceEnabled: session.coexistenceEnabled
      });
    },
    [connectMetaMutate, reportConnectProblem]
  );

  const aiTokenUsage = aiTokenUsageData?.data.usage;
  const aiTokenIncludedLimit = aiTokenUsageData?.data.includedLimit;
  const hasAiAllowance =
    isOwner &&
    Boolean(aiTokenUsage) &&
    typeof aiTokenIncludedLimit === "number" &&
    aiTokenIncludedLimit > 0;
  const limit = dashboard
    ? dailyLimit(dashboard.integrationHealth.whatsapp)
    : null;
  const metaLimitCount = activeOrganization?.metaConfig?.messagingLimitCount;
  const stats: AccountStat[] = [
    ...(canViewDashboard
      ? [
          {
            label: "Contacts",
            value: dashboard
              ? formatCompactNumber(dashboard.cards.totalContacts)
              : "",
            isLoading: isDashboardLoading,
            detail:
              contactLimit && contactLimit.limit !== null
                ? `${formatCount(contactLimit.counted)} of ${formatCount(contactLimit.limit)} on your sending list`
                : "On WhatsApp and Instagram",
            icon: Users,
            href: can("contacts:view") ? "/contacts" : undefined
          }
        ]
      : []),
    {
      label: "AI tokens used",
      value:
        hasAiAllowance && aiTokenUsage
          ? `${formatTokenCount(aiTokenUsage.used)} of ${formatTokenCount(aiTokenIncludedLimit as number)}`
          : formatTokenCount(activeOrganization?.usage?.aiTokensUsed || 0),
      // The owner's allowance is on its way: no other number first.
      isLoading: isOwner && isAiUsageLoading,
      progress:
        hasAiAllowance && aiTokenUsage
          ? aiTokenUsage.used / (aiTokenIncludedLimit as number)
          : undefined,
      detail: "This billing cycle",
      icon: Bot,
      // The usage card on the AI tab is owner-only; others land on the tab.
      href: isOwner
        ? "/bot/ai#usage"
        : can("flows:manage")
          ? "/bot/ai"
          : undefined,
      tooltip: isOwner
        ? "Tokens used this cycle out of your plan's included allowance."
        : undefined
    },
    {
      label: "Daily limit",
      value: limit
        ? limit.value || "–"
        : metaLimitCount
          ? formatCount(metaLimitCount)
          : "–",
      isLoading: canViewDashboard && isDashboardLoading,
      detail: DAILY_LIMIT_LABEL,
      icon: Gauge,
      href: canViewNumbers ? "#whatsapp-numbers" : undefined,
      tooltip: limit?.note
        ? `WhatsApp's limit on starting chats, ${limit.note}.`
        : "WhatsApp's limit on how many people you can start a chat with each day. Replies to people who wrote to you don't count."
    },
    ...(canViewCampaigns
      ? [
          {
            label: "Meta Ads",
            // Ads listed from the ad account that nobody has messaged
            // from yet don't count: this is ads that brought in chats.
            value: formatCompactNumber(
              Math.max(
                0,
                (campaignsData?.data.pagination.total || 0) -
                  (campaignsData?.data.waitingCount || 0)
              )
            ),
            isLoading: isCampaignsLoading,
            detail: "Ads that brought in chats",
            icon: Target,
            href: "/campaigns",
            tooltip: "Ads where someone tapped through to message you."
          }
        ]
      : [])
  ];
  // Templates come in by themselves once WhatsApp is connected.
  const hasContacts = dashboard
    ? dashboard.cards.totalContacts > 0
    : Boolean(activeOrganization?.usage?.subscribersCount);
  const setupItems = useMemo(
    () => [
      {
        label: "Create your workspace",
        done: Boolean(activeOrganization?._id)
      },
      {
        label: "Connect WhatsApp",
        done: isMetaReady,
        onClick: isOwner ? () => setIsChooserOpen(true) : undefined
      },
      {
        label: "Add your contacts",
        done: hasContacts,
        href: can("contacts:manage") ? "/contacts" : undefined
      }
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeOrganization?._id, hasContacts, isMetaReady, isOwner]
  );
  const isSetupComplete = setupItems.every((item) => item.done);

  useEffect(() => {
    if (!metaAppId) return;

    window.fbAsyncInit = () => {
      window.FB?.init({
        appId: metaAppId,
        autoLogAppEvents: true,
        xfbml: true,
        version: facebookGraphVersion
      });
      setIsFacebookSdkReady(true);
    };

    if (window.FB) {
      window.fbAsyncInit();
    }
  }, [metaAppId]);

  useEffect(() => {
    const handleEmbeddedSignupMessage = (event: MessageEvent) => {
      if (!facebookAllowedOrigins.includes(event.origin)) return;

      try {
        const session = getEmbeddedSignupSession(event.data);
        if (!session) return;

        setSignupSession(session);
        signupSessionRef.current = session;
        tryConnectMeta(session, pendingAuthResponseRef.current);
      } catch {
        reportConnectProblem(CONNECT_WORDS.unreadable);
      }
    };

    window.addEventListener("message", handleEmbeddedSignupMessage);
    return () =>
      window.removeEventListener("message", handleEmbeddedSignupMessage);
  }, [reportConnectProblem, tryConnectMeta]);

  // The number on the WhatsApp Business app, or a new number: picked in
  // the chooser first. Embedded Signup v4 turns the app option on with
  // featureType; v5 has it on by default and turns it off with features.
  // Returns whether the window opened, so the chooser stays open (with
  // the reason) when it didn't.
  const startEmbeddedSignup = useCallback(
    (withBusinessApp: boolean) => {
      if (!metaAppId || !metaConfigId) {
        reportConnectProblem(CONNECT_WORDS.notAvailable);
        return false;
      }

      if (!window.FB || !isFacebookSdkReady) {
        reportConnectProblem(CONNECT_WORDS.stillLoading);
        return false;
      }

      setLastSignupError("");
      setSignupSession(null);
      signupSessionRef.current = null;
      pendingAuthResponseRef.current = null;
      isConnectingRef.current = false;

      window.FB.login(
        (response) => {
          if (!response.authResponse) {
            // Usually the person closed the window: not an error.
            toast.info(CONNECT_WORDS.closed);
            return;
          }

          pendingAuthResponseRef.current = response.authResponse;
          tryConnectMeta(signupSessionRef.current, response.authResponse);
        },
        {
          config_id: metaConfigId,
          response_type: "code",
          override_default_response_type: true,
          extras: {
            version: embeddedSignupVersion,
            setup: {},
            sessionInfoVersion: "3",
            ...signupFeatureExtras(embeddedSignupVersion, withBusinessApp)
          }
        }
      );
      return true;
    },
    [
      isFacebookSdkReady,
      metaAppId,
      metaConfigId,
      reportConnectProblem,
      tryConnectMeta
    ]
  );

  useEffect(() => {
    if (
      autoStartConnectRef.current ||
      router.query.connectMeta !== "1" ||
      // A link that names its workspace: wait until it's switched to.
      typeof router.query.workspace === "string" ||
      !isFacebookSdkReady
    ) {
      return;
    }

    autoStartConnectRef.current = true;
    setIsChooserOpen(true);
    router.replace("/overview", undefined, { shallow: true });
  }, [isFacebookSdkReady, router]);

  return (
    <AppLayout>
      <TrialEndedNotice
        message={trialEndedMessage}
        onClose={() => setTrialEndedMessage(null)}
      />
      {metaAppId && (
        <Script
          id="facebook-jssdk"
          src="https://connect.facebook.net/en_US/sdk.js"
          strategy="afterInteractive"
        />
      )}
      <div className="mx-auto max-w-7xl space-y-6">
        <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            {isMetaReady ? (
              <OverviewHeadline canSeeChats={can("conversations:view")} />
            ) : (
              <h1 className="font-heading text-3xl font-semibold">Overview</h1>
            )}
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={cn(
                    "size-2 rounded-full",
                    isMetaReady && connection.ok
                      ? "bg-emerald-500"
                      : "bg-amber-500"
                  )}
                />
                {!isMetaReady ? (
                  "WhatsApp isn't connected yet"
                ) : connection.ok ? (
                  connection.text
                ) : (
                  <a
                    href="#whatsapp-numbers"
                    className="font-medium text-amber-800 hover:underline"
                  >
                    {connection.text}
                  </a>
                )}
              </span>
              {isMetaReady && integration?.lastHealthCheckAt && (
                <span>
                  · checked{" "}
                  {formatWhen(integration.lastHealthCheckAt).replace(
                    /^(Today|Just)/,
                    (word) => word.toLowerCase()
                  )}
                </span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            {isMetaReady && canSyncIntegration && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSyncingIntegration}
                onClick={() => syncIntegrationMutate()}
              >
                {isSyncingIntegration ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <RefreshCw className="size-4" />
                )}
                Check connection
              </Button>
            )}
          </div>
        </section>

        {isMetaReady && can("conversations:view") && <InboxSummary />}

        {isMetaReady && can("contacts:view") && <TodayBookings />}

        {isMetaReady && (
          <AccountStrip
            stats={stats}
            action={
              isOwner
                ? { href: "/settings/billing", label: "Plan & billing" }
                : undefined
            }
          />
        )}

        {!isSetupComplete && (
          <section className="grid gap-5 lg:grid-cols-[1.25fr_0.75fr]">
            <div className="rounded-lg border bg-white p-6 shadow-xs">
              <h2 className="font-heading text-xl font-semibold">
                Setup checklist
              </h2>
              <div className="mt-5 space-y-3">
                {setupItems.map((item) => {
                  const row = (
                    <>
                      <span className="flex items-center gap-2.5 text-sm font-medium">
                        {item.done ? (
                          <CheckCircle2 className="size-4 text-primary" />
                        ) : (
                          <Circle className="size-4 text-muted-foreground" />
                        )}
                        {item.label}
                      </span>
                      <span
                        className={cn(
                          "text-sm",
                          item.done ? "text-primary" : "text-muted-foreground"
                        )}
                      >
                        {item.done ? "Done" : "To do"}
                      </span>
                    </>
                  );
                  const rowClass =
                    "flex w-full items-center justify-between rounded-sm border px-4 py-3 text-left";
                  if (!item.done && item.href) {
                    return (
                      <Link
                        key={item.label}
                        href={item.href}
                        className={cn(rowClass, "transition hover:bg-slate-50")}
                      >
                        {row}
                      </Link>
                    );
                  }
                  if (!item.done && item.onClick) {
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={item.onClick}
                        className={cn(
                          rowClass,
                          "cursor-pointer transition hover:bg-slate-50"
                        )}
                      >
                        {row}
                      </button>
                    );
                  }
                  return (
                    <div key={item.label} className={rowClass}>
                      {row}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-lg border bg-white p-6 shadow-xs">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-heading text-xl font-semibold">
                    WhatsApp
                  </h2>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Connect your WhatsApp number
                  </p>
                </div>
                <div className="flex size-11 shrink-0 items-center justify-center rounded-sm bg-primary/10">
                  <Smartphone className="size-5 text-primary" />
                </div>
              </div>

              <div className="mt-5 space-y-3 rounded-sm bg-muted/50 p-4 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Number</p>
                  <p className="mt-1 font-medium">
                    {integration?.displayPhoneNumber ||
                      activeOrganization?.metaConfig?.displayPhoneNumber ||
                      "No number connected yet"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">
                    Business account
                  </p>
                  <p className="mt-1 font-medium">
                    {integration?.businessAccountName ||
                      activeOrganization?.metaConfig?.businessAccountName ||
                      "Not connected"}
                  </p>
                </div>
                {signupSession && !isMetaReady && (
                  <div className="rounded-sm bg-white p-3 text-xs text-muted-foreground">
                    Number received. Finishing the connection…
                  </div>
                )}
              </div>

              {lastSignupError && (
                <div className="mt-4 flex gap-2 rounded-sm bg-destructive/10 p-3 text-sm text-destructive">
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{lastSignupError}</span>
                </div>
              )}

              {!metaAppId || !metaConfigId ? (
                <div className="mt-4 rounded-sm bg-amber-50 p-3 text-sm text-amber-800">
                  Connecting isn&apos;t available right now. Please try again
                  later, or contact support.
                </div>
              ) : null}

              <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center">
                {(isMetaReady ? canViewNumbers : isOwner) && (
                  <Button
                    type="button"
                    className="w-full sm:w-auto"
                    disabled={!metaAppId || !metaConfigId || isConnectingMeta}
                    onClick={
                      isMetaReady
                        ? () =>
                            document
                              .getElementById("whatsapp-numbers")
                              ?.scrollIntoView({ behavior: "smooth" })
                        : openChooser
                    }
                  >
                    {isConnectingMeta ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Smartphone className="size-4" />
                    )}
                    {isMetaReady ? "Manage numbers" : "Connect WhatsApp"}
                  </Button>
                )}
                {isOwner && (
                  <button
                    type="button"
                    aria-expanded={isAdvancedConnectOpen}
                    className="text-sm text-muted-foreground underline-offset-2 hover:text-primary hover:underline"
                    onClick={() => setIsAdvancedConnectOpen((value) => !value)}
                  >
                    Advanced
                  </button>
                )}
              </div>
              {isOwner && isAdvancedConnectOpen && (
                <div className="mt-3 rounded-md bg-muted/50 p-3 text-sm">
                  <p className="text-muted-foreground">
                    Have your WhatsApp account ID and number ID? Enter them
                    yourself.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-2"
                    onClick={() => setIsManualConnectOpen(true)}
                  >
                    Connect manually
                  </Button>
                </div>
              )}
            </div>
          </section>
        )}
        {isMetaReady && verificationNumber && !canStartBroadcast && (
          <section className="rounded-lg border bg-white p-5 shadow-xs">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Send className="size-5 text-amber-600" />
                  <h2 className="font-heading text-lg font-semibold">
                    Broadcast setup
                  </h2>
                </div>
                <p className="mt-2 text-sm text-muted-foreground">
                  {readinessData?.data.blocker?.message ||
                    readiness?.failureMessage ||
                    "Broadcasts turn on once one test message from your number is delivered. WhatsApp charges a small fee for it."}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {isReadinessLoading
                    ? "Checking…"
                    : readinessLabel(readiness?.status)}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {effectivePaymentMethodUrl && (
                  <Button variant="outline" asChild>
                    <a
                      href={effectivePaymentMethodUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex gap-2 items-center"
                    >
                      <CreditCard className="size-4" />
                      Add payment method
                    </a>
                  </Button>
                )}
                {canSendTest && readiness?.status !== "testing" && (
                  <Button
                    disabled={isTestingReadiness}
                    onClick={() => runReadinessTest()}
                  >
                    {isTestingReadiness ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <RefreshCw className="size-4" />
                    )}
                    {readiness?.status === "template_pending"
                      ? "Check again"
                      : "Send test message"}
                  </Button>
                )}
              </div>
            </div>
          </section>
        )}
        {canViewNumbers && (
          <WhatsAppNumbersPanel
            onAddNumber={openChooser}
            onReconnect={() => startEmbeddedSignup(true)}
            addingNumber={isConnectingMeta}
          />
        )}
      </div>
      <Dialog open={isPaymentPromptOpen} onOpenChange={setIsPaymentPromptOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add your WhatsApp payment method</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm leading-6 text-muted-foreground">
            <p>
              Your number is connected. To turn on broadcasts, Whatching sends
              one test message from it. WhatsApp charges a small fee for it.
            </p>
            <div className="rounded-sm bg-muted/60 p-3">
              <p className="font-medium text-foreground">
                {isReadinessLoading
                  ? "Checking broadcast setup"
                  : canStartBroadcast
                    ? "Broadcasts are ready"
                    : readinessLabel(readiness?.status)}
              </p>
              {!canStartBroadcast && (
                <p className="mt-1 text-xs leading-5">
                  {readinessData?.data.blocker?.message ||
                    readiness?.failureMessage ||
                    "Add a payment method. Broadcasts turn on once WhatsApp confirms the test message was delivered."}
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsPaymentPromptOpen(false)}
            >
              Later
            </Button>
            {!canStartBroadcast && effectivePaymentMethodUrl && (
              <Button asChild>
                <a
                  href={effectivePaymentMethodUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex gap-2 items-center"
                >
                  <CreditCard className="size-4" />
                  Add payment method
                </a>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConnectNumberChooser
        open={isChooserOpen}
        onOpenChange={setIsChooserOpen}
        isStarting={isConnectingMeta}
        error={isChooserOpen ? lastSignupError : undefined}
        onChoose={(withBusinessApp) => {
          // When the window can't open, the chooser stays open with the
          // reason; once it opens, later problems show as toasts.
          if (startEmbeddedSignup(withBusinessApp)) {
            isChooserOpenRef.current = false;
            setIsChooserOpen(false);
          }
        }}
      />

      <ManualConnectDialog
        open={isManualConnectOpen}
        isSaving={isManualConnecting}
        onOpenChange={setIsManualConnectOpen}
        onSave={manualConnectMutate}
      />
    </AppLayout>
  );
}
