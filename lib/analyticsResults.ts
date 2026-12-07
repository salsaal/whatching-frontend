// What the Analytics page says about broadcasts and the period, in plain
// words. The page and its tests share these.

import type {
  AnalyticsTrend,
  ConversationCostResponse,
  DashboardAnalytics,
  FreeReplyNumber,
  LatestBroadcast,
  RecentBroadcast
} from "@/client-api/types/analytics.type";
import { describeHealthAlert } from "@/lib/analyticsFormat";
import {
  formatCount,
  formatDayKey,
  formatRelative,
  formatWhen
} from "@/lib/displayFormat";

/** The system tag the backend adds on Meta's 131026. */
export const NOT_ON_WHATSAPP_TAG = "Not on WhatsApp";
export const NOT_ON_WHATSAPP_HREF = `/contacts?tag=${encodeURIComponent(
  NOT_ON_WHATSAPP_TAG
)}`;

const FAILURE_LABELS: Record<string, string> = {
  "131026": NOT_ON_WHATSAPP_TAG,
  "130472": "Held back by Meta (a test group)",
  "131049": "Meta's per-person limit"
};
const OTHER_FAILURES = "Couldn't be delivered";

export interface FailureReasonRow {
  label: string;
  count: number;
  href?: string;
}

/**
 * Meta's failure codes as labelled counts, biggest first. Codes without a
 * label are added together as "Couldn't be delivered", always last.
 */
export const failureReasonRows = (
  failedByReason: Record<string, number> | null | undefined
): FailureReasonRow[] => {
  if (!failedByReason) return [];
  const known = new Map<string, number>();
  let other = 0;
  for (const [code, count] of Object.entries(failedByReason)) {
    if (!(count > 0)) continue;
    const label = FAILURE_LABELS[code];
    if (label) known.set(label, (known.get(label) || 0) + count);
    else other += count;
  }
  const rows: FailureReasonRow[] = [...known.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([label, count]) => ({
      label,
      count,
      href: label === NOT_ON_WHATSAPP_TAG ? NOT_ON_WHATSAPP_HREF : undefined
    }));
  if (other > 0) rows.push({ label: OTHER_FAILURES, count: other });
  return rows;
};

const timeOnly = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true
});

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

/**
 * "Waiting for a retry: 1,028 · 8 Dec, 3:00 pm", with "–5:10 pm" (or a
 * second date) when the retries are spread out. Null when nobody's held.
 */
export const retryText = (
  retry: LatestBroadcast["retry"],
  now: Date = new Date()
): string | null => {
  if (!retry || !(retry.held > 0)) return null;
  const head = `Waiting for a retry: ${formatCount(retry.held)}`;
  const from = retry.from ? new Date(retry.from) : null;
  if (!from || !Number.isFinite(from.getTime())) return head;
  const to = retry.to ? new Date(retry.to) : null;
  const start = formatWhen(from, now);
  if (
    !to ||
    !Number.isFinite(to.getTime()) ||
    Math.abs(to.getTime() - from.getTime()) < 60_000
  ) {
    return `${head} · ${start}`;
  }
  const end = sameDay(from, to)
    ? timeOnly.format(to).toLowerCase()
    : formatWhen(to, now);
  return `${head} · ${start} – ${end}`;
};

const LIVE_STATUSES = new Set(["processing", "in_progress", "paused_limit"]);

export const isLiveBroadcast = (status?: string | null) =>
  Boolean(status && LIVE_STATUSES.has(status));

/**
 * The most recent broadcast that ran. Servers before 7 Dec 2026 don't send
 * it; then the newest one in the list that isn't a draft or scheduled.
 */
export const latestBroadcastOf = (
  dashboard: Pick<DashboardAnalytics, "latestBroadcast" | "recentBroadcasts">
): LatestBroadcast | null => {
  if (dashboard.latestBroadcast !== undefined) return dashboard.latestBroadcast;
  return (
    dashboard.recentBroadcasts.find(
      (broadcast) =>
        broadcast.startedAt ||
        !["draft", "scheduled"].includes(broadcast.status)
    ) || null
  );
};

/** Refresh every minute while a broadcast is sending or paused at a limit. */
export const shouldAutoRefresh = (
  dashboard:
    | Pick<DashboardAnalytics, "latestBroadcast" | "recentBroadcasts">
    | undefined
) =>
  Boolean(
    dashboard &&
      (isLiveBroadcast(dashboard.latestBroadcast?.status) ||
        dashboard.recentBroadcasts.some((broadcast) =>
          isLiveBroadcast(broadcast.status)
        ))
  );

/** 45.25 as "45.3%", 40 as "40%". */
export const formatRate = (value: number | null | undefined) => {
  const number = Number.isFinite(value) ? Number(value) : 0;
  return `${Math.round(number * 10) / 10}%`;
};

export interface PeriodTile {
  label: string;
  value: string;
  detail?: string;
  trend?: AnalyticsTrend;
  trendKind?: "count" | "rate";
}

const plural = (count: number, one: string, many: string) =>
  `${formatCount(count)} ${count === 1 ? one : many}`;

/**
 * The four numbers for the chosen period. Newer servers send who messaged
 * you and the read rate; older ones get messages received and delivery
 * rate in those places.
 */
