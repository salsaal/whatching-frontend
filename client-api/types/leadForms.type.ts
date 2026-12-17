// Meta lead forms (backend docs/LEAD_FORMS.md). Every answer is
// { status: 'success', data }.

import type { DripComponent, DripSendWindow } from "./drips.type";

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
  /** Drips that start on this form, without its welcome message. */
  drips: LeadFormDrip[];
  /**
   * The form's "Welcome message" (store pass 2, L2): null when none is set.
   * Missing from servers before that change, which hides the line.
   */
  welcome?: LeadFormWelcome | null;
}

/** A one-message drip every new lead from the form gets right away. */
export interface LeadFormWelcome {
  dripId: string;
  templateId: string | null;
  templateName: string | null;
  templateLanguage?: string | null;
  /** The filled-in values, as for a drip message. */
  components: DripComponent[];
  status: "active" | "paused";
  /** Whatching paused it (e.g. WhatsApp paused the template). */
  needsFix: boolean;
  pausedReasonText: string | null;
  /** Messages added after it in the drip builder. */
  followUps: number;
  sendWindow: DripSendWindow;
}

export interface LeadFormWelcomeInput {
  templateId: string;
  components?: DripComponent[];
  /** The first time only. */
  consentConfirmed?: boolean;
  /** The first time only; the default number when left out. */
  phoneNumberId?: string;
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
