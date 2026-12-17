// Drip campaigns: a contact gets 2 to 5 approved templates in order, with a
// wait between each. Plain-language helpers shared by the drip pages.

import type {
  Drip,
  DripJoinedBy,
  DripOnReply,
  DripSendWindow,
  DripState,
  DripStatus,
  DripStepReport,
  DripStopReasonCount,
  DripTrigger,
  DripTriggerType,
  DripWaitingReason
} from "@/client-api/types/drips.type";
import type {
  MessageTemplate,
  TemplateComponent
} from "@/client-api/types/templates.type";
import type { StatusPresentation } from "@/lib/statusPresentation";

export const DRIP_MIN_STEPS = 2;
export const DRIP_MAX_STEPS = 5;
export const DRIP_MIN_WAIT_MINUTES = 60;
export const DRIP_MAX_WAIT_DAYS = 60;
export const DRIP_MAX_WAIT_MINUTES = DRIP_MAX_WAIT_DAYS * 24 * 60;
export const DEFAULT_SEND_HOURS = { startHour: 10, endHour: 20 };
/** Until the server's defaults arrive (workspaces on UTC get India time). */
export const DEFAULT_DRIP_TIMEZONE = "Asia/Kolkata";

/** The quick reply that stops offers in one tap. Matched by its label. */
export const STOP_PROMOTIONS_LABEL = "Stop promotions";

// The labels the server treats as a stop tap (case and punctuation ignored).
const STOP_LABELS = new Set([
  "stop promotions",
  "stop promotion",
  "stop promos",
  "stop promo",
  "stop offers",
  "stop marketing",
  "unsubscribe",
  "unsubscribe from promos",
  "unsubscribe from promotions",
  "unsubscribe from offers"
]);

const normalizeLabel = (value: unknown) =>
  String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

export const isStopPromotionsLabel = (value: unknown) =>
  STOP_LABELS.has(normalizeLabel(value));

export const isOfferCategory = (category?: string | null) =>
  String(category || "").toUpperCase() === "MARKETING";

export const hasStopPromotionsButton = (components: TemplateComponent[] = []) =>
  components.some(
    (component) =>
      component.type === "BUTTONS" &&
      (component.buttons || []).some(
        (button) =>
          button.type === "QUICK_REPLY" && isStopPromotionsLabel(button.text)
      )
  );

/**
 * Templates a drip step can use: approved, not a login code, and from the
 * number's WhatsApp account. Text-header values go in the step's components
 * like a broadcast's; an image, video or document header comes from the
 * template's saved file.
 */
export const isDripTemplate = (template: MessageTemplate, wabaId?: string) =>
  template.status.toUpperCase() === "APPROVED" &&
  template.category?.toUpperCase() !== "AUTHENTICATION" &&
  !(wabaId && template.wabaId && template.wabaId !== wabaId);

// ---- Waits ----------------------------------------------------------------

export type WaitUnit = "hours" | "days";

export interface WaitValue {
  /** Step 1 only: send as soon as the contact joins. */
  immediate: boolean;
  /** As typed, so the field can be cleared while editing. */
  amount: string;
  unit: WaitUnit;
}

export const waitFromMinutes = (minutes: number): WaitValue => {
  if (minutes <= 0) return { immediate: true, amount: "1", unit: "days" };
  if (minutes % 1440 === 0) {
    return { immediate: false, amount: String(minutes / 1440), unit: "days" };
  }
  return {
    immediate: false,
    amount: String(Math.max(1, Math.round(minutes / 60))),
    unit: "hours"
  };
};

/** Minutes, or null when the amount isn't a whole number of at least 1. */
export const waitToMinutes = (wait: WaitValue): number | null => {
  if (wait.immediate) return 0;
  const amount = Number(wait.amount);
  if (!Number.isInteger(amount) || amount < 1) return null;
  return amount * (wait.unit === "days" ? 1440 : 60);
};

/** Why this wait can't be saved, or "". */
export const waitProblem = (wait: WaitValue, isFirst: boolean) => {
  const minutes = waitToMinutes(wait);
  if (minutes === null) return "Enter a whole number.";
  if (!isFirst && minutes < DRIP_MIN_WAIT_MINUTES) {
    return "Wait at least 1 hour.";
  }
  if (minutes > DRIP_MAX_WAIT_MINUTES) {
    return `Wait at most ${DRIP_MAX_WAIT_DAYS} days.`;
  }
  return "";
};

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