export const periodTiles = (
  cards: DashboardAnalytics["cards"],
  trends: DashboardAnalytics["trends"]
): PeriodTile[] => {
  const hasActive = typeof cards.activeConversations === "number";
  const conversations: PeriodTile = {
    label: "Conversations",
    value: formatCount(
      hasActive ? cards.activeConversations : cards.conversations
    ),
    detail: hasActive ? "Chats with messages in this period" : "In total",
    trend: hasActive ? trends?.activeConversations : trends?.conversations
  };

  const sent: PeriodTile = {
    label: "Messages sent",
    value: formatCount(cards.messagesSent),
    detail:
      typeof cards.messagesDelivered === "number"
        ? [
            `${formatCount(cards.messagesDelivered)} delivered`,
            `${formatCount(cards.messagesFailed)} failed`,
            (cards.messagesHeld ?? 0) > 0
              ? `${formatCount(cards.messagesHeld)} waiting for a retry`
              : null
          ]
            .filter(Boolean)
            .join(" · ")
        : undefined,
    trend: trends?.messagesSent
  };

  const people: PeriodTile =
    typeof cards.contactsReplied === "number"
      ? {
          label: "People who messaged you",
          value: formatCount(cards.contactsReplied),
          detail: `${plural(cards.messagesReceived, "message", "messages")} received`
        }
      : {
          label: "Messages received",
          value: formatCount(cards.messagesReceived)
        };

  const rate: PeriodTile =
    typeof cards.readRate === "number"
      ? {
          label: "Read rate",
          value: formatRate(cards.readRate),
          detail: `${formatCount(cards.messagesRead)} of ${formatCount(
            cards.messagesDelivered
          )} delivered were read`
        }
      : {
          label: "Delivery rate",
          value: formatRate(cards.deliveryRate),
          trend: trends?.deliveryRate,
          trendKind: "rate"
        };

  return [conversations, sent, people, rate];
};

export interface AttentionItem {
  key: string;
  /** A number or broadcast the line is about. */
  subject?: string;
  text: string;
  action?: { href: string; label: string; external?: boolean };
}

const freeReplyName = (
  number: Pick<FreeReplyNumber, "verifiedName" | "displayPhoneNumber">
) => number.verifiedName || number.displayPhoneNumber || "A WhatsApp number";

/**
 * Everything on the page that needs someone to act, most urgent first:
 * Meta's warnings, a broadcast paused at the daily limit, free replies
 * running out. Empty when all is well.
 */
export const attentionItems = ({
  alerts,
  broadcasts,
  freeReplies
}: {
  alerts: DashboardAnalytics["integrationHealth"]["alerts"];
  broadcasts: RecentBroadcast[];
  freeReplies?: FreeReplyNumber[];
}): AttentionItem[] => {
  const items: AttentionItem[] = [];

  alerts.forEach((alert, index) => {
    if (!alert.message) return;
    const described = describeHealthAlert(alert);
    items.push({
      key: `alert-${alert.code || "meta"}-${index}`,
      subject: alert.displayPhoneNumber || undefined,
      text: described.text,
      action: described.actionUrl
        ? {
            href: described.actionUrl,
            label: described.actionLabel || "Open in Meta",
            external: true
          }
        : undefined
    });
  });

  for (const broadcast of broadcasts) {
    if (broadcast.status !== "paused_limit") continue;
    const retry = broadcast.messagingLimitRetry;
    const resumes =
      retry?.status === "scheduled" && retry.scheduledAt
        ? `It resumes on its own ${formatWhen(retry.scheduledAt)}.`
        : "It waits for you to resume it.";
    items.push({
      key: `paused-${broadcast.id}`,
      subject: broadcast.name,
      text: `Paused at Meta's daily limit. ${resumes}`,
      action: { href: `/broadcasts/${broadcast.id}`, label: "Open broadcast" }
    });
  }

  for (const number of freeReplies || []) {
    if (number.state === "ok") continue;
    items.push({
      key: `free-replies-${number.phoneNumberId}`,
      subject: freeReplyName(number),
      text:
        number.state === "used_up"
          ? "All free customer replies for this month are used. WhatsApp now charges for each reply."
          : `${plural(number.freeRepliesLeft, "free customer reply", "free customer replies")} left this month.`,
      action: { href: "#free-replies", label: "See free replies" }
    });
  }

  return items;
};

/**
 * Under "Messages in this period", whose counts these are:
 * "From Meta · checked 12 min ago", or, from older servers, the newest day
 * Meta has figures for.
 */
export const metaSourceText = (
  costs:
    | Pick<ConversationCostResponse["data"], "lastCheckedAt" | "lastSyncedDate">
    | undefined,
  now: Date = new Date()
) => {
  if (costs?.lastCheckedAt) {
    const relative = formatRelative(costs.lastCheckedAt, now);
    return `From Meta · checked ${relative === "Just now" ? "just now" : relative}`;
  }
  if (costs?.lastSyncedDate) {
    return `From Meta · figures up to ${formatDayKey(costs.lastSyncedDate.slice(0, 10))}`;
  }
  return "From Meta";
};
