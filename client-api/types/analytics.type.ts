/** 1d is today so far (backend a26fcd1). */
export type AnalyticsRange = "1d" | "7d" | "30d" | "90d";

export interface AnalyticsPoint {
  date: string;
  [key: string]: string | number;
}

export interface AnalyticsTrend {
  current: number;
  previous: number;
  changePercent: number;
}

/** What the plan includes and how much is used (dashboard `planUsage`). Null limits: no limit. */
export interface PlanUsage {
  planTier: string;
  contacts: {
    used: number;
    limit: number | null;
    /** On the broadcast list: who broadcasts and drips reach. */
    broadcastEligible: number;
    /** Set aside: kept, but don't count (contact limit). */
    setAside?: number;
  };
  agents: { used: number; limit: number | null };
  aiTokens: {
    used: number;
    limit: number | null;
    resetsAt: string | null;
  };
  whatsappPhoneNumbers: { used: number; limit: number | null };
  features: {
    bulkMessaging: boolean;
    chatbotBuilder: boolean;
    aiAgent: boolean;
    instagramIntegration: boolean;
  };
}

export interface DashboardAnalytics {
  generatedAt: string;
  planUsage?: PlanUsage;
  range: {
    key: AnalyticsRange;
    days: number;
    from: string;
    to: string;
    timezone: string;
  };
  cards: {
    totalContacts: number;
    conversations: number;
    messagesSent: number;
    messagesReceived: number;
    unreadMessages: number;
    unreadConversations: number;
    /** Of WhatsApp messages only (backend a26fcd1): Instagram has no "delivered". */
    deliveryRate: number;
    /** WhatsApp messages sent: what deliveryRate is out of. */
    whatsappMessagesSent?: number;
    /** Conversations with at least one message in the period. */
    activeConversations?: number;
    /** Conversations started in the period. */
    newConversations?: number;
    // From 7 Dec 2026; older servers leave these out.
    messagesDelivered?: number;
    messagesRead?: number;
    /** Not counting those held by Meta's per-person limit (below). */
    messagesFailed?: number;
    /** Held by Meta's per-person limit (131049); each gets one retry. */
    messagesHeld?: number;
    /** Read as a % of delivered. */
    readRate?: number;
    /** People who wrote to you in the period. */
    contactsReplied?: number;
  };
  trends?: {
    totalContacts: AnalyticsTrend;
    /** All-time total against the total when the period started. */
    conversations: AnalyticsTrend;
    messagesSent: AnalyticsTrend;
    deliveryRate: AnalyticsTrend;
    /** Against the previous period of the same length. */
    activeConversations?: AnalyticsTrend;
    newConversations?: AnalyticsTrend;
  };
  messageActivity: AnalyticsPoint[];
  deliveryRateSeries: Array<{ date: string; rate: number | null }>;
  conversationStatus: {
    open: number;
    pending: number;
    resolved: number;
  };
  /** Messages sent, by who sent them; adds up to cards.messagesSent. */
  messageSources: {
    bot: number;
    /** The team, and API sends. */
    agent: number;
    broadcast: number;
    // From backend a26fcd1.
    drip?: number;
    store?: number;
    other?: number;
  };
  channelDistribution: {
    whatsapp: number;
    instagram: number;
  };
  contactGrowth: AnalyticsPoint[];
  contactChannels: {
    whatsapp: number;
    instagram: number;
  };
  broadcastPerformance: {
    totalRecipients: number;
    /**
     * From 7 Dec 2026 only really sent: not failed, not held. Before, it
     * also counted recipients Meta failed or held later.
     */
    sent: number;
    /** Held by Meta's limits, waiting for a retry (from 7 Dec 2026). */
    held?: number;
    delivered: number;
    read: number;
    failed: number;
    sendRate: number;
    deliveryRate: number;
    readRate: number;
    failureRate: number;
    /** The newest broadcast with a failed message in the period. */
    latestFailedBroadcastId?: string | null;
  };
  /** Newest first, by when they ran (before 7 Dec 2026: by creation). */
  recentBroadcasts: RecentBroadcast[];
  /** The most recent broadcast that ran (from 7 Dec 2026). */
  latestBroadcast?: LatestBroadcast | null;
  /** Up to 10 templates used in the period, most used first (backend 087d4bb). */
  templateResults?: TemplateResult[];
  integrationHealth: {
    whatsapp: {
      status: string;
      activePhoneNumbers: number;
      messagingLimit?: {
        tier: string | null;
        limit: number | null;
        isUnlimited: boolean;
      };
      phoneNumbers?: Array<{
        id: string;
        displayPhoneNumber: string | null;
        isDefault: boolean;
        qualityRating: string | null;
        lastHealthCheckAt: string | null;
        status?: string;
        connectionStatus?: string;
        messagingLimitCount?: number | null;
        /** business_portfolio: one limit shared by all the numbers. */
        messagingLimitScope?: string | null;
      }>;
    };
    instagram: {
      status: string;
      username: string | null;
      followersCount: number;
    };
    alerts: Array<{
      code?: string;
      severity?: string;
      message?: string;
      source?: string;
      displayPhoneNumber?: string | null;
    }>;
  };
}