/** "right away", "3 hours", "2 days". */
export const describeWait = (minutes: number) => {
  if (minutes <= 0) return "right away";
  if (minutes % 1440 === 0) return plural(minutes / 1440, "day");
  if (minutes % 60 === 0) return plural(minutes / 60, "hour");
  return plural(minutes, "minute");
};

// ---- Sending hours ---------------------------------------------------------

/** "10:00", "20:00"; 24 is the end of the day. */
export const hourLabel = (hour: number) =>
  hour === 24 ? "Midnight" : `${String(hour).padStart(2, "0")}:00`;

export const sendHoursProblem = (startHour: number, endHour: number) =>
  endHour - startHour < 2
    ? "Sending hours must be at least 2 hours long, within one day."
    : "";

/** "10 am", "12 pm", "midnight" (24 is the end of the day). */
export const hourWords = (hour: number) => {
  if (hour === 0) return "12 am";
  if (hour === 24) return "midnight";
  if (hour === 12) return "12 pm";
  return hour < 12 ? `${hour} am` : `${hour - 12} pm`;
};

/** "India time", "UK time", "Dubai time"; never "Kolkata (IST)". */
export const timeZoneWords = (timezone?: string | null) => {
  if (!timezone) return "";
  if (timezone === "Asia/Kolkata" || timezone === "Asia/Calcutta") {
    return "India time";
  }
  if (["UTC", "Etc/UTC", "GMT", "Etc/GMT"].includes(timezone)) return "UTC";
  if (timezone === "Europe/London") return "UK time";
  const city = timezone.split("/").pop()?.replace(/_/g, " ");
  return city ? `${city} time` : timezone;
};

/**
 * 0–24 is the server's "no sending hours": messages go out any time
 * (18 Dec 2026, "configurable but not forced").
 */
export const ANY_TIME_HOURS = { startHour: 0, endHour: 24 };

export const isAnyTime = (window?: Partial<DripSendWindow> | null) =>
  window?.startHour === ANY_TIME_HOURS.startHour &&
  window?.endHour === ANY_TIME_HOURS.endHour;

/** "10 am – 8 pm, India time", or "Any time" without sending hours. */
export const sendHoursWords = (window?: Partial<DripSendWindow> | null) => {
  if (isAnyTime(window)) return "Any time";
  const start = window?.startHour ?? DEFAULT_SEND_HOURS.startHour;
  const end = window?.endHour ?? DEFAULT_SEND_HOURS.endHour;
  const zone = timeZoneWords(window?.timezone);
  return `${hourWords(start)} – ${hourWords(end)}${zone ? `, ${zone}` : ""}`;
};

/** Sending hours that reach into the night for the business. */
export const isNightTime = (startHour: number, endHour: number) =>
  startHour < 7 || endHour > 22;

// ---- Times in the drip's time zone ------------------------------------------

type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
};

const partsIn = (date: Date, timezone: string): ZonedParts => {
  let zone = timezone || "UTC";
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch {
    zone = "UTC";
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });
  }
  const parts = formatter.formatToParts(date);
  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value || 0);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour") % 24,
    minute: get("minute")
  };
};

/** The instant a wall-clock hour falls on in a time zone. */
const zonedHour = (
  year: number,
  month: number,
  day: number,
  hour: number,
  timezone: string
) => {
  const wanted = Date.UTC(year, month - 1, day, hour);
  let guess = wanted;
  for (let i = 0; i < 2; i += 1) {
    const seen = partsIn(new Date(guess), timezone);
    const asUtc = Date.UTC(
      seen.year,
      seen.month - 1,
      seen.day,
      seen.hour,
      seen.minute
    );
    guess = wanted - (asUtc - guess);
  }
  return new Date(guess);
};

/**
 * The first moment at or after `at` inside the sending hours, in the
 * window's time zone: the server's rule (startHour <= hour < endHour).
 */
