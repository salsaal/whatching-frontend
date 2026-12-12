export type TemplateStatus =
  | "APPROVED"
  | "PENDING"
  | "REJECTED"
  | "DRAFT"
  | "draft"
  | "pending_review"
  | "ACTION_REQUIRED"
  | string;

export type TemplateCategory = "MARKETING" | "UTILITY" | "AUTHENTICATION";

export type TemplateHeaderFormat =
  | "TEXT"
  | "IMAGE"
  | "VIDEO"
  | "DOCUMENT"
  | "LOCATION";

export type TemplateCreationType =
  | "TEXT"
  | "IMAGE"
  | "VIDEO"
  | "DOCUMENT"
  | "LOCATION"
  | "LIMITED_TIME_OFFER"
  | "CAROUSEL";

export type TemplateButtonType =
  | "URL"
  | "PHONE_NUMBER"
  | "QUICK_REPLY"
  | "COPY_CODE"
  | "CATALOG"
  /** "Fill in a form": opens one of the workspace's WhatsApp forms. */
  | "FLOW";

export interface TemplateButton {
  type: TemplateButtonType;
  text: string;
  url?: string;
  phone_number?: string;
  example?: string[];
  triggerKey?: string;
  flowTriggerKey?: string;
  payload?: string;
  /** FLOW, as Whatching saves it: the form it opens. */
  formId?: string;
  /** FLOW, as read back from Meta: the form's ID there (a number). */
  flow_id?: string | number;
  flow_action?: string;
  navigate_screen?: string;
}

export interface TemplateQuickReplyRoute {
  index: number;
  label?: string;
  triggerKey: string;
}

export interface TemplateComponent {
  type:
    | "HEADER"
    | "BODY"
    | "FOOTER"
    | "BUTTONS"
    | "LIMITED_TIME_OFFER"
    | "CAROUSEL";
  format?: TemplateHeaderFormat;
  mediaId?: string;
  text?: string;
  limited_time_offer?: {
    text: string;
    has_expiration: boolean;
  };
  example?: {
    header_handle?: string[];
    body_text?: string[][] | string[];
  };
  buttons?: TemplateButton[];
  cards?: Array<{
    components: TemplateComponent[];
  }>;
}

export interface MessageTemplate {
  _id: string;
  templateId: string;
  orgId: string;
  name: string;
  language: string;
  category: TemplateCategory | string;
  status: TemplateStatus;
  components: TemplateComponent[];
  wabaId?: string;
  createdAt: string;
  updatedAt: string;
  lastSyncedAt?: string;
  __v?: number;
  source?: "meta" | "draft";
  draftId?: string;
  metaTemplateId?: string;
  allowCategoryChange?: boolean;
  defaultMediaId?: string;
  quickReplyRoutes?: TemplateQuickReplyRoute[];
  /** Meta's quality rating: "GREEN" / "YELLOW" / "RED", or { score }. */
  qualityScore?: string | { score?: string } | null;
  /** How Meta sees it, in plain words (backend 658d4b0, safe sending 1). */
  health?: TemplateHealth;
  /**
   * Meta's code, e.g. "INVALID_FORMAT". On a draft, it can be the sentence
   * from a submit that failed.
   */
  rejectionReason?: string | null;
  /** Meta's own words on why it rejected the template, and what to change. */
  rejectionInfo?: { reason?: string; recommendation?: string } | null;
  /** Why it was rejected (or a send for review failed), in plain words. */
  rejection?: TemplateRejectionInfo | null;
  /** Edits made while approved (WhatsApp: 1 a day, 10 in 30 days). */
  approvedEditTimes?: string[];
  /** WhatsApp moved it to another category. */
  categoryChange?: { from?: string; to?: string; at?: string } | null;
}

export interface TemplateRejectionInfo {
  title: string;
  /** What to change. */
  fix: string;
  /** WhatsApp's own explanation, when it sent one. */
  note?: string;
  /** Our sentence from a send for review that failed. */
  detail?: string;
}

/** Unfinished broadcasts, live drips and Store messages that send it. */
export interface TemplateUsage {
  broadcasts: Array<{
    id: string;
    name: string;
    status: string;
    statusText?: string;
  }>;
  drips: Array<{ id: string; name: string; status: string }>;
  storeMessages: string[];
  total: number;
}

export interface TemplateUsageResponse {
  status: string;
  data: { usage: TemplateUsage };
}

export type TemplateHealthState =
  | "good"
  | "low"
  | "very_low"
  | "paused"
  | "disabled"
  | "unknown";

export interface TemplateHealth {
  state: TemplateHealthState;
  score: "GREEN" | "YELLOW" | "RED" | "UNKNOWN" | null;
  /** A plain line to show as is; null when good or unknown. */
  text: string | null;
  /** When Meta should lift a pause (3 or 6 hours); null otherwise. */
  pausedUntil: string | null;
}

export interface TemplatesResponse {
  status: string;
  results: number;
  data: {
    templates: MessageTemplate[];
  };
}

export interface TemplateResponse {
  status: string;
  message?: string;
  data: {
    template: MessageTemplate;
  };
}

export interface TemplateDraft
  extends Omit<MessageTemplate, "templateId" | "wabaId"> {
  templateId?: string;
  createdBy?: {
    _id: string;
    name: string;
    email: string;
  };
  updatedBy?: {
    _id: string;
    name: string;
    email: string;
  };
  lastSubmittedAt?: string;
}

export interface DraftsResponse {
  status: string;
  results: number;
  data: {
    drafts: TemplateDraft[];
  };
}

export interface DraftResponse {
  status: string;
  data: {
    draft: TemplateDraft;
  };
}

export interface SubmitDraftResponse {
  status: string;
  data: {
    draft: TemplateDraft;
    template?: MessageTemplate;
  };
}

export interface SyncTemplatesResponse {
  status: string;
  message: string;
  data: {
    lastSyncedAt: string;
  };
}

export interface CreateTemplatePayload {
  name: string;
  language: string;
  category: TemplateCategory;
  allowCategoryChange: boolean;
  components: TemplateComponent[];
  phoneNumberId?: string;
}

export type CreateDraftPayload = CreateTemplatePayload;

export interface UpdateDraftPayload {
  name?: string;
  language?: string;
  category?: TemplateCategory;
  allowCategoryChange?: boolean;
  components?: TemplateComponent[];
  phoneNumberId?: string;
}

export interface UpdateApprovedTemplatePayload {
  components: TemplateComponent[];
  // Only accepted by Meta for rejected or paused templates.
  category?: TemplateCategory;
  phoneNumberId?: string;
}

export interface UpdateTemplateQuickReplyRoutesPayload {
  quickReplyRoutes: TemplateQuickReplyRoute[];
  phoneNumberId?: string;
}
