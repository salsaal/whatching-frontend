import { BroadcastAudience } from "./broadcasts.type";

export type DripStatus = "draft" | "active" | "paused" | "archived";

/**
 * Where the drip is, from the server, so the app never guesses: scheduled
 * (starts later), waiting_for_people (automatic, nobody yet), done (people
 * you chose, all finished), needs_fix (Whatching paused it, or its store is
 * gone). Drives the chip and the header; `status` stays for filters.
 */
export type DripState =
  | "draft"
  | "scheduled"
  | "running"
  | "waiting_for_people"
  | "done"
  | "paused"
  | "needs_fix"
  | "ended";

export type DripWaitingReason =
  | "sending_hours"
  | "once_a_day"
  | "daily_limit"
  | "whatsapp_limit_retry"
  | "chatting"
  // Held while a Whatching admin has paused the workspace; carries on after.
  | "workspace_paused";

/**
 * How people join: added by the business ("manual"), or on their own when
 * they get a tag, message you from an ad, message you for the first time,
 * or place a store order.
 */
export type DripTriggerType =
  | "manual"
  | "tag_added"
  | "ad_lead"
  | "first_message"
  | "order_placed"
  | "lead_form";

export interface DripTrigger {
  type: DripTriggerType;
  tag?: string | null;
  /** ad_lead: the chosen ads; empty for any ad. */
  adSourceIds?: string[] | null;
  /** lead_form: the chosen Meta forms; empty for any form. */
  leadFormIds?: string[] | null;
}

export type DripJoinedBy =
  | "hand"
  | "tag"
  | "ad"
  | "first_message"
  | "order"
  | "lead_form";

/** What a reply does: stop the drip, pause while chatting, or carry on. */
export type DripOnReply = "stop" | "pause" | "continue";

export type DripComponent = Record<string, unknown>;

export interface DripStep {
  /** 1-based. */
  step: number;
  templateId: string;
  templateName: string;
  templateLanguage: string;
  templateCategory: string | null;
  hasStopButton: boolean;
  /** Variable values, in the broadcast composer's shape (no header file). */
  components: DripComponent[];
  delayMinutes: number;
}

export interface DripSendWindow {
  startHour: number;
  endHour: number;
  timezone: string;
}

export interface DripContactTotals {
  active: number;
  completed: number;
  stopped: number;
  total: number;
}

export interface Drip {
  id: string;
  name: string;
  status: DripStatus;
  /** Missing from servers before 8 Dec 2026: see getDripState. */
  state?: DripState;
  /** A scheduled start (people join then). */
  startsAt?: string | null;
  pausedBy: string | null;
  pausedReason: string | null;
  /** A plain sentence that names the message, shown as is. */
  pausedReasonText: string | null;
  /** The message a template problem is about: "Fix message 2". */
  pausedStep?: number | null;
  pausedTemplateName?: string | null;
  pausedAt?: string | null;
  /** An order drip whose store is disconnected (state needs_fix). */
  needsFixText?: string | null;
  /** E.g. an offer less than a day after another one. */
  notes?: string[];
  /** Automatic drips: people can join again this many days after they end. */
  rejoinAfterDays?: number | null;
  phoneNumberId: string | null;
  steps: DripStep[];
  sendWindow: DripSendWindow;
  trigger: DripTrigger;
  /** A lead form's "Welcome message": the form it's for, else null. */
  welcomeFormId?: string | null;
  /** Getting one of these tags ends the drip as "goal reached". */
  stopTags: string[];
  /** Placing a store order ends the drip as "goal reached". */
  stopOnOrder?: boolean;
  onReply: DripOnReply;
  /** Older field; read onReply. */
  stopOnReply: boolean;
  consentConfirmedAt?: string | null;
  activatedAt: string | null;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  contacts: DripContactTotals;
}

export interface DripStepInput {
  templateId: string;
  components: DripComponent[];
  delayMinutes: number;
}

export interface DripPayload {
  name?: string;
  phoneNumberId?: string;
  steps?: DripStepInput[];
  sendWindow?: Partial<DripSendWindow>;
  trigger?: DripTrigger;
  stopTags?: string[];
  stopOnOrder?: boolean;
  onReply?: DripOnReply;
}

export type DripAudience = Pick<
  BroadcastAudience,
  | "mode"
  | "tags"
  | "tagMatch"
  | "subscriberIds"
  | "campaignSourceIds"
  | "filter"