export const fitIntoSendHours = (
  at: Date,
  window?: Partial<DripSendWindow> | null
) => {
  const start = window?.startHour ?? DEFAULT_SEND_HOURS.startHour;
  const end = window?.endHour ?? DEFAULT_SEND_HOURS.endHour;
  if (start <= 0 && end >= 24) return at;
  const timezone = window?.timezone || "UTC";
  const local = partsIn(at, timezone);
  if (local.hour >= start && local.hour < end) return at;
  if (local.hour < start) {
    return zonedHour(local.year, local.month, local.day, start, timezone);
  }
  const next = new Date(Date.UTC(local.year, local.month - 1, local.day + 1));
  return zonedHour(
    next.getUTCFullYear(),
    next.getUTCMonth() + 1,
    next.getUTCDate(),
    start,
    timezone
  );
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec"
];

/** "Thu 10 Dec, 10 am" in the drip's time zone. */
export const formatDripTime = (
  value: Date | string | null | undefined,
  timezone?: string | null
) => {
  if (!value) return "";
  const date = typeof value === "string" ? new Date(value) : value;
  if (!Number.isFinite(date.getTime())) return "";
  const local = partsIn(date, timezone || "UTC");
  const weekday = new Date(
    Date.UTC(local.year, local.month - 1, local.day)
  ).getUTCDay();
  const hour12 = local.hour % 12 || 12;
  const time = `${hour12}${local.minute ? `:${String(local.minute).padStart(2, "0")}` : ""} ${local.hour < 12 ? "am" : "pm"}`;
  return `${WEEKDAYS[weekday]} ${local.day} ${MONTHS[local.month - 1]}, ${time}`;
};

// ---- Status and progress ---------------------------------------------------

/** The drip's state; older servers only send status. */
export const getDripState = (
  drip?: Pick<Drip, "state" | "status" | "pausedBy"> | null
): DripState => {
  if (drip?.state) return drip.state;
  switch (drip?.status) {
    case "draft":
      return "draft";
    case "archived":
      return "ended";
    case "paused":
      return drip.pausedBy === "system" ? "needs_fix" : "paused";
    default:
      return "running";
  }
};

export const dripStatePresentation = (
  state?: DripState | null
): StatusPresentation => {
  switch (state) {
    case "draft":
      return { label: "Draft", tone: "grey" };
    case "scheduled":
      return { label: "Scheduled", tone: "blue" };
    case "running":
      return { label: "Running", tone: "green", live: true };
    case "waiting_for_people":
      return { label: "Waiting for people", tone: "blue-outline" };
    case "done":
      return { label: "Done", tone: "green-outline" };
    case "paused":
      return { label: "Paused", tone: "orange" };
    case "needs_fix":
      return { label: "Needs a fix", tone: "red" };
    case "ended":
      return { label: "Ended", tone: "grey-outline" };
    default:
      return { label: "Unknown", tone: "grey" };
  }
};

export const dripStatusPresentation = (
  status?: DripStatus | null
): StatusPresentation => {
  switch (status) {
    case "draft":
      return { label: "Draft", tone: "grey" };
    case "active":
      return { label: "Running", tone: "green", live: true };
    case "paused":
      return { label: "Paused", tone: "orange" };
    case "archived":
      return { label: "Ended", tone: "grey-outline" };
    default:
      return { label: "Unknown", tone: "grey" };
  }
};

// The server's waitingReasonText, for answers that only send the reason.
// Reaching the goal is a success, never "stopped early" (older servers
// don't mark it, so the two goal reasons are known here too).
const GOAL_REASONS = new Set(["goal_reached", "ordered"]);
export const isGoalReason = (
  reason: Pick<DripStopReasonCount, "reason" | "isGoal">
) => reason.isGoal ?? GOAL_REASONS.has(reason.reason);

/** The drip has a goal: a tag or an order ends it early, as a success. */
export const dripHasGoal = (drip: Pick<Drip, "stopTags" | "stopOnOrder">) =>
  (drip.stopTags?.length || 0) > 0 || Boolean(drip.stopOnOrder);

export const DRIP_WAITING_TEXT: Record<DripWaitingReason, string> = {
  sending_hours: "Waiting for your sending hours.",
  once_a_day: "Waiting a day after their last offer (one offer a day).",
  daily_limit: "Waiting: your WhatsApp number reached its daily limit.",
  whatsapp_limit_retry: "WhatsApp held it back. Trying once more a day later.",
  chatting: "Waiting until their chat has been quiet for a day.",
  workspace_paused: "Waiting: this workspace is paused."
};

