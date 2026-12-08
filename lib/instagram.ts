// Instagram page: plain words for posts, connecting and comment replies.

import type {
  InstagramCommentRulePayload,
  InstagramMedia
} from "@/client-api/types/instagram.type";
import { formatWhen } from "@/lib/displayFormat";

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
    "Connected, but Instagram didn't confirm it will send new messages. If messages don't arrive, connect again."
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

/** The Settings switch and Disconnect, after the owner's 8 Dec decision. */
export const AUTOMATION_SWITCH_TEXT = {
  on: "Your DM flow and AI replies are answering new messages.",
  off: "DM flows and AI replies are off. Every DM goes to your team's inbox.",
  note: "Comment replies have their own on/off on the Comment Automation tab. Opt-out keywords always work.",
  confirmTitle: "Turn off DM automation?",
  confirmDescription:
    "Your DM flow, AI replies and spam protection stop until you turn this back on. Comment replies keep running."
};

export const DISCONNECT_TEXT =
  "Nothing replies on Instagram until you connect again: not your DM flow, AI replies or comment replies. Conversations and contacts are kept.";

/** The inbox note once Instagram's reply window has passed. */
export const INSTAGRAM_WINDOW_CLOSED_TEXT =
  "Instagram only lets you reply within 24 hours of their last message.";
