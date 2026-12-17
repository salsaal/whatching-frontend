export type InstagramStatus = "pending" | "ready" | "disconnected" | string;

export interface InstagramAlert {
  code: string;
  severity?: string;
  message?: string;
  createdAt?: string;
  lastTriggeredAt?: string;
}

/** One plain answer to "is Instagram working?" (backend d9af40f). */
export type InstagramHealth =
  | "working"
  | "needs_attention"
  | "needs_reconnect"
  | "not_connected";

export interface InstagramConfig {
  pageId: string | null;
  igBusinessAccountId: string | null;
  status: InstagramStatus;
  connectedAt: string | null;
  webhookVerifiedAt: string | null;
  username: string | null;
  name?: string | null;
  biography?: string | null;
  website?: string | null;
  profilePictureUrl: string | null;
  followersCount?: number | null;
  followsCount?: number | null;
  mediaCount?: number | null;
  lastProfileSyncAt?: string | null;
  tokenExpiresAt: string | null;
  lastHealthCheckAt: string | null;
  /** Problems Instagram reported, e.g. a token that needs reconnecting. */
  activeAlerts?: InstagramAlert[];
  health?: InstagramHealth;
  /** A plain sentence; null when working. Shown as is. */
  healthText?: string | null;
  webhookSubscribedAt?: string | null;
  /** When Instagram last sent this account anything (every 10 min at most). */
  lastEventAt?: string | null;
}

export interface InstagramStatusResponse {
  status: string;
  data: {
    instagram: InstagramConfig;
    enabledForPlan: boolean;
  };
}

export interface ConnectInstagramLoginPayload {
  code: string;
  redirectUri: string;
  pageId?: string;
  igBusinessAccountId?: string;
}

/** Refresh profile: always 200; profileSyncError says it didn't work. */
export interface InstagramSyncResponse {
  status: string;
  data: {
    instagram: InstagramConfig;
    profileSynced?: boolean;
    profileSyncError?: string | null;
  };
}

export interface InstagramConnectResponse {
  status: string;
  data: {
    instagram: InstagramConfig;
    warnings?: Array<{ code: string; message: string }>;
  };
}

export interface InstagramMedia {
  _id: string;
  mediaId: string;
  caption?: string;
  mediaType?: string;
  mediaProductType?: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
  permalink?: string;
  timestamp?: string;
  commentsCount?: number;
  likeCount?: number;
  isCommentAutomationEligible?: boolean;
  eligibilityIssues?: string[];
  lastSyncedAt?: string;
}

export interface InstagramPagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface InstagramMediaResponse {
  status: string;
  results: number;
  data: {
    media: InstagramMedia[];
    pagination: InstagramPagination;
  };
}

export type InstagramTriggerType =
  | "default"
  | "first_dm"
  | "keyword"
  | "story_reply"
  | "story_mention"
  | "comment_private_reply_opened"
  | "manual_start";

export type InstagramBlockType =
  | "send_text"
  | "send_image"
  | "send_video"
  | "quick_replies"
  | "button_template"
  | "generic_template"
  | "follow_condition"
  | "tag_subscriber"
  | "handoff_to_agent"
  | "pause_automation"
  | "end_flow";

export type InstagramActionType =
  | "go_to_node"
  | "handoff_to_agent"
  | "pause_automation"
  | "end_flow"
  | "tag_subscriber"
  | "open_url";

export interface InstagramCanvasAction {
  actionId: string;
  type: InstagramActionType;
  label?: string;
  replyId?: string;
  nextNodeId?: string;
  nextTriggerKey?: string;
  url?: string;
  tags?: string[];
  pauseMinutes?: number;
  reason?: string;
  condition?: string;
  metadata?: Record<string, unknown>;
}

export interface InstagramQuickReply {
  /** Stable id: the option's wire leaves from this. Never changes. */
  actionId?: string;
  replyId?: string;
  payload?: string;
  label?: string;
  title?: string;
  contentType?: "text" | "user_phone_number" | "user_email";
}

