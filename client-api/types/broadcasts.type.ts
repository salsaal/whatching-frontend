import type { AudienceFilter } from "./subscribers.type";

export type BroadcastStatus =
  | "draft"
  | "scheduled"
  | "processing"
  | "completed"
  | "failed"
  | "canceled"
  | "paused_limit"
  /** Paused because Meta flagged its template (safe sending, step 2). */
  | "paused_template"
  | string;

/** Safe sending (backend 81b1193): why it's paused, or going out in waves. */
export interface BroadcastSafety {
  templatePause?: { at: string; reason: string; state: string } | null;
  /** Going out in waves; check `since`, not just that `slow` is there. */
  slow?: {
    since?: string | null;
    reason?: string | null;
    waveSize?: number;
    everyMinutes?: number;
    wave?: number;
    nextWaveAt?: string | null;
  } | null;
  /**
   * Safe sending 3: more than 300 people who never messaged go out in
   * waves, the first wave now and the rest about an hour later.
   */
  waves?: {
    kind?: "cold";
    since?: string | null;
    coldTotal?: number;
    firstWave?: number;
    /** Cleared once the rest is released. */
    nextWaveAt?: string | null;
    releasedAt?: string | null;
  } | null;
}

export interface BroadcastTemplateSummary {
  templateId: string;
  name: string;
  language: string;
  category: string;
  /** Where each quick-reply button goes, as saved with the broadcast. */
  quickReplyRoutes?: Array<{
    index: number;
    label: string;
    triggerKey: string;
  }>;
}

export interface BroadcastAudience {
  /** New audiences use "filter"; "tags" and "campaign" are older ones. */
  mode: "all" | "tags" | "specific" | "campaign" | "filter";
  /** Mode "filter": every rule must hold. */
  filter?: AudienceFilter;
  /** "Only the first N", picked when the broadcast starts. */
  limit?: number;
  order?: "active_first" | "random";
  /** "Send to the rest": leave out everyone that broadcast included. */
  excludeIncludedInBroadcastId?: string;
  tags?: string[];
  tagMatch?: "any" | "all";
  subscriberIds?: string[];
  campaignSourceIds?: string[];
  optedInOnly?: boolean;
  /**
   * "Send with another template" (backend 65a5879): leave out everyone this
   * paused broadcast already reached (sent, delivered or read).
   */
  excludeReachedByBroadcastId?: string;
}

/** Why people the audience matches won't get it; each person counted once. */
export interface AudienceLeftOut {
  setAside?: number;
  /** Opted out (isOptedIn is false only after someone opts out). */
  notAgreed?: number;
  /** WhatsApp contacts known only by username. */
  noNumber?: number;
  /** No phone, an Instagram account (backend 1df4feb). */
  instagramOnly?: number;
  notOnWhatsApp?: number;
  offersOff?: number;
  noPlan?: number;
}

/** POST /broadcasts/audience/count. */
export interface AudiencePreview {
  /** Will get it. */
  count: number;
  /** The audience before the protections. */
  matched?: number;
  /** The count, or "only the first N" when that's smaller. */
  sendingNow?: number;
  leftOut?: AudienceLeftOut;
  /** Messaging-limit and safe-sending lines, as at draft creation. */
  warnings?: Array<
    string | { code?: string; message?: string; limit?: number }
  >;
}

export interface BroadcastStats {
  totalRecipients: number;
  queuedRecipients: number;
  deferredRecipients: number;
  sentRecipients: number;
  deliveredRecipients: number;
  readRecipients: number;
  failedRecipients: number;
  skippedRecipients: number;
  canceledRecipients: number;
}

export interface Broadcast {
  _id: string;
  orgId: string;
  name: string;
  status: BroadcastStatus;
  template: BroadcastTemplateSummary;
  audience: BroadcastAudience;
  payload: {
    components: unknown[];
  };
  stats: BroadcastStats;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
  scheduledAt?: string | null;
  scheduledTimezone?: string | null;
  scheduledLocalTime?: string | null;
  lastError?: string;
  messagingLimitRetry?: {
    status: "awaiting_consent" | "scheduled" | "processing";
    detectedAt: string;
    eligibleAt: string;
    consentedAt?: string;
    scheduledAt?: string;
    attempt: number;
    lastFailureCode?: string;
    lastFailureMessage?: string;
  };
  retryOnRecipientEngagementLimit?: boolean;
  safety?: BroadcastSafety | null;
  /** "Only the first N": set when it starts and picks its people. */
  partial?: {
    matched: number;
    picked: number;
    order: "active_first" | "random" | string;
    at: string;
  } | null;
  /**
   * "Retry after a Meta messaging-limit pause": the server approves each
   * pause at once, for the end of Meta's 24-hour window.
   */
  retryOnMessagingLimit?: boolean;
  createdBy?: {
    _id: string;
    name: string;
    email: string;
  };
  startedBy?: {
    _id: string;
    name: string;
    email: string;
  } | null;
  phoneNumberId?: string;
  wabaId?: string;
  whatsappPhoneNumberId?: string;
  whatsappPhoneNumberRecordId?: string;
  displayPhoneNumber?: string;
  messagingLimitTier?: string;
  whatsappSender?: {
    phoneNumberRecordId?: string;
    phoneNumberId: string;
    displayPhoneNumber?: string | null;
    verifiedName?: string | null;
  } | null;
}

