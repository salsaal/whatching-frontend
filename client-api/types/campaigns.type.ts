export type CampaignSourceType = "ad" | "post" | "unknown";
export type CampaignSourceLabelSource =
  | "ref"
  | "headline"
  | "fallback"
  | "manual"
  | "meta_api";

/**
 * What we send to the first message from an ad. "off" is the normal bot
 * reply. On one ad, "default" (or no reply at all) means "same as all ads".
 */
export type AdReplyMode = "off" | "message" | "flow";

export interface AdReplySetting {
  mode: AdReplyMode;
  text?: string;
  triggerKey?: string;
}

export interface AdSourceReplySetting {
  mode: AdReplyMode | "default";
  text?: string;
  triggerKey?: string;
}

export interface CampaignSource {
  _id: string;
  orgId: string;
  sourceId: string;
  label: string;
  // Where `label` came from -- 'meta_api' (the real Ads Manager name) and
  // 'ref' (the advertiser's own ref URL parameter) are trustworthy;
  // 'headline'/'fallback' mean it was guessed and probably needs review.
  labelSource: CampaignSourceLabelSource;
  campaignId?: string;
  campaignName?: string;
  adSetId?: string;
  adSetName?: string;
  adName?: string;
  sourceType: CampaignSourceType;
  /** Missing for an ad listed from the ad account that nobody has messaged from yet. */
  firstSeenAt?: string | null;
  lastTouchAt?: string | null;
  touchCount: number;
  subscriberCount: number;
  /** This ad's own reply. Missing means it follows the all-ads setting. */
  reply?: AdSourceReplySetting | null;
  /** Listed from the connected ad account (backend 97508d5). */
  addedFromMeta?: boolean;
  /** Meta's effective_status: ACTIVE, PAUSED, PENDING_REVIEW, ... */
  metaStatus?: string | null;
  metaCheckedAt?: string | null;
  /** People who got this ad's reply (its own or the all-ads one). */
  replySentCount?: number;
  lastReplySentAt?: string | null;
  /** People and chats in the chosen period, when the list was asked with a range. */
  inRange?: { people: number; chats: number; leads?: number };
  /** Lead form leads from this ad, all time (kept apart from chats). */
  leadCount?: number;
}

export type AdsRange = "7d" | "30d" | "90d";

export interface CampaignsResponse {
  status: string;
  data: {
    campaigns: CampaignSource[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      pages: number;
    };
    range?: AdsRange;
    /** Ads listed from the ad account that nobody has messaged from yet. */
    waitingCount?: number;
    adAccount?: { connected: boolean; lastCheckedAt: string | null };
  };
}

export interface RefreshCampaignsResponse {
  status: string;
  message: string;
  data: { queued: boolean };
}

export interface UpdateCampaignSourceResponse {
  status: string;
  data: {
    campaign: CampaignSource;
  };
}

export interface CampaignSpend {
  amount: number;
  /** e.g. "INR". */
  currency?: string | null;
  impressions: number;
  clicks: number;
  reach: number;
  /**
   * True for a range of several days: Meta's reach can't be added up across
   * days (the same person counts again), so reach is the biggest single day.
   */
  reachAtLeast?: boolean;
}

export interface CampaignPerformanceResponse {
  status: string;
  data: {
    campaign: CampaignSource;
    /**
     * "ad": this ad's own numbers (once Meta's per-ad figures have synced);
     * "campaign": the whole campaign's, covering every ad in it.
     */
    scope?: "ad" | "campaign";
    campaignName?: string | null;
    adsInCampaign?: number;
    spendAvailable: boolean;
    message?: string;
    range: { start: string; end: string };
    spend: CampaignSpend | null;
    lastSyncedAt?: string | null;
    /** People whose message from one of the campaign's ads came in the range. */
    leadsInRange?: number;
    /** subscriberCount is the all-time lead count for this ad. */
    touches: { subscriberCount: number; touchCount: number };
    /** null without spend for the dates, or without leads. */
    costPerConversation?: number | null;
  };
}

export interface AdReferralTouch {
  _id: string;
  orgId: string;
  subscriberId: string;
  conversationId?: string;
  metaMessageId: string;
  channel: "whatsapp";
  sourceType: CampaignSourceType;
  sourceId: string;
  sourceUrl?: string;
  headline?: string;
  body?: string;
  mediaType?: string;
  imageUrl?: string;
  videoUrl?: string;
  thumbnailUrl?: string;
  ctwaClid?: string;
  ref?: string;
  occurredAt: string;
  createdAt: string;
}

export interface SubscriberCampaignSource {
  sourceId: string;
  label: string;
  sourceType: CampaignSourceType;
  firstTouchAt: string;
  lastTouchAt: string;
  touchCount: number;
}

export interface CampaignTouchesResponse {
  status: string;
  data: {
    campaignSources: SubscriberCampaignSource[];
    touches: AdReferralTouch[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      pages: number;
    };
  };
}
