import { BotSettings } from "./bot.type";

export type ConversationStatus = "open" | "pending" | "resolved";
export type ConversationPriority = "low" | "normal" | "high";
export type ConversationMode = "interactive" | "ai_fallback" | "agent_manual";
export type ConversationChannel = "whatsapp" | "instagram";
export type ManualTakeoverSource =
  | "dashboard"
  | "whatsapp_business_app"
  | "instagram_app"
  | "automation_handoff";
export type MessageDirection = "inbound" | "outbound" | "system";
export type MessageSource =
  | "customer"
  | "agent"
  | "bot"
  | "system"
  | "broadcast";
export type MessageType =
  | "text"
  | "image"
  | "audio"
  | "document"
  | "video"
  | "template"
  | "interactive"
  | "location"
  | "contacts"
  | "system"
  | "unknown";

export interface ChatUser {
  _id?: string;
  id?: string;
  name: string;
  email: string;
  phoneNumber?: string;
}

/**
 * The team's note on a contact (up to 2,000 characters). Never sent to the
 * customer or given to the AI.
 */
export interface ContactNote {
  text: string;
  /** Who saved it last: their name once looked up, else their id. */
  updatedBy?: { _id?: string; name?: string } | string | null;
  updatedAt?: string | null;
}

/** A drip a tag puts someone in, or takes them out of (its goal). */
export interface TagDripEffect {
  id: string;
  name: string;
  paused?: boolean;
}

/** Tag name → the drips adding it starts or ends (only tags that do). */
export interface TagEffectsResponse {
  status: string;
  data: {
    tags: Record<
      string,
      { startsDrips: TagDripEffect[]; endsDrips: TagDripEffect[] }
    >;
  };
}

export interface UpdateConversationContactPayload {
  /** "" or null removes it. */
  note?: string | null;
  addTags?: string[];
  removeTags?: string[];
}

export interface UpdateConversationContactResponse {
  status: string;
  data: {
    conversation: Conversation;
    startsDrips: TagDripEffect[];
    endsDrips: TagDripEffect[];
  };
}

export interface ConversationSubscriber {
  _id: string;
  phoneNumber?: string;
  waId?: string;
  /** Set for a customer with a WhatsApp username; they may have no phone. */
  whatsappUsername?: string;
  firstName?: string;
  lastName?: string;
  instagramUserId?: string;
  instagramUsername?: string;
  instagramProfilePictureUrl?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
  isOptedIn?: boolean;
  optInSource?: string;
  lastInteraction?: string;
  lastInboundAt?: string;
  lastOutboundAt?: string;
  spamMutedUntil?: string;
  spamMutedReason?: string;
  note?: ContactNote | null;
}

export interface ReplyWindow {
  isOpen: boolean;
  expiresAt: string | null;
  remainingMs: number;
}

export interface WhatsAppSenderSummary {
  phoneNumberRecordId?: string;
  phoneNumberId: string;
  displayPhoneNumber?: string | null;
  verifiedName?: string | null;
  wabaId?: string;
}

export interface Conversation {
  _id: string;
  orgId: string;
  subscriberId: ConversationSubscriber;
  assignedTo?: ChatUser | null;
  manualTakeoverBy?: ChatUser | null;
  status: ConversationStatus;
  lastMessage?: string;
  lastMessageAt?: string;
  lastInboundAt?: string;
  lastOutboundAt?: string;
  unreadCount: number;
  channel: ConversationChannel;
  priority: ConversationPriority;
  mode: ConversationMode;
  createdAt: string;
  updatedAt: string;
  replyWindow: ReplyWindow;
  whatsappSender?: WhatsAppSenderSummary | null;
  botState?: {
    mode: ConversationMode;
    activeFlowId?: string | null;
    activeTriggerKey?: string | null;
    automationPausedUntil?: string | null;
    lastBotMessageId?: string | null;
  };
  takeoverState?: {
    handoffRequestedAt?: string | null;
    handoffReason?: string | null;
    manualTakeoverAt?: string | null;
    manualTakeoverSource?: ManualTakeoverSource | null;
    manualTakeoverBy?: ChatUser | null;
    lastAgentReplyAt?: string | null;
  };
}

/** A customer's emoji reaction; stored as its own message. */
export interface MessageReaction {
  /** Null when the customer removed their reaction. */
  emoji: string | null;
  removed: boolean;
  /** The WhatsApp id of the message they reacted to. */
  reactedToMetaMessageId: string | null;
}