// ---- Automatic drips ---------------------------------------------------------

export const MAX_GOAL_TAGS = 10;

export const ON_REPLY_LABELS: Record<DripOnReply, string> = {
  stop: "Stop sending to them",
  pause: "Wait until the chat is quiet for a day",
  continue: "Keep sending"
};

export const ON_REPLY_HELP: Record<DripOnReply, string> = {
  stop: "Someone who replies gets nothing more from this drip, so you can talk to them in Conversations.",
  pause:
    "If they write to you, the next message waits until a day after their last message, so the drip never talks over a chat.",
  continue: "Messages carry on as planned, even if they reply."
};

/** Until someone picks: stop for people you choose, wait for the others. */
export const defaultOnReply = (
  triggerType: DripTrigger["type"]
): DripOnReply => (triggerType === "manual" ? "stop" : "pause");

/** The choices, with the default for this kind of drip marked. */
export const onReplyOptions = (triggerType: DripTrigger["type"]) => {
  const preferred = defaultOnReply(triggerType);
  return (["stop", "pause", "continue"] as DripOnReply[]).map((value) => ({
    value,
    label:
      value === preferred
        ? `${ON_REPLY_LABELS[value]} (recommended)`
        : ON_REPLY_LABELS[value]
  }));
};

export const isTagDrip = (drip?: { trigger?: DripTrigger | null } | null) =>
  drip?.trigger?.type === "tag_added" && Boolean(drip.trigger.tag);

/** People join on their own (anything but "I add people"). */
export const isAutomaticDrip = (
  drip?: { trigger?: DripTrigger | null } | null
) => Boolean(drip?.trigger?.type) && drip?.trigger?.type !== "manual";

export const MAX_TRIGGER_ADS = 20;
export const MAX_TRIGGER_FORMS = 20;

/**
 * "Who gets it" in the builder's words. `label` stands alone; `short`
 * follows "Automatically, when someone…"; `list` is the list row's words.
 */
export const DRIP_TRIGGER_TEXT: Record<
  DripTriggerType,
  { label: string; short: string; help: string; joins: string; list: string }
> = {
  manual: {
    label: "People I choose",
    short: "People I choose",
    help: "You choose who gets it when you start, and can add more later.",
    joins: "Someone joins the drip",
    list: "People you choose"
  },
  tag_added: {
    label: "Someone gets a tag",
    short: "gets a tag",
    help: "Anyone who gets the tag joins on their own.",
    joins: "Someone gets the tag",
    list: "When they get a tag"
  },
  ad_lead: {
    label: "Someone messages you from an ad",
    short: "messages you from an ad",
    help: "Good for following up on leads from your Click-to-WhatsApp ads.",
    joins: "Someone messages you from an ad",
    list: "From an ad"
  },
  first_message: {
    label: "Someone messages you for the first time",
    short: "messages you for the first time",
    help: "A welcome series for new contacts. Includes people you imported who write to you for the first time.",
    joins: "Someone messages you for the first time",
    list: "First message"
  },
  lead_form: {
    label: "Someone fills a lead form",
    short: "fills a lead form",
    help: "Follow up on leads from your Facebook and Instagram instant forms.",
    joins: "Someone fills a lead form",
    list: "From a lead form"
  },
  order_placed: {
    label: "Someone places an order",
    short: "places an order",
    help: "Thank-you, review request or cross-sell after a purchase. If the order is cancelled, they leave the drip.",
    joins: "Someone places an order",
    list: "After an order"
  }
};

/** A lead form's "Welcome message" drip (welcomeFormId set). */
export const WELCOME_DRIP_LABEL = "Welcome message for a lead form";

/** The list row's "how people join": "Tag “New Lead”", "From an ad". */
export const dripJoinShort = (
  trigger?: DripTrigger | null,
  welcomeFormId?: string | null
) =>
  welcomeFormId
    ? WELCOME_DRIP_LABEL
    : trigger?.type === "tag_added" && trigger.tag
      ? `Tag “${trigger.tag}”`
      : DRIP_TRIGGER_TEXT[trigger?.type || "manual"].list;

