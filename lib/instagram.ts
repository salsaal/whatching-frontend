// Instagram page: plain words for posts, connecting and comment replies.

import type {
  InstagramActivityStatus,
  InstagramCommentRule,
  InstagramCommentRulePayload,
  InstagramConfig,
  InstagramHealth,
  InstagramMedia
} from "@/client-api/types/instagram.type";
import { formatDate, getFreePlan, getPlanByTier } from "@/lib/billing";
import { formatCount, formatWhen } from "@/lib/displayFormat";
import type { Organization } from "@/stores/organizationStore";

/** "Photo", "Reel", "Video", "Carousel", never Instagram's codes. */
export const mediaTypeLabel = (
  item: Pick<InstagramMedia, "mediaType" | "mediaProductType">
) => {
  if (item.mediaProductType === "REELS") return "Reel";
  switch (item.mediaType) {
    case "IMAGE":
      return "Photo";
    case "VIDEO":
      return "Video";
    case "CAROUSEL_ALBUM":
      return "Carousel";
    default:
      return "Post";
  }
};

/** A post in a few words: its caption, else when it was posted. */
export const mediaShortLabel = (
  item?: Pick<InstagramMedia, "caption" | "timestamp"> | null
) =>
  item?.caption?.trim() ||
  (item?.timestamp ? `Post from ${formatWhen(item.timestamp)}` : "A post");

/** Why a post can't be used, whatever code the server sent. */
export const MEDIA_NOT_ELIGIBLE_TEXT =
  "Comment replies can't be used on this post.";

const CONNECT_WARNING_TEXT: Record<string, string> = {
  instagram_login_profile_lookup_failed:
    "Connected. Instagram didn't send your profile details yet; use Refresh profile in a minute.",
  instagram_webhook_subscription_failed:
    "Connected, but Instagram didn't confirm it will send new messages. If messages don't arrive, connect again.",
  instagram_missing_permissions:
    "Instagram didn't give Whatching access to everything it needs. Reconnect and allow every permission Whatching asks for."
};

/** A warning after connecting, in plain words (the server's are Meta's). */
export const connectWarningText = (code: string) =>
  CONNECT_WARNING_TEXT[code] ||
  "Connected, but part of the setup didn't finish. If something doesn't work, connect again.";

/** These server answers are already plain; anything else may be Meta's. */
const PLAIN_CONNECT_STATUSES = new Set([404, 409]);

export const connectErrorText = (error: unknown) => {
  const response = (
    error as {
      response?: { status?: number; data?: { message?: string } };
    }
  )?.response;
  if (
    response?.status &&
    PLAIN_CONNECT_STATUSES.has(response.status) &&
    response.data?.message
  ) {
    return response.data.message;
  }
  return "Instagram didn't accept the sign-in. Please try connecting again.";
};

/** What Instagram's sign-in page sent back instead of a code. */
export const loginErrorText = (error: string) =>
  error === "access_denied"
    ? "Instagram sign-in was cancelled."
    : "Instagram sign-in didn't finish. Please try again.";

export const LOGIN_EXPIRED_TEXT =
  "That Instagram sign-in has expired. Please connect again.";

export const LOGIN_UNAVAILABLE_TEXT =
  "Instagram sign-in isn't available right now. Please contact Whatching support.";

/** Refresh profile answers 200 even when Instagram didn't answer. */
export const PROFILE_REFRESH_FAILED_TEXT =
  "Instagram didn't send your profile details. Try again in a minute; if it keeps happening, connect again.";

/** What stops a comment automation from being saved, or "". */
export const commentRuleProblem = (draft: InstagramCommentRulePayload) => {
  if (!draft.name.trim()) return "Give this automation a name.";
  if (!draft.sendPublicReply && !draft.sendPrivateReply) {
    return "Turn on the public reply, the DM, or both.";
  }
  if (draft.sendPublicReply && !draft.publicReplyText?.trim()) {
    return "Write the reply that goes under the comment, or switch it off.";
  }
  if (draft.sendPrivateReply && !draft.privateReplyText?.trim()) {
    return "Write the DM, or switch it off.";
  }
  if (draft.scope === "specific_media" && !draft.mediaIds?.length) {
    return "Choose at least one post.";
  }
  return "";
};

/**
 * The "Instagram DMs" switch (the workspace's DM automation), on DMs and
 * Settings like the WhatsApp bot's switch. Comment replies have their own.
 */