export interface RecentBroadcast {
  id: string;
  name: string;
  status: string;
  templateName: string | null;
  displayPhoneNumber: string | null;
  createdAt: string;
  startedAt?: string | null;
  completedAt?: string | null;
  /** Only while paused at Meta's daily limit. */
  messagingLimitRetry?: {
    status: string;
    eligibleAt: string | null;
    scheduledAt: string | null;
    requiresConsent: boolean;
  } | null;
  stats: {
    totalRecipients: number;
    /** Held for a retry: Meta's per-person limit or a daily-limit pause. */
    deferred?: number;
    sent: number;
    delivered: number;
    read: number;
    failed: number;
    deliveryRate: number;
    readRate: number;
  };
}

/**
 * The extra lines are null above 20,000 recipients, where the backend
 * doesn't count them.
 */
export interface LatestBroadcast extends RecentBroadcast {
  /** People who replied within `repliedWithinHours` of getting it. */
  replied?: number | null;
  repliedWithinHours?: number;
  /** % of sent. */
  replyRate?: number;
  /** Opted out or stopped promotions after it. */
  stopped?: number | null;
  /** Who's held, and when their one retry runs (from === to: all at once). */
  retry?: {
    held: number;
    from: string | null;
    to: string | null;
  } | null;
  /** Meta error code ("131026", or "unknown") to count. */
  failedByReason?: Record<string, number> | null;
}

/** One template's messages in the period, from our own records. */
export interface TemplateResult {
  templateId: string;
  /** Null when the template is gone. */
  name: string | null;
  category: string | null;
  language: string | null;
  /** Really sent: held and failed are counted apart. */
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  /** Held by Meta's per-person limit, waiting for a retry. */
  held: number;
  /** People who wrote in within 24 hours; null above 50,000 messages. */
  replied: number | null;
  deliveryRate: number;
  readRate: number;
  replyRate: number | null;
  /** Link and button clicks from Meta's template insights; null without. */
  clicks: number | null;
}

export interface DashboardAnalyticsResponse {
  status: string;
  data: {
    dashboard: DashboardAnalytics;
  };
}

export type ConversationCostGroupBy = "category" | "type" | "country" | "phone";

export interface ConversationCostBreakdownRow {
  key: string;
  conversationCount: number;
  cost: number;
}

export interface ConversationCostDailyPoint {
  date: string;
  conversationCount: number;
  cost: number;
}

export interface ConversationCostResponse {
  status: string;
  data: {
    range: { start: string; end: string };
    groupBy: ConversationCostGroupBy;
    currency: string | null;
    lastSyncedDate: string | null;
    /** When we last checked with Meta, hourly (from 7 Dec 2026). */
    lastCheckedAt?: string | null;
    // Always false -- a permanent Meta policy constraint for accounts billed
    // through a partner, not a sync-timing issue. conversationCount/volume
    // fields stay real; every cost/amountSpent field is always 0 when this
    // is false, never a genuine figure.
    costDataAvailable: boolean;
    totals: {
      conversationCount: number;
      cost: number;
      costPerConversation: number;
    };
    previousPeriod: {
      conversationCount: number;
      cost: number;
      costPerConversation: number;
    };
    billable: { conversationCount: number; cost: number };
    freeTier: { conversationCount: number; cost: number };
    daily: ConversationCostDailyPoint[];
    breakdown: ConversationCostBreakdownRow[];
  };
}

/**
 * WhatsApp's 1,000 free customer replies per number per month. `ok` below
 * 800 used; `nearly_used` from 800; `used_up` at 1,000 or once any reply
 * was charged.
 */
export type FreeReplyState = "ok" | "nearly_used" | "used_up";

export interface FreeReplyNumber {
  phoneNumberId: string;
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  freeRepliesUsed: number;
  freeRepliesLeft: number;
  chargedReplies: number;
  state: FreeReplyState;
}

export interface FreeRepliesResponse {
  status: string;
  data: {
    /** "2026-11" */
    month: string;
    /** "2026-12-01", the day the allowance starts again. */
    resetsOn: string;
    freeRepliesPerMonth: number;
    /** Null until the first refresh (every 6 hours). */
    lastUpdatedAt: string | null;
    numbers: FreeReplyNumber[];
  };
}

export interface TemplateAnalyticsClick {
  type: string;
  buttonContent?: string;
  count: number;
}

export interface TemplateAnalyticsRow {
  templateId: string;
  name: string | null;
  language: string | null;
  category: string | null;
  qualityScore: string | null;
  sent: number;
  delivered: number;
  read: number;
  amountSpent: number;
  clicks: TemplateAnalyticsClick[];
}

export interface TemplateAnalyticsResponse {
  status: string;
  data: {
    range: { start: string; end: string };
    templates: TemplateAnalyticsRow[];
    // Same permanent constraint as ConversationCostResponse -- always false;
    // template.amountSpent is always 0 when this is false.
    costDataAvailable: boolean;
  };
}

export interface TemplateInsightsStatusResponse {
  status: string;
  data: {
    wabaId: string;
    templateInsightsEnabled: boolean;
  };
}

export interface TemplateInsightsEnableResponse {
  status: string;
  data: {
    wabaId: string;
    [key: string]: unknown;
  };
}