/** The header's first part: who gets it. */
export const dripJoinSentence = (
  trigger?: DripTrigger | null,
  welcomeFormId?: string | null
) => {
  if (welcomeFormId) return WELCOME_DRIP_LABEL;
  switch (trigger?.type) {
    case "tag_added":
      return `Starts when someone gets the tag “${trigger.tag}”`;
    case "ad_lead":
      return trigger.adSourceIds?.length
        ? `Starts when someone messages you from ${trigger.adSourceIds.length === 1 ? "the chosen ad" : `one of ${trigger.adSourceIds.length} ads`}`
        : "Starts when someone messages you from an ad";
    case "lead_form":
      return trigger.leadFormIds?.length
        ? `Starts when someone fills ${trigger.leadFormIds.length === 1 ? "the chosen lead form" : `one of ${trigger.leadFormIds.length} lead forms`}`
        : "Starts when someone fills one of your lead forms";
    case "first_message":
      return "Starts when someone messages you for the first time";
    case "order_placed":
      return "Starts when someone places an order";
    default:
      return "People you choose";
  }
};

/** An automatic drip nobody has joined yet: how to get the first person. */
export const waitingForPeopleText = (trigger?: DripTrigger | null) => {
  switch (trigger?.type) {
    case "tag_added":
      return `Nobody yet. Add the tag “${trigger.tag}” to a contact to test it.`;
    case "ad_lead":
      return "Nobody yet. People join when they message you from your ad.";
    case "lead_form":
      return "Nobody yet. People join when they fill your lead form.";
    case "first_message":
      return "Nobody yet. People join when they message you for the first time.";
    case "order_placed":
      return "Nobody yet. People join when they place an order in your store.";
    default:
      return "Nobody yet.";
  }
};

/** "2nd time", "3rd time" for someone going through again. */
export const roundLabel = (round: number) => {
  const tens = round % 100;
  const suffix =
    tens >= 11 && tens <= 13
      ? "th"
      : round % 10 === 1
        ? "st"
        : round % 10 === 2
          ? "nd"
          : round % 10 === 3
            ? "rd"
            : "th";
  return `${round}${suffix} time`;
};

/** The "2nd time" tooltip. */
export const rejoinText = (days?: number | null) =>
  `Automatic drips let people join again ${days || 30} days after they finish. People you removed never rejoin.`;

/** How a person joined, on the People tab of an automatic drip. */
export const JOINED_BY_LABEL: Record<DripJoinedBy, string> = {
  hand: "Added by you",
  tag: "By tag",
  ad: "From an ad",
  first_message: "First message",
  order: "Ordered",
  lead_form: "Lead form"
};

/**
 * The Joined tile's line: "5 by tag, 3 added by you" or "12 automatically",
 * leaving out "added by you" at 0. Empty for drips you fill.
 */
export const joinedBreakdown = (
  drip: { trigger?: DripTrigger | null },
  joined?: { byHand: number; byTag: number; automatic?: number } | null
) => {
  if (!joined || !isAutomaticDrip(drip)) return "";
  const count = (value: number) => value.toLocaleString("en-IN");
  const automatic = isTagDrip(drip)
    ? `${count(joined.byTag)} by tag`
    : `${count(joined.automatic ?? 0)} automatically`;
  return joined.byHand > 0
    ? `${automatic}, ${count(joined.byHand)} added by you`
    : automatic;
};

/** The server's message as written, or the fallback. */
export const dripErrorMessage = (error: unknown, fallback: string) =>
  (error as { response?: { data?: { message?: string } } } | null)?.response
    ?.data?.message || fallback;

// ---- What happens (the builder's summary and the header) --------------------

const DAY_MINUTES = 24 * 60;
const DAY_MS = DAY_MINUTES * 60 * 1000;

export interface TimelineStepInput {
  delayMinutes: number;
  /** An offer (marketing template): one a day per person. */
  isOffer: boolean;
}

export interface TimelineStep {
  step: number;
  at: Date;
  delayMinutes: number;
  /** Moved to the next start of sending hours. */
  heldForHours: boolean;
  /** Moved so a day passes after the last offer. */
  heldForOffer: boolean;
}

