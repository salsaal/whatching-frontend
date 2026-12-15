// Meta lead forms (backend docs/LEAD_FORMS.md). Every answer is
// { status: 'success', data }.

export type LeadPageStatus =
  | "connected"
  | "needs_attention"
  | "needs_reconnect";

export interface LeadPage {
  pageId: string;
  name: string;
  status: LeadPageStatus;
  /** A plain sentence when the Page isn't connected. */
  problemText: string | null;
  connectedAt: string | null;
  lastLeadAt: string | null;
}

export interface LeadFormDrip {
  id: string;
  name: string;
  status: string;
}

export interface LeadForm {
  formId: string;
  pageId: string;
  name: string;
  /** "ACTIVE", "ARCHIVED"…, or null when Meta doesn't say. */
  metaStatus: string | null;
  leadCount: number;
  lastLeadAt: string | null;
  /** Deleted in Facebook. */
  missing: boolean;
  /** The tag its leads get: "Lead: Spring offer". */
  tag: string;
  drips: LeadFormDrip[];
}

export interface LeadCounts {
  total: number;
  added: number;
  waiting: number;
  failed: number;
  checkPhone: number;
  noPhone: number;
}

export interface LeadFormsOverview {
  /** The launch switch: false hides lead forms everywhere. */
  available: boolean;
  /** Facebook's login setup for lead forms; null when closed or unset. */
  loginConfigId?: string | null;
  /** False without a paid plan (only matters when available). */
  allowed: boolean;
  pages: LeadPage[];
  forms: LeadForm[];
  counts: LeadCounts;
  rules: { autoMessageMaxAgeDays: number; importMax: number };
}

export type LeadStatus =
  | "received"
  | "added"
  | "no_phone"
  | "check_phone"
  | "waiting"
  | "failed"
  | "skipped";

export interface LeadAnswer {
  key: string;
  label: string;
  value: string;
}

export interface Lead {
  id: string;
  formId: string;
  formName: string | null;
  adId: string | null;
  adName: string | null;
  name: string | null;
  phone: string | null;
  email: string | null;
  answers: LeadAnswer[];
  status: LeadStatus;
  statusText: string;
  messaging: string | null;
  messagingText: string | null;
  source: "webhook" | "catch_up" | "import";
  contactId: string | null;
  createdAt: string;
}

export interface LeadsPage {
  leads: Lead[];
  nextBefore: string | null;
}

/** A Page offered after the Facebook login. */
export interface LeadPageChoice {
  pageId: string;
  name: string;
  connected: boolean;
  connectedElsewhere: boolean;
  canReadLeads: boolean;
}

export interface LeadConnectResult {
  needsChoice: boolean;
  pages: LeadPageChoice[];
}

export interface LeadPageResult {
  pageId: string;
  name: string;
  connected: boolean;
  reason?: string;
  reasonText?: string;
}

export interface LeadFormsReply<T> {
  status: string;
  data: T;
}
