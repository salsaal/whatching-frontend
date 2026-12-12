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
 * The period's broadcasts that went out (the server sends the latest 5 that
 * ran or were made in the period); drafts and scheduled ones are left out.
 * `from` is only used by servers from before a26fcd1, which sent the 5
 * most recent overall.
 */
export const broadcastsInPeriod = (
  broadcasts: RecentBroadcast[],
  from?: string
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
              label: described.actionLabel || "Open in WhatsApp Manager",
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
        text: "Paused because WhatsApp flagged its template. Resume it, or send it with another template.",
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
      text: `Paused at WhatsApp's daily limit. ${resumes}`,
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
 * Under "Messages WhatsApp counted", whose counts these are:
 * "From WhatsApp · checked 12 min ago", or, from older servers, the newest
 * day WhatsApp has figures for.
 */
export const metaSourceText = (
  costs:
    | Pick<ConversationCostResponse["data"], "lastCheckedAt" | "lastSyncedDate">
    | undefined,
  now: Date = new Date()
) => {
  if (costs?.lastCheckedAt) {
    const relative = formatRelative(costs.lastCheckedAt, now);
    return `From WhatsApp · checked ${relative === "Just now" ? "just now" : relative}`;
  }
  if (costs?.lastSyncedDate) {
    return `From WhatsApp · figures up to ${formatDayKey(costs.lastSyncedDate.slice(0, 10))}`;
  }
  return "From WhatsApp";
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

/** The period in words: "Today", or "Last 30 days" and what it's compared with. */
export const periodWords = (range: { key?: string; days: number }) =>
  range.key === "1d" || range.days === 1
    ? {
        title: "Today",
        before: "yesterday",
        compared: "Compared with yesterday"
      }
    : {
        title: `Last ${range.days} days`,
        before: `the ${range.days} days before`,
        compared: `Compared with the ${range.days} days before`
      };

export interface SourceSlice {
  key: string;
  name: string;
  value: number;
}

/**
 * Who sent the period's messages; together they make "Messages sent".
 * Drips, Store messages and Other show only when there are some.
 */
export const messageSourceSlices = (
  sources: DashboardAnalytics["messageSources"]
): SourceSlice[] =>
  [
    { key: "bot", name: "Bot", value: sources.bot || 0, always: true },
    {
      key: "agent",
      name: "Your team",
      value: sources.agent || 0,
      always: true
    },
    {
      key: "broadcast",
      name: "Broadcasts",
      value: sources.broadcast || 0,
      always: true
    },
    { key: "drip", name: "Drips", value: sources.drip || 0, always: false },
    {
      key: "store",
      name: "Store messages",
      value: sources.store || 0,
      always: false
    },
    { key: "other", name: "Other", value: sources.other || 0, always: false }
  ]
    .filter((slice) => slice.always || slice.value > 0)
    .map(({ key, name, value }) => ({ key, name, value }));

export interface DailyLimit {
  /** "1,000", "No limit", or null when WhatsApp hasn't said. */
  value: string | null;
  /** "shared by all your numbers", "the lowest of your numbers", or null. */
  note: string | null;
}

export const DAILY_LIMIT_LABEL = "People you can message first each day";

/** "People you can message first each day: 1,000 · shared by all your numbers". */
export const dailyLimitText = (limit: DailyLimit) =>
  limit.value === "No limit"
    ? "No daily limit on new chats"
    : limit.value
      ? [`${DAILY_LIMIT_LABEL}: ${limit.value}`, limit.note]
          .filter(Boolean)
          .join(" · ")
      : null;

/**
 * WhatsApp's daily limit on starting chats. It's set per business now, so
 * with several numbers it's usually one limit shared by all of them.
 */
export const dailyLimit = (
  whatsapp: Pick<
    DashboardAnalytics["integrationHealth"]["whatsapp"],
    "messagingLimit" | "phoneNumbers"
  >
): DailyLimit => {
  if (whatsapp.messagingLimit?.isUnlimited) {
    return { value: "No limit", note: null };
  }
  const numbers = whatsapp.phoneNumbers || [];
  const counts = numbers
    .map((number) => number.messagingLimitCount)
    .filter((count): count is number => typeof count === "number" && count > 0);
  const count = counts.length
    ? Math.min(...counts)
    : whatsapp.messagingLimit?.limit || null;
  if (!count) return { value: null, note: null };
  const shared =
    numbers.length > 1 &&
    numbers.every(
      (number) =>
        (number.messagingLimitScope || "business_portfolio") ===
        "business_portfolio"
    );
  const several = numbers.length > 1 && !shared && new Set(counts).size > 1;
  return {
    value: formatCount(count),
    note: shared
      ? "shared by all your numbers"
      : several
        ? "the lowest of your numbers"
        : null
  };
};
