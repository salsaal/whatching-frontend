import type { ContactNote } from "./chat.type";

export type BroadcastStatusState =
  | "included"
  | "set_aside"
  | "opted_out"
  | "no_number"
  | "not_on_whatsapp"
  | "no_plan";

export interface ContactBroadcastStatus {
  state: BroadcastStatusState;
  text: string;
  /** Set aside: when they can be brought back; null = any time. */
  canComeBackAt?: string | null;
}

export type OffersStoppedReason =
  | "stop_button"
  | "whatsapp_setting"
  | "meta_error"
  | "manual";

export interface ContactSetAside {
  at: string | null;
  reason: string;
  canComeBackAt: string | null;
}

export type ContactLimitState =
  | "ok"
  | "near"
  | "over_warning"
  | "over_stopped"
  | "none";

/** GET /subscribers/contact-limit: the Contacts meter and Make room lists. */
export interface ContactLimit {
  /** Null: no limit (Enterprise). */
  limit: number | null;
  counted: number;
  roomLeft: number;
  over: number;
  setAside: number;
  setAsideReady: number;
  setAsideWaitDays: number;
  lists: Record<ContactLimitList, number>;
  state: ContactLimitState;
  overSince: string | null;
  stopsAt: string | null;
  /** Contact packs, for "Add 5,000 contacts" next to Make room. */
  packs?: ContactLimitPacks;
}

/** The contact packs part of the contact limit (backend 1cb3ddb). */
export interface ContactLimitPacks {
  packSize: number;
  priceLabel: string;
  max: number;
  inForce: number;
  renewing: number;
  canBuy: boolean;
  message: string | null;
}

export interface ContactLimitResponse {
  status: string;
  data: { contactLimit: ContactLimit };
}

export interface Subscriber {
  _id: string;
  orgId: string;
  /** Missing for a WhatsApp customer who only shared a username. */
  phoneNumber?: string;
  /** Set for a customer with a WhatsApp username. */
  whatsappUsername?: string;
  firstName?: string;
  lastName?: string;
  tags: string[];
  broadcastEligibility?: "eligible" | "retained_only";
  broadcastEligibilityReason?: string;
  /** "excluded" = set aside (contact limit, backend 3209dcc). */
  broadcastEligibilityMode?: "auto" | "excluded";
  /**
   * Set aside: kept with its chats, doesn't count toward the plan, gets no
   * broadcasts or drips. canComeBackAt null = can be brought back any time.
   */
  setAside?: ContactSetAside | null;
  isOptedIn: boolean;
  /** Offers (marketing messages) are stopped; order updates still go. */
  offersStopped?: boolean;
  offersStoppedReason?: OffersStoppedReason | null;
  /**
   * Whether broadcasts and drips reach them, and if not why, in one plain
   * line (backend 2d562dc). Offers stopped is separate (offersStopped).
   */
  broadcastStatus?: ContactBroadcastStatus | null;
  lastInteraction?: string;
  lastInboundAt?: string;
  lastOutboundAt?: string;
  optInSource?: string;
  waId?: string;
  instagramUserId?: string;
  instagramUsername?: string;
  instagramProfilePictureUrl?: string;
  spamMutedUntil?: string;
  spamMutedReason?: string;
  /**
   * Custom fields, e.g. { city: "Pune" }. Saving `metadata` replaces the
   * whole set, so always send every field.
   */
  metadata?: Record<string, unknown>;
  /**
   * On list rows: their newest chat the inbox shows, or null without one
   * (backend 04435a0).
   */
  chat?: {
    conversationId: string;
    channel: "whatsapp" | "instagram";
    lastMessageAt?: string | null;
  } | null;
  /** The team's note (on list rows too; there `updatedBy` is an id). */
  note?: ContactNote | null;
  createdAt: string;
  updatedAt: string;
  __v?: number;
}

export interface ConversationSummary {
  _id: string;
  lastMessage?: string;
  status: string;
  unreadCount: number;
  assignedTo?: string;
  priority: string;
  lastInboundAt?: string;
  lastMessageAt?: string;
  lastOutboundAt?: string;
  replyWindow?: {
    isOpen: boolean;
    expiresAt?: string;
    remainingMs?: number;
  };
}

export interface SubscribersResponse {
  status: string;
  results: number;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  data: {
    subscribers: Subscriber[];
    summary?: {
      total: number;
      optedIn: number;
      optedOut: number;
      whatsapp: number;
      instagram: number;
      both: number;
      /** On the broadcast list: the contacts broadcasts and drips go to. */
      broadcastEligible?: number;
      /** On the broadcast list with offers stopped: updates only. */
      broadcastEligibleOffersStopped?: number;
      retainedOnly?: number;
    };
  };
}

