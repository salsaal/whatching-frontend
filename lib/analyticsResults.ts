// What the Analytics page says about broadcasts and the period, in plain
// words. The page and its tests share these.

import type {
  AnalyticsTrend,
  ConversationCostResponse,
  DashboardAnalytics,
  FreeReplyNumber,
  RecentBroadcast
} from "@/client-api/types/analytics.type";
import { describeHealthAlert } from "@/lib/analyticsFormat";
import { TEMPLATE_ALERT_CODES } from "@/lib/broadcastSafety";
import {
  formatCount,
  formatDayKey,
  formatRelative,
  formatWhen
} from "@/lib/displayFormat";

const LIVE_STATUSES = new Set(["processing", "in_progress", "paused_limit"]);

export const isLiveBroadcast = (status?: string | null) =>
  Boolean(status && LIVE_STATUSES.has(status));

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

/**
 * The latest broadcasts that went out in the chosen period (the server
 * sends the 5 most recent overall). Drafts and scheduled ones haven't gone
 * out, so they're left out.
 */
export const broadcastsInPeriod = (
  broadcasts: RecentBroadcast[],
  from: string | undefined
) => {
  const start = from ? new Date(from).getTime() : NaN;
  return broadcasts.filter((broadcast) => {
    if (!broadcast.startedAt) return false;
    const startedAt = new Date(broadcast.startedAt).getTime();
    return Number.isFinite(start) ? startedAt >= start : true;
  });
};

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
      ? (cards.messagesDelivered ?? 0) > 0
        ? {
            label: "Read rate",
            value: formatRate(cards.readRate),
            detail: `${formatCount(cards.messagesRead)} of ${formatCount(
              cards.messagesDelivered
            )} delivered were read`
          }
        : // 0% of nothing would read as a bad result.
          {
            label: "Read rate",
            value: "–",
            detail: "Nothing delivered in this period"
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
    // Safe sending: a flagged template is fixed on the Templates page.
    const isTemplateAlert = Boolean(
      alert.code && TEMPLATE_ALERT_CODES.has(alert.code)
    );
    items.push({
      key: `alert-${alert.code || "meta"}-${index}`,
      subject: alert.displayPhoneNumber || undefined,
      text: described.text,
      action: isTemplateAlert
        ? { href: "/templates", label: "Open templates" }
        : described.actionUrl
          ? {
              href: described.actionUrl,
              label: described.actionLabel || "Open in Meta",
              external: true
            }
          : undefined
    });
  });

  for (const broadcast of broadcasts) {
    if (broadcast.status === "paused_template") {
      items.push({
        key: `paused-template-${broadcast.id}`,
        subject: broadcast.name,
        text: "Paused because Meta flagged its template. Resume it, or send it with another template.",
        action: { href: `/broadcasts/${broadcast.id}`, label: "Open broadcast" }
      });
      continue;
    }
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

const QUALITY_LABELS: Array<[string, string]> = [
  ["GREEN", "High"],
  ["YELLOW", "Medium"],
  ["RED", "Low"]
];

/**
 * The numbers' quality in one phrase: "Quality High" when they agree,
 * "Quality: High on 1, Medium on 1" when they don't. Null without ratings.
 */
export const qualitySummary = (
  phoneNumbers: Array<{ qualityRating: string | null }> | undefined
) => {
  const ratings = (phoneNumbers || [])
    .map((number) => (number.qualityRating || "").toUpperCase())
    .filter((rating) => QUALITY_LABELS.some(([key]) => key === rating));
  if (!ratings.length) return null;
  const counts = QUALITY_LABELS.map(
    ([key, label]) =>
      [label, ratings.filter((rating) => rating === key).length] as const
  ).filter(([, count]) => count > 0);
  if (counts.length === 1) return `Quality ${counts[0][0]}`;
  return `Quality: ${counts.map(([label, count]) => `${label} on ${count}`).join(", ")}`;
};