/**
 * What Meta said about a message the inbox can't show. Every field can be
 * null, and messages from before Nov 2026 don't have it.
 */
export interface UnsupportedMessageDetails {
  metaType: string | null;
  originalType: string | null;
  errorCode: string | null;
  errorTitle: string | null;
  errorDetails: string | null;
}

/** A sent template's header, as the customer saw it. */
export interface TemplateSnapshotHeader {
  format: "TEXT" | "IMAGE" | "VIDEO" | "DOCUMENT" | "LOCATION" | string;
  text?: string;
  mediaUrl?: string;
  fileName?: string;
  location?: {
    name?: string;
    address?: string;
    latitude?: number;
    longitude?: number;
  };
}

export interface TemplateSnapshotButton {
  type:
    | "QUICK_REPLY"
    | "URL"
    | "PHONE_NUMBER"
    | "COPY_CODE"
    | "OTP"
    | "FLOW"
    | string;
  text: string;
  url?: string;
  phoneNumber?: string;
  code?: string;
}

/**
 * A sent template as the customer saw it: header, filled-in body, footer,
 * buttons, carousel cards (backend conversations pass, item 4). `restored`
 * when it was filled in later from the template as it is now.
 */
export interface TemplateSnapshot {
  name: string;
  language?: string;
  category?: string;
  header?: TemplateSnapshotHeader;
  body?: string;
  footer?: string;
  buttons?: TemplateSnapshotButton[];
  cards?: Array<{
    header?: TemplateSnapshotHeader;
    body?: string;
    buttons?: TemplateSnapshotButton[];
  }>;
  restored?: boolean;
}

export interface MessageDeliveryState {
  state: string | null;
  isQueued?: boolean;
  isSent?: boolean;
  isDelivered?: boolean;
  isRead?: boolean;
  isFailed?: boolean;
  failedAt?: string | null;
  /** Why it wasn't delivered, in plain words; null unless it failed. */
  failureText?: string | null;
}