export const DM_SWITCH_TEXT = {
  title: "Instagram DMs",
  on: "On. Your flow answers new DMs.",
  off: "Off. Every DM goes to your team.",
  confirmTitle: (username?: string | null) =>
    `Stop answering ${username ? `@${username}` : "your Instagram DMs"}?`,
  confirmDescription:
    "Your DM flow, AI replies and spam protection stop until you turn this back on. Comment replies keep running."
};

/** Switching the answering flow off (the picker's "None"). */
export const FLOW_OFF_TEXT = {
  title: (username?: string | null) =>
    `Stop answering ${username ? `@${username}` : "your Instagram DMs"}?`,
  description: "Nothing replies to DMs until a flow is switched on."
};

// ---------------------------------------------------------------------------
// Pages (Home, Comments, DMs, Settings), each with its own address
// ---------------------------------------------------------------------------

export type InstagramTab = "home" | "comments" | "dms" | "settings";

export const INSTAGRAM_TAB_HREFS: Record<InstagramTab, string> = {
  home: "/instagram",
  comments: "/instagram/comments",
  dms: "/instagram/dms",
  settings: "/instagram/settings"
};

/** Old ?tab= links (and older tab names) to the page that replaced them. */
export const oldInstagramTabHref = (tab?: string | string[]) => {
  const value = Array.isArray(tab) ? tab[0] : tab;
  switch (value) {
    case "comments":
    case "rules":
    case "media":
      return INSTAGRAM_TAB_HREFS.comments;
    case "dms":
    case "canvas":
      return INSTAGRAM_TAB_HREFS.dms;
    case "settings":
      return INSTAGRAM_TAB_HREFS.settings;
    default:
      return null;
  }
};

/** Applied at least once, so it can answer when switched on. */
export const isInstagramFlowApplied = (canvas: {
  hasLiveVersion?: boolean;
  latestPublishedVersionId?: string;
  publishedState?: unknown;
}) =>
  canvas.hasLiveVersion ??
  Boolean(canvas.latestPublishedVersionId || canvas.publishedState);

/** The flow answering DMs: switched on and applied. */
export const answeringInstagramFlow = <
  T extends {
    status: string;
    hasLiveVersion?: boolean;
    latestPublishedVersionId?: string;
    publishedState?: unknown;
  }
>(
  canvases: T[]
) =>
  canvases.find(
    (canvas) => canvas.status === "active" && isInstagramFlowApplied(canvas)
  ) || null;

/** The steps to a working Instagram, like the bot's "Where to start". */
export const instagramStartSteps = ({
  hasFlow,
  hasAnsweringFlow,
  hasCommentReply,
  isAiOn
}: {
  hasFlow: boolean;
  hasAnsweringFlow: boolean;
  hasCommentReply: boolean;
  isAiOn: boolean;
}) => [
  {
    title: "Build a DM flow",
    note: "Press Add flow under DM flows.",
    done: hasFlow,
    href: INSTAGRAM_TAB_HREFS.dms
  },
  {
    title: "Switch it on",
    note: "Turn on Instagram DMs and choose it under “Answering now”.",
    done: hasAnsweringFlow,
    href: INSTAGRAM_TAB_HREFS.dms
  },
  {
    title: "Add a comment reply",
    note: "Optional. Answer comments with a reply and a private message.",
    done: hasCommentReply,
    href: INSTAGRAM_TAB_HREFS.comments
  },
  {
    title: "Turn on AI replies",
    note: "Optional. The AI answers DMs your flow doesn't cover.",
    done: isAiOn,
    href: INSTAGRAM_TAB_HREFS.settings
  }
];

/** Start steps show until a flow answers and one comment reply is on. */
export const showInstagramStartSteps = (input: {
  hasAnsweringFlow: boolean;
  hasCommentReply: boolean;
}) => !(input.hasAnsweringFlow && input.hasCommentReply);