/**
 * When each message would go out for someone who joins at `joinAt`: the
 * wait after the previous message, a day after the last offer, then the
 * next sending hours, in the drip's time zone. A chat that's going on can
 * hold a message longer; that isn't known ahead.
 */
export const dripTimeline = (
  steps: TimelineStepInput[],
  window: Partial<DripSendWindow> | null | undefined,
  joinAt: Date
): TimelineStep[] => {
  let previous = joinAt;
  let lastOffer: Date | null = null;
  return steps.map((step, index) => {
    const planned = new Date(
      previous.getTime() + Math.max(0, step.delayMinutes) * 60_000
    );
    let at = planned;
    let heldForOffer = false;
    if (
      step.isOffer &&
      lastOffer &&
      at.getTime() < lastOffer.getTime() + DAY_MS
    ) {
      at = new Date(lastOffer.getTime() + DAY_MS);
      heldForOffer = true;
    }
    const fitted = fitIntoSendHours(at, window);
    if (step.isOffer) lastOffer = fitted;
    previous = fitted;
    return {
      step: index + 1,
      at: fitted,
      delayMinutes: step.delayMinutes,
      heldForHours: fitted.getTime() !== at.getTime(),
      heldForOffer
    };
  });
};

/**
 * Offers less than a day after another offer wait a full day: the
 * server's `notes`, worked out as the messages are edited.
 */
export const offerNotes = (steps: TimelineStepInput[]) => {
  const notes: string[] = [];
  let lastOffer: { index: number; minutesSince: number } | null = null;
  steps.forEach((step, index) => {
    if (lastOffer) lastOffer.minutesSince += Number(step.delayMinutes) || 0;
    if (!step.isOffer) return;
    if (lastOffer && lastOffer.minutesSince < DAY_MINUTES) {
      notes.push(
        `Message ${index + 1} is an offer less than a day after message ${lastOffer.index + 1}, so it waits until a full day has passed.`
      );
    }
    lastOffer = { index, minutesSince: 0 };
  });
  return notes;
};

/** "over 7 days", "over 5 hours". */
export const spanWords = (totalMinutes: number) => {
  if (totalMinutes < DAY_MINUTES) {
    const hours = Math.max(1, Math.round(totalMinutes / 60));
    return `over ${plural(hours, "hour")}`;
  }
  return `over ${plural(Math.max(1, Math.round(totalMinutes / DAY_MINUTES)), "day")}`;
};

const quoted = (tags: string[]) => tags.map((tag) => `“${tag}”`).join(", ");

/** "reply, get the tag “Customer” or place an order". */
const joinOr = (items: string[]) =>
  items.length <= 1
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`;

/**
 * The line under the timeline: what ends it early and what a reply does.
 */
export const dripExitText = ({
  onReply,
  stopTags,
  stopOnOrder,
  hasOffer
}: {
  onReply: DripOnReply;
  stopTags: string[];
  stopOnOrder: boolean;
  hasOffer: boolean;
}) => {
  const ends = [
    onReply === "stop" && "reply (you'll see them in Conversations)",
    stopTags.length === 1 && `get the tag ${quoted(stopTags)}`,
    stopTags.length > 1 && `get one of the tags ${quoted(stopTags)}`,
    stopOnOrder && "place an order",
    hasOffer && "turn off offers"
  ].filter(Boolean) as string[];
  const lines = [];
  if (ends.length) {
    lines.push(`They stop getting messages if they ${joinOr(ends)}.`);
  }
  if (onReply === "pause") {
    lines.push(
      "If they write to you, the next message waits until the chat has been quiet for a day."
    );
  }
  if (onReply === "continue") {
    lines.push("Replies don't change anything: the messages carry on.");
  }
  return lines;
};

/** The header's short reply part. */
export const ON_REPLY_SHORT: Record<DripOnReply, string> = {
  stop: "stops when they reply",
  pause: "waits while they chat",
  continue: "keeps going when they reply"
};

/** A message that didn't arrive: not delivered, failed or skipped. */
export const didNotArrive = (
  step: Pick<DripStepReport, "notDelivered" | "failed" | "skipped">
) => step.notDelivered + step.failed + step.skipped;