>;

export interface DripAudiencePreview {
  matched: number;
  willJoin: number;
  stoppedOffers: number;
  usNumbers: number;
  cantMessage: number;
  warnings: unknown[];
}

export interface StartDripPayload {
  /** Not sent for a tag drip. */
  audience?: DripAudience;
  /** Tag drips: also add the contacts who already have the tag. */
  includeExisting?: boolean;
  consentConfirmed: true;
  scheduledAt?: string;
  scheduledLocal?: string;
  timezone?: string;
}

/** What a new drip starts with (GET /drips). */
export interface DripDefaults {
  sendWindow: DripSendWindow;
  rejoinAfterDays: number;
}

export interface DripListResult {
  drips: Drip[];
  defaults: DripDefaults | null;
}

export interface DripStepReport {
  step: number;
  templateName: string;
  sent: number;
  delivered: number;
  read: number;
  replied: number;
  stoppedOffers: number;
  notDelivered: number;
  failed: number;
  skipped: number;
  retrying: number;
}

export interface DripStopReasonCount {
  reason: string;
  text: string | null;
  /** Reaching the goal: a success, not "stopped early". */
  isGoal?: boolean;
  count: number;
}

/** People in progress waiting for message N, and when the first is due. */
export interface DripWaitingStep {
  step: number;
  count: number;
  nextAt: string | null;
}

export interface DripReport {
  drip: Drip;
  stopReasons: DripStopReasonCount[];
  waiting: Partial<Record<DripWaitingReason, number>>;
  waitingByStep?: DripWaitingStep[];
  /** Each time through counts. */
  joined?: {
    total: number;
    byHand: number;
    automatic?: number;
    byTag: number;
    byAd?: number;
    byFirstMessage?: number;
    byOrder?: number;
  };
  goal?: { reached: number; rate: number; byTag?: number; byOrder?: number };
  /** Store orders after the drip; null when no store was ever connected. */
  revenue?: {
    orders: number;
    totals: Array<{ currency: string | null; amount: string }>;
    windowDays: number;
  } | null;
  steps: DripStepReport[];
}

export type DripContactStatus = "active" | "completed" | "stopped";

/** The People tabs: "stopped" splits into reached the goal and stopped early. */
export type DripPeopleTab = "active" | "completed" | "goal" | "stopped_early";

export interface DripContactRow {
  id: string;
  contact: { id: string; name: string | null; phone: string | null } | null;
  status: DripContactStatus;
  /** 2 or more: joined this drip again (tag drips). */
  round: number;
  joinedBy?: DripJoinedBy;
  /** Held: the drip or this person is paused, so nextRunAt is null. */
  paused?: boolean;
  nextStep: number | null;
  nextRunAt: string | null;
  waitingReason: DripWaitingReason | null;
  /** The reason as a plain sentence, from the server. */
  waitingReasonText?: string | null;
  /** Their latest message; status "waiting" goes out again after a fix. */
  latestMessage?: { step: number; status: string } | null;
  stepsSent: number;
  stopReason: string | null;
  stopReasonText: string | null;
  enrolledAt: string;
  lastSentAt: string | null;
  completedAt: string | null;
  stoppedAt: string | null;
}

export interface DripContactsParams {
  /** Name or number, like the inbox search. */
  q?: string;
  status?: DripContactStatus | DripPeopleTab;
  stopReason?: string;
  page?: number;
  limit?: number;
}

export interface DripContactsPage {
  contacts: DripContactRow[];
  pagination: { page: number; limit: number; total: number; pages: number };
  /** People per tab in the whole drip, whatever the search or reason. */
  counts?: {
    active: number;
    completed: number;
    goal: number;
    stoppedEarly: number;
  };
}

/** A drip one contact is in, or was recently (the inbox contact panel). */
export interface ContactDripRow {
  id: string;
  drip: {
    id: string;
    name: string;
    status: DripStatus;
    steps: number;
    /** The drip's sending-hours zone; null on very old drips. */
    timezone?: string | null;
  };
  status: DripContactStatus;
  /** The drip is paused: nextRunAt is null until it's resumed. */
  paused?: boolean;
  round: number;
  nextStep: number | null;
  nextRunAt: string | null;
  waitingReason: DripWaitingReason | null;
  waitingReasonText?: string | null;
  stepsSent: number;
  stopReasonText: string | null;
  enrolledAt: string;
  endedAt: string | null;
}