/** The one line under Instagram's "AI replies": answering or why not. */
export const getInstagramAiStatus = ({
  isAiOn,
  isDmsOn,
  hasAnsweringFlow,
  readyCount
}: {
  isAiOn: boolean;
  isDmsOn: boolean;
  hasAnsweringFlow: boolean;
  /** null when the sources can't be read (no access): don't guess. */
  readyCount: number | null;
}): {
  text: string;
  tone: "ok" | "muted" | "warning";
  link?: { href: string; label: string };
  action?: "turnOnDms";
} => {
  if (!isAiOn) {
    return { text: "Off. People only get your flow's replies.", tone: "muted" };
  }
  if (!isDmsOn) {
    return {
      text: "Paused while Instagram DMs are off.",
      tone: "warning",
      action: "turnOnDms"
    };
  }
  // The AI only answers inside a switched-on flow, as on WhatsApp.
  if (!hasAnsweringFlow) {
    return {
      text: "On, but no flow is switched on.",
      tone: "warning",
      link: { href: INSTAGRAM_TAB_HREFS.dms, label: "Go to DMs" }
    };
  }
  if (readyCount === 0) {
    return { text: "Add something for the AI to read first.", tone: "warning" };
  }
  return {
    text:
      readyCount === null
        ? "On. Answers when your flow has no reply."
        : `On. Answers from ${readyCount} source${readyCount === 1 ? "" : "s"} when your flow has no reply.`,
    tone: "ok"
  };
};

/** "What the AI knows": knowledge is per workspace, shared with WhatsApp. */
export const knowledgeSummary = (readyCount: number) =>
  readyCount
    ? `${readyCount} source${readyCount === 1 ? "" : "s"}, shared with WhatsApp`
    : "Nothing yet. Add a website, file or text; it's shared with WhatsApp.";

export const STOP_START_TEXT = "STOP and START already work.";

/** Under a flow that has never been applied (the same line as the bot's). */
export const INSTAGRAM_NOT_APPLIED_TEXT =
  "Open it and click Activate to start using it.";

/** Why the flow answering DMs can't be deleted. */
export const instagramDeleteBlockedText = (name: string) =>
  `“${name}” is answering your DMs. Choose another flow under “Answering now”, or No flow, then delete it.`;

export const commentRuleOffTitle = (name: string) =>
  `Stop replying to comments for “${name}”?`;

/** After Apply changes on a flow that isn't switched on. */
export const INSTAGRAM_APPLIED_NOT_ON_TEXT =
  "Changes applied. Switch this flow on under DMs to use it.";

/** The plan card's line: the plan you're on, in the billing pages' words. */
export const instagramPlanLine = (
  organization: Organization | null | undefined,
  now = Date.now()
) => {
  const tier = organization?.planTier || "none";
  const plan = getPlanByTier(tier);
  if (!plan || tier === "none") {
    return "Choose the Pro plan to reply to comments and DMs.";
  }
  const free = getFreePlan(organization, now);
  if (free) {
    return free.until
      ? `Your ${plan.name} plan is free from Whatching until ${formatDate(free.until)}. Instagram needs Pro.`
      : `Your ${plan.name} plan is free from Whatching. Instagram needs Pro.`;
  }
  return `You're on the ${plan.name} plan. Instagram needs Pro.`;
};

export const DISCONNECT_TEXT =
  "Nothing replies on Instagram until you connect again: not your DM flow, AI replies or comment replies. Conversations and contacts are kept.";

/** The inbox note once Instagram's reply window has passed. */
export const INSTAGRAM_WINDOW_CLOSED_TEXT =
  "Instagram only lets you reply within 24 hours of their last message. You can reply again when they message you.";

// ---------------------------------------------------------------------------
// Connection health (backend d9af40f)
// ---------------------------------------------------------------------------

export const HEALTH_LABELS: Record<
  InstagramHealth,
  { label: string; className: string }
> = {
  working: { label: "Working", className: "bg-emerald-50 text-emerald-800" },
  needs_attention: {
    label: "Needs attention",
    className: "bg-amber-50 text-amber-900"
  },
  needs_reconnect: {
    label: "Reconnect needed",
    className: "bg-red-50 text-red-800"
  },
  not_connected: {
    label: "Not connected",
    className: "bg-muted text-muted-foreground"
  }
};

/** The server's health, or one from the status for an older answer. */
export const instagramHealthOf = (
  config?: Pick<InstagramConfig, "health" | "status"> | null
): InstagramHealth =>
  config?.health || (config?.status === "ready" ? "working" : "not_connected");

// ---------------------------------------------------------------------------
// Comment replies (backend bd9fbb7)
// ---------------------------------------------------------------------------

/** "Answer the same person", saved as cooldownSeconds. */
export const ANSWER_SAME_PERSON = [
  { seconds: 0, label: "Every time they comment" },
  { seconds: 86_400, label: "Once a day" },
  { seconds: 315_360_000, label: "Only once" }
];

const durationWords = (seconds: number) => {
  const units: Array<[number, string]> = [
    [86_400, "day"],
    [3_600, "hour"],
    [60, "minute"]
  ];
  for (const [size, unit] of units) {
    if (seconds >= size && seconds % size === 0) {
      const count = seconds / size;
      return count === 1 ? unit : `${formatCount(count)} ${unit}s`;
    }
  }
  return `${formatCount(seconds)} seconds`;
};