export interface InstagramTemplateButton {
  actionId?: string;
  type?: "postback" | "web_url";
  label?: string;
  title?: string;
  replyId?: string;
  payload?: string;
  url?: string;
}

export interface InstagramGenericCard {
  title?: string;
  subtitle?: string;
  imageUrl?: string;
  image_url?: string;
  mediaId?: string;
  mediaName?: string;
  mediaType?: "image" | "video";
  defaultActionUrl?: string;
  buttons?: InstagramTemplateButton[];
}

export interface InstagramCanvasContent {
  text?: string;
  mediaId?: string;
  mediaName?: string;
  quickReplies?: InstagramQuickReply[];
  buttons?: InstagramTemplateButton[];
  cards?: InstagramGenericCard[];
  tags?: string[];
  minutes?: number;
  pauseMinutes?: number;
  reason?: string;
  followsTriggerKey?: string;
  notFollowsTriggerKey?: string;
  unknownTriggerKey?: string;
  [key: string]: unknown;
}

export interface InstagramCanvasNode {
  id: string;
  type?: "instagramBlock" | string;
  position?: { x: number; y: number };
  data?: {
    id?: string;
    name?: string;
    label?: string;
    triggerType?: InstagramTriggerType;
    triggerKey?: string;
    keywords?: string[];
    blockType?: InstagramBlockType;
    content?: InstagramCanvasContent;
    actions?: InstagramCanvasAction[];
    locked?: boolean;
    metadata?: Record<string, unknown>;
  };
  triggerType?: InstagramTriggerType;
  triggerKey?: string;
  keywords?: string[];
  name?: string;
  blockType?: InstagramBlockType;
  content?: InstagramCanvasContent;
  actions?: InstagramCanvasAction[];
  locked?: boolean;
  metadata?: Record<string, unknown>;
}

export interface InstagramCanvasEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  actionId?: string;
  replyId?: string;
  data?: Record<string, unknown>;
}

export interface InstagramCanvasState {
  version: number;
  defaultTriggerKey?: string;
  nodes: InstagramCanvasNode[];
  edges: InstagramCanvasEdge[];
  viewport?: { x: number; y: number; zoom: number };
  updatedAt?: string;
  updatedBy?: string;
}

/** GET /instagram/canvases/starters: the two ways to start a flow. */
export interface InstagramCanvasStarter {
  id: string;
  name: string;
  description: string;
  state: InstagramCanvasState;
}

export type InstagramCanvasStatus = "active" | "inactive" | "archived";