export interface BroadcastsResponse {
  status: string;
  results: number;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  data: {
    broadcasts: Broadcast[];
  };
}

/**
 * GET /broadcasts/:id: a part send ("the first 2,000 of 4,812") and its
 * rest, or the rest of another broadcast. Null when neither applies.
 */
export interface BroadcastPartSend {
  /** Matched when it started ("of 4,812"). */
  matched: number | null;
  /** Sent to the first N. */
  picked: number | null;
  order: "active_first" | "random" | string | null;
  /** Who the same audience matches now that it didn't include; null once a rest exists. */
  remaining: number | null;
  restBroadcast: { id: string; name: string; status: BroadcastStatus } | null;
  restOf: { id: string; name: string } | null;
}

export interface BroadcastResponse {
  status: string;
  data: {
    broadcast: Broadcast;
    partSend?: BroadcastPartSend | null;
    estimatedRecipients?: number | null;
    /** Strings or { code, message } objects, depending on the endpoint. */
    warnings?: Array<string | { code?: string; message?: string }>;
    /** Why recipients failed, were skipped or are waiting, grouped. */
    failureReasons?: BroadcastFailureReason[];
    recipients?: Array<{
      _id: string;
      phoneNumber: string;
      status: string;
      queuedAt?: string;
      sentAt?: string;
      deliveredAt?: string;
      readAt?: string;
      metaMessageId?: string;
      errorCode?: string;
      errorMessage?: string;
      deferredAt?: string;
      /** Marketing-limit retries: which of the two is waiting (1 or 2). */
      engagementRetryCount?: number;
      failedAt?: string;
      subscriberId?: {
        _id: string;
        phoneNumber?: string;
        whatsappUsername?: string;
        firstName?: string;
        lastName?: string;
        tags?: string[];
        isOptedIn?: boolean;
      };
      messageId?: {
        _id: string;
        status: string;
        sentAt?: string;
        deliveredAt?: string;
        readAt?: string;
        metaMessageId?: string;
        failedAt?: string;
        errorCode?: string;
        errorMessage?: string;
      };
    }>;
    recipientsPagination?: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  };
}

export interface BroadcastFailureReason {
  status: "failed" | "skipped" | "deferred" | string;
  errorCode: string | null;
  count: number;
  sampleMessage: string | null;
}

export type BroadcastRecipient = NonNullable<
  BroadcastResponse["data"]["recipients"]
>[number];

export interface CreateBroadcastPayload {
  name: string;
  templateId: string;
  audience: BroadcastAudience;
  components: unknown[];
  phoneNumberId?: string;
  quickReplyRoutes?: Array<{
    index: number;
    label: string;
    triggerKey: string;
  }>;
  retryOnRecipientEngagementLimit?: boolean;
  retryOnMessagingLimit?: boolean;
}

export interface BroadcastListParams {
  page?: number;
  limit?: number;
  status?: string;
  q?: string;
  phoneNumberId?: string;
  /** Only broadcasts started in the last 180 days (their results are kept). */
  withResults?: boolean;
}

export interface StartBroadcastPayload {
  scheduledLocal?: string;
  timezone?: string;
}

export interface StartBroadcastResponse {
  status: string;
  message: string;
  data: {
    broadcastId: string;
    status: BroadcastStatus;
    scheduledAt: string | null;
    scheduledTimezone: string | null;
    scheduledLocalTime: string | null;
    warnings: Array<string | { code?: string; message?: string }>;
  };
}

export interface BroadcastResumeResponse {
  status: string;
  /** "Resumed. The rest of this broadcast is going out now." or the waves line. */
  message: string;
  data: { broadcastId: string; broadcastStatus: BroadcastStatus };
}

export interface BroadcastRetryResponse {
  status: string;
  message: string;
  data: {
    broadcastId: string;
    broadcastStatus: "paused_limit";
    retryStatus: "scheduled";
    retryAttempt: number;
    retryScheduledAt: string;
    consentedAt: string;
  };
}