/** The three choices, plus an older rule's own wait when it's different. */
export const answerSamePersonOptions = (current: number) =>
  ANSWER_SAME_PERSON.some((option) => option.seconds === current)
    ? ANSWER_SAME_PERSON
    : [
        ...ANSWER_SAME_PERSON,
        {
          seconds: current,
          label: `At most once every ${durationWords(current)}`
        }
      ];

/** What the server answers: thread replies need words; live videos never. */
export const WHICH_COMMENTS_NOTE =
  "Answers inside a comment thread only get a reply from comment replies with words. Comments on live videos are skipped, and each person gets one answer per post.";

export const ONE_REPLY_PER_COMMENT_TEXT =
  "Words match whole words, in any case: “price” matches “Price?” but not “priceless”. One automation answers each comment: chosen posts come before all posts, words come before any comment, and longer words win.";

export const PRIVATE_MESSAGE_TIP =
  "Instagram allows one message about a comment until they answer. End it with a question, like “Reply YES for sizes and prices”. When they answer, your DM flow carries on from its “Answer to a comment message” start, with buttons and quick replies.";

/** "124 replies this week · 2 didn't go out · last 5 min ago". */
export const ruleStatsLine = (stats?: InstagramCommentRule["stats"]) => {
  if (!stats) return "";
  const { repliesThisWeek, failedThisWeek, lastRepliedAt } = stats;
  // "last reply 6 min ago", "last reply today, 7:00 pm".
  const last = lastRepliedAt
    ? `last reply ${formatWhen(lastRepliedAt).replace(/^(Today|Yesterday|Just now)/, (word) => word.toLowerCase())}`
    : "";
  if (!repliesThisWeek && !failedThisWeek) {
    return last ? `No replies this week · ${last}` : "No replies yet this week";
  }
  return [
    `${formatCount(repliesThisWeek)} ${repliesThisWeek === 1 ? "reply" : "replies"} this week`,
    failedThisWeek > 0 && `${formatCount(failedThisWeek)} didn't go out`,
    last
  ]
    .filter(Boolean)
    .join(" · ");
};

const quoteWords = (words: string[]) =>
  words.map((word) => `“${word}”`).join(", ");

/**
 * Other switched-on automations that could answer the same comments: same
 * posts (or all posts) and a shared word, or both answering any comment.
 */
export const overlappingRules = (
  draft: Pick<InstagramCommentRulePayload, "scope" | "mediaIds" | "keywords">,
  rules: InstagramCommentRule[],
  editingId?: string | null
) => {
  const words = new Set(
    (draft.keywords || []).map((word) => word.trim().toLowerCase())
  );
  const draftAll = draft.scope !== "specific_media";
  return rules
    .filter((rule) => rule._id !== editingId && rule.status === "enabled")
    .filter(
      (rule) =>
        draftAll ||
        rule.scope !== "specific_media" ||
        rule.mediaIds.some((id) => draft.mediaIds?.includes(id))
    )
    .flatMap((rule) => {
      const shared = rule.keywords.filter((word) =>
        words.has(word.trim().toLowerCase())
      );
      const bothAny = !rule.keywords.length && !words.size;
      if (!shared.length && !bothAny) return [];
      return [
        {
          rule,
          text: shared.length
            ? `“${rule.name}” also answers comments with ${quoteWords(shared)}. Only one of them replies.`
            : `“${rule.name}” also answers any comment on these posts. Only one of them replies.`
        }
      ];
    });
};

export const ACTIVITY_STATUS_LABELS: Partial<
  Record<InstagramActivityStatus, { label: string; className: string }>
> = {
  failed: { label: "Didn't go out", className: "bg-red-50 text-red-800" },
  skipped: { label: "Skipped", className: "bg-muted text-muted-foreground" },
  in_progress: { label: "Sending", className: "bg-sky-50 text-sky-800" },
  // It will be tried again; "failed" is final.
  waiting: {
    label: "Waiting to try again",
    className: "bg-amber-50 text-amber-800"
  }
};

/** A bot message sent by a comment reply (payload.commentReply). */
export const commentReplyOf = (payload?: Record<string, unknown> | null) => {
  const value = payload?.commentReply as
    | { ruleName?: string | null; mediaId?: string | null }
    | undefined;
  return value && typeof value === "object" ? value : null;
};