export interface SubscriberResponse {
  status: string;
  data: {
    subscriber: Subscriber;
    conversation?: ConversationSummary;
  };
}

export interface UpdateSubscriberPayload extends Partial<SubscriberPayload> {
  offersStopped?: boolean;
  /** The team's note (Manage contacts); "" or null removes it. */
  note?: string | null;
}

export interface SubscriberPayload {
  phoneNumber: string;
  countryIso?: string;
  /** Optional: a contact can be saved with just a number. */
  firstName?: string;
  lastName?: string;
  tags?: string[];
}

export interface ImportSubscribersPayload {
  dryRun: boolean;
  subscribers: SubscriberPayload[];
  /** The country for numbers written without a country code. */
  countryIso?: string;
  /**
   * "These contacts agreed to get WhatsApp messages from you". False: new
   * contacts come in as not agreed (they can chat, but get no broadcasts).
   */
  consentConfirmed?: boolean;
}

/** Why the import left a row out. */
export type ImportSkipReason =
  | "invalid_phone_number"
  | "duplicate_in_batch"
  | (string & {});

export type ContactSort = "recent" | "name" | "added";

/**
 * The Contacts list's search and filters. The same fields go to the list,
 * the export and "all matching" bulk actions, so they always agree.
 */
export interface ContactFilter {
  channel?: "all" | "whatsapp" | "instagram";
  /** Contacts with every one of these tags. */
  tags?: string[];
  /** ...any of these tags. */
  tagsAny?: string[];
  /** ...none of these tags. */
  tagsNone?: string[];
  /** Came from any of these ads (`campaignSources.sourceId`). */
  adSourceIds?: string[];
  /** One broadcast's result; both or neither. */
  broadcastId?: string;
  broadcastResult?: BroadcastResultFilter;
  activity?: ContactActivity;
  q?: string;
  broadcastEligibility?: "all" | "eligible" | "retained_only";
  /** The Contacts tab ("auto") or the Set aside tab ("excluded"). */
  broadcastEligibilityMode?: "all" | "auto" | "excluded";
}

/**
 * A broadcast's result, as a filter: got it, read it, got it but didn't
 * read, didn't get it, or weren't in it.
 */
export type BroadcastResultFilter =
  | "reached"
  | "read"
  | "unread"
  | "failed"
  | "not_in_it";

/** When they last messaged you. Quiet = messaged before, not since. */
export type ContactActivity =
  | "messaged_7"
  | "messaged_30"
  | "messaged_90"
  | "quiet_30"
  | "quiet_60"
  | "quiet_90"
  | "never";

/**
 * The filter a broadcast or drip audience saves (mode "filter"). Contacts
 * turns `tags` into `tagsAll` and the broadcast fields into `broadcast`.
 */
export interface AudienceFilter {
  tagsAll?: string[];
  tagsAny?: string[];
  tagsNone?: string[];
  adSourceIds?: string[];
  broadcast?: { id: string; result: BroadcastResultFilter };
  activity?: ContactActivity;
}

export type BulkContactAction =
  | "add_tags"
  | "remove_tags"
  | "delete"
  | "set_aside"
  | "bring_back";

/** The Make room dialog's ready-made lists. */
export type ContactLimitList =
  | "make_room"
  | "offers_off"
  | "not_on_whatsapp"
  | "inactive";

export interface BulkContactActionPayload {
  action: BulkContactAction;
  /** Set aside a ready-made list instead of ticked or filtered contacts. */
  list?: ContactLimitList;
  tags?: string[];
  /** The ticked contacts (up to 1,000)... */
  subscriberIds?: string[];
  /** ...or every contact matching the list's filter, with its count. */
  filter?: Omit<ContactFilter, "q"> & { q?: string };
  expectedCount?: number;
}

export interface BulkContactActionResponse {
  status: string;
  /** Plain words, e.g. "Added "VIP" to 2 contacts." Shown as the toast. */
  message: string;
  data: {
    matched: number;
    changed?: number;
    deleted?: number;
  };
}

export interface ImportSubscribersResponse {
  status: string;
  message: string;
  data: {
    summary: {
      totalRows: number;
      validRows: number;
      newSubscribers: number;
      updatedSubscribers: number;
      skippedRows: Array<{ phoneNumber?: string; reason: ImportSkipReason }>;
      dryRun: boolean;
      currentSubscriberCount: number;
      reactivatedSubscribers?: number;
      /** The plan's broadcast list size (null when there's no limit). */
      subscriberLimit?: number | null;
      /** Dry run only: how many contacts there will be after the import. */
      contactsAfterImport?: number;
    };
  };
}

export interface BulkDeleteSubscribersResponse {
  status: string;
  message: string;
  data: {
    deletedCount: number;
  };
}