export interface InstagramCanvasRecord {
  _id: string;
  orgId?: string;
  name: string;
  status: InstagramCanvasStatus;
  latestDraftVersionId?: string;
  latestPublishedVersionId?: string;
  activePublishedVersionId?: string;
  draftState?: InstagramCanvasState;
  publishedState?: InstagramCanvasState | null;
  draftRevision?: number;
  /** List only: blocks in the draft. */
  blockCount?: number;
  /** List only: has been applied at least once. */
  hasLiveVersion?: boolean;
  /** List only: null until the flow has been applied. */
  pendingChangeCount?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface InstagramCanvasVersion {
  _id: string;
  canvasId: string;
  type: "draft" | "published";
  versionNumber: number;
  state?: InstagramCanvasState;
  publishedState?: InstagramCanvasState;
  createdAt?: string;
  updatedAt?: string;
}

export interface InstagramCanvasesResponse {
  status: string;
  results: number;
  data: {
    canvases: InstagramCanvasRecord[];
  };
}

/** How the draft differs from the version customers get. */
export interface InstagramDraftChanges {
  neverPublished: boolean;
  hasUnpublishedChanges: boolean;
  changedBlockCount: number;
  addedBlockIds: string[];
  removedBlockIds: string[];
  changedBlockIds: string[];
  startChanged: boolean;
}

/** Whether and where this flow answers customers. */
export interface InstagramCanvasLiveInfo {
  hasLiveVersion: boolean;
  isActive: boolean;
  automationEnabled: boolean;
  aiEnabled: boolean;
  account: {
    username: string;
    name: string | null;
    profilePictureUrl: string | null;
    connected: boolean;
  } | null;
}

export interface InstagramCanvasDetailResponse {
  status: string;
  data: {
    canvas: InstagramCanvasRecord;
    draftVersion?: InstagramCanvasVersion | null;
    latestPublishedVersion?: InstagramCanvasVersion | null;
    draftRevision?: number;
    draftChanges?: InstagramDraftChanges;
    live?: InstagramCanvasLiveInfo;
  };
}

/** A draft save, discard or restore. */
export interface InstagramCanvasDraftSaveResponse {
  status: string;
  data: {
    canvasId: string;
    draftState?: InstagramCanvasState;
    draftRevision?: number;
    draftChanges?: InstagramDraftChanges;
    updatedAt?: string;
  };
}

/** One problem found by the backend; `message` is shown as-is. */
export interface InstagramFlowIssue {
  severity: "error" | "warning";
  code: string;
  message: string;
  nodeId?: string;
  blockName?: string;
  /** Which option the problem is about. */
  actionId?: string;
  /** e.g. "content.cards.1.title", "content.buttons.0.url", "keywords". */
  field?: string;
}

/** How customers reach a block. */
export type InstagramFlowEntryPoint =
  | { kind: "start"; greetings: string[] }
  | { kind: "welcome" }
  | { kind: "keyword"; keywords: string[] }
  | { kind: "story_reply"; keywords: string[] }
  | { kind: "story_mention" }
  | { kind: "comment_reply" }
  | { kind: "ai" }
  | {
      kind: "option";
      fromNodeId: string;
      fromBlockName: string;
      label?: string;
    }
  | { kind: "next"; fromNodeId: string; fromBlockName: string }
  | {
      kind: "follower_check";
      fromNodeId: string;
      fromBlockName: string;
      condition: string;
    };

export interface InstagramCanvasValidation {
  valid: boolean;
  errors: string[];
  warnings: string[];
  issues?: InstagramFlowIssue[];
  analysis?: Record<
    string,
    { reachable: boolean; entryPoints: InstagramFlowEntryPoint[] }
  >;
  summary: {
    nodeCount: number;
    edgeCount: number;
    triggerCount: number;
    replyRouteCount: number;
  };
}

export interface InstagramCanvasValidationResponse {
  status: string;
  data: {
    validation: InstagramCanvasValidation;
  };
}

export interface InstagramCanvasPublishResponse {
  status: string;
  data: {
    canvas?: InstagramCanvasRecord;
    publishedVersion?: InstagramCanvasVersion;
    draftRevision?: number;
    draftChanges?: InstagramDraftChanges;
    validation?: InstagramCanvasValidation;
  };
}

/** One applied version, for version history. */
export interface InstagramCanvasVersionSummary {
  _id: string;
  versionNumber: number;
  publishedAt: string | null;
  publishedBy: { _id: string; name: string } | null;
  blockCount: number | null;
  isLive: boolean;
}

export interface InstagramCanvasVersionsResponse {
  status: string;
  data: { versions: InstagramCanvasVersionSummary[] };
}

export interface InstagramCommentRule {
  _id: string;
  name: string;
  status: "draft" | "enabled" | "disabled" | "archived";
  scope: "all_media" | "specific_media";
  mediaIds: string[];
  media?: InstagramMedia[];
  keywordMode: "any" | "all";
  keywords: string[];
  publicReplyText?: string;
  /** 0–2 more versions; one of all of them is picked at random. */
  publicReplyAlternatives?: string[];
  privateReplyText?: string;
  sendPublicReply: boolean;
  sendPrivateReply: boolean;
  cooldownSeconds: number;
  /** This week, from the automation log. */
  stats?: {
    repliesThisWeek: number;
    failedThisWeek: number;
    lastRepliedAt: string | null;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface InstagramCommentRulePayload {
  name: string;
  status?: "draft" | "enabled" | "disabled" | "archived";
  scope?: "all_media" | "specific_media";
  mediaIds?: string[];
  keywordMode?: "any" | "all";
  keywords?: string[];
  publicReplyText?: string;
  publicReplyAlternatives?: string[];
  privateReplyText?: string;
  sendPublicReply?: boolean;
  sendPrivateReply?: boolean;
  cooldownSeconds?: number;
}

export interface InstagramCommentRulesResponse {
  status: string;
  results: number;
  data: {
    rules: InstagramCommentRule[];
    pagination: InstagramPagination;
  };
}

export interface InstagramCommentRuleResponse {
  status: string;
  data: {
    rule: InstagramCommentRule;
  };
}

export interface InstagramAutomationLog {
  _id: string;
  ruleId?: string;
  flowId?: string;
  subscriberId?: string;
  conversationId?: string;
  instagramUserId?: string;
  mediaId?: string;
  commentId?: string;
  messageId?: string;
  action: string;
  status: "success" | "failed" | "skipped";
  providerResponse?: Record<string, unknown>;
  error?: string;
  dedupeKey: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface InstagramAutomationSettings {
  isAutomationEnabled: boolean;
  isAiEnabled: boolean;
  systemPrompt?: string;
  defaultTriggerKey?: string;
  greetingKeywords?: string[];
  optOutKeywords?: string[];
  escalationReplyIds?: string[];
  autoTimeoutMinutes?: number;
  spamProtectionEnabled: boolean;
  spamFloodThreshold: number;
  spamFloodWindowSeconds: number;
  /** Sent to the customer when a chat is handed to the team. */
  handoffMessage?: string;
}

export type InstagramAutomationSettingsPatch = Partial<
  Pick<
    InstagramAutomationSettings,
    | "isAutomationEnabled"
    | "isAiEnabled"
    | "spamProtectionEnabled"
    | "spamFloodThreshold"
    | "spamFloodWindowSeconds"
    | "greetingKeywords"
    | "handoffMessage"
  >
>;

export interface InstagramAutomationSettingsResponse {
  status: string;
  data: { settings: InstagramAutomationSettings };
}

export interface InstagramAutomationLogsResponse {
  status: string;
  results: number;
  data: {
    logs: InstagramAutomationLog[];
    pagination: InstagramPagination;
  };
}

/** Instagram Home: connection state and this week's counts. */
export interface InstagramOverview {
  health: InstagramHealth;
  healthText: string | null;
  lastEventAt: string | null;
  comments: {
    rulesOn: number;
    repliesThisWeek: number;
    failedThisWeek: number;
  };
  dms: { on: boolean; flowName: string | null; chatsAnsweredThisWeek: number };
  ai: { on: boolean; repliesThisWeek: number };
}

export interface InstagramOverviewResponse {
  status: string;
  data: { overview: InstagramOverview };
}

export type InstagramActivityStatus =
  | "done"
  | "waiting"
  | "failed"
  | "skipped"
  | "in_progress";

/** One thing the automation did; `text` is a ready plain sentence. */
export interface InstagramActivityItem {
  id: string;
  kind: "comment" | "dm";
  at: string;
  status: InstagramActivityStatus;
  text: string;
  /** What they commented. */
  comment: string | null;
  person: {
    username?: string | null;
    name?: string | null;
    /** The contact, so "Open chat" opens their chat (backend 647f616). */
    subscriberId?: string | null;
  } | null;
  post: {
    mediaId: string;
    caption: string | null;
    thumbnailUrl: string | null;
    permalink: string | null;
  } | null;
  rule: { id: string; name: string | null } | null;
  conversationId: string | null;
  /** DMs: what the bot sent. */
  preview?: string | null;
}

export interface InstagramActivityResponse {
  status: string;
  data: { items: InstagramActivityItem[]; nextBefore: string | null };
}

/** Get latest posts: up to about 500 posts; hasMore when Instagram has more. */
export interface InstagramMediaSyncResponse {
  status: string;
  data: {
    synced: number;
    hasMore?: boolean;
    paging?: { cursors?: { after?: string } } | null;
  };
}