export interface ChatMessage {
  _id: string;
  orgId: string;
  conversationId: string;
  subscriberId: string;
  metaMessageId?: string;
  direction: MessageDirection;
  source: MessageSource;
  senderUserId?: ChatUser | null;
  type: MessageType;
  templateId?: string;
  displayType: string;
  senderRole: "customer" | "agent" | "bot" | "system" | "broadcast";
  status: "queued" | "received" | "sent" | "delivered" | "read" | "failed";
  payload: {
    text?: string;
    caption?: string;
    mediaUrl?: string;
    filename?: string;
    mimeType?: string;
    location?: {
      latitude: number;
      longitude: number;
      name?: string;
      address?: string;
    };
    sticker?: { animated?: boolean };
    reaction?: MessageReaction;
    unsupported?: UnsupportedMessageDetails;
    /** Set on order messages sent for a connected store. */
    storeOrder?: { orderNumber?: string; kind?: string };
    /** Set on cart reminders sent for a connected store. */
    storeCart?: { connectionId?: string; cartId?: string; step?: number };
    /** Sent from the WhatsApp Business app on the business's phone. */
    sentFromWhatsAppBusinessApp?: boolean;
    /** Changed after sending (by the customer, or in the phone app). */
    edited?: boolean;
    editedAt?: string;
    /** Deleted after sending; the content is cleared. */
    revoked?: boolean;
    revokedAt?: string;
    [key: string]: unknown;
  };
  attachment?: {
    mediaUrl: string | null;
    mimeType: string | null;
    filename: string | null;
    publicId: string | null;
    storageStatus: string | null;
    /** The file was removed after 15 days; mediaUrl is null. */
    expired?: boolean;
    /**
     * Not saved: the workspace had no plan when it came in (backend
     * 277af46); mediaUrl is null.
     */
    notSaved?: boolean;
  } | null;
  interactive?: {
    interactiveType: string | null;
    replyId: string | null;
    replyTitle: string | null;
  } | null;
  systemEvent?: {
    eventType: string | null;
    message: string | null;
  } | null;
  /**
   * Another business's automatic answer to our template (backend app-number
   * safeguards): the bot doesn't answer it and drips don't stop for it.
   */
  autoReply?: boolean;
  replyContext?: {
    messageId: string | null;
    metaMessageId: string | null;
    previewText?: string | null;
    direction?: string | null;
    source?: string | null;
  } | null;
  /** A sent template as the customer saw it; null on older messages. */
  template?: TemplateSnapshot | null;
  /**
   * A WhatsApp form: sent ({ formId, name }), or filled in by the customer
   * (with its answers). Null on other messages.
   */
  form?: {
    formId: string;
    name: string;
    answers?: Array<{ label: string; value: string }>;
  } | null;
  deliveryState?: MessageDeliveryState | null;
  errorMessage?: string;
  errorCategory?: string;
  paymentSetupUrl?: string;
  whatsappSender?: WhatsAppSenderSummary | null;
  sentAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatBootstrapResponse {
  status: string;
  data: {
    sidebar: {
      total: number;
      open: number;
      pending: number;
      resolved: number;
      unread: number;
    };
    currentUser: ChatUser;
    messaging: {
      metaStatus: string;
      phoneNumberId: string | null;
      displayPhoneNumber: string | null;
      whatsAppPhoneNumbers?: {
        planLimit: number | null;
        activeCount: number;
        remainingActiveSlots: number | null;
        phoneNumbers: Array<Record<string, unknown>>;
      };
    };
    bot: {
      settings: BotSettings | null;
      defaultFlowReady: boolean;
      aiUsage?: Record<string, unknown>;
    };
  };
}

export interface ConversationListParams {
  page?: number;
  limit?: number;
  status?: ConversationStatus | "all";
  assignedTo?: string;
  priority?: ConversationPriority | "all";
  mode?: ConversationMode | "all";
  unreadOnly?: boolean;
  pendingEscalation?: boolean;
  search?: string;
  channel?: ConversationChannel | "all";
  phoneNumberId?: string;
  /** One contact's chats (one per channel and number), newest first. */
  subscriberId?: string;
  /** The next page: `nextCursor` from the page before. */
  before?: string;
}

export interface ConversationListResponse {
  status: string;
  results: number;
  pagination: {
    /** First page only (pages after it come by `before`). */
    page?: number;
    limit: number;
    total?: number;
    totalPages?: number;
    hasMore?: boolean;
    /** Pass as `before` for the next page; null on the last. */
    nextCursor?: string | null;
  };
  data: {
    /** First page only; later pages don't recount (null). */
    summary: {
      total: number;
      open: number;
      pending: number;
      resolved: number;
      unread: number;
      agentManual: number;
      escalations: number;
    } | null;
    conversations: Conversation[];
  };
}

export interface ConversationResponse {
  status: string;
  data: {
    conversation: Conversation;
  };
}

export interface ConversationMessagesResponse {
  status: string;
  results: number;
  pagination: {
    limit: number;
    hasMore: boolean;
    nextCursor: string | null;
  };
  data: {
    conversation: {
      id: string;
      unreadCount: number;
    };
    messages: ChatMessage[];
  };
}

export interface ConversationContextResponse {
  status: string;
  data: {
    conversation: Conversation;
    subscriber: ConversationSubscriber;
    mediaSummary: Array<{ _id: string; count: number }>;
  };
}

export interface SendConversationReplyPayload {
  text?: string;
  caption?: string;
  messageType?: "text" | "image" | "document" | "audio" | "video";
  mediaId?: string;
  attachment?: File | null;
  replyToMessageId?: string;
  /** "Send anyway" after the same-message warning (REPEATED_MESSAGE). */
  confirmRepeat?: boolean;
}

export interface SendConversationReplyResponse {
  status: string;
  message: string;
  data: {
    message: ChatMessage;
    conversationId: string;
    messageType: string;
  };
}

export type TemplateSendParameter = {
  type: string;
  text?: string;
  payload?: string;
  image?: { link: string };
  video?: { link: string };
  document?: { link: string };
  [key: string]: unknown;
};

export interface TemplateSendComponent {
  type: string;
  sub_type?: string;
  index?: number | string;
  parameters?: TemplateSendParameter[];
  [key: string]: unknown;
}

export interface SendTemplateMessagePayload {
  phoneNumber?: string;
  subscriberId?: string;
  countryIso?: string;
  templateName: string;
  languageCode?: string;
  components?: TemplateSendComponent[];
  phoneNumberId?: string;
  quickReplyRoutes?: Array<{
    index: number;
    label?: string;
    triggerKey: string;
  }>;
}

export interface SendTemplateMessageResponse {
  status: string;
  message: string;
  data: {
    message?: ChatMessage;
    messageId?: string;
    queueStatus: string;
    billingMode?: string;
  };
}
