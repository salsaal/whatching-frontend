// A WhatsApp number's health and display name, as Meta reports them
// (backend 0ea0e5b): the words on Overview's number cards.

import type {
  WhatsAppNumberName,
  WhatsAppPhoneNumber
} from "@/client-api/types/organizations.type";

const shortDate = (value?: string | null) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString("en-IN", { day: "numeric", month: "short" })
    : "";
};

/**
 * When WhatsApp is limiting or has stopped a number: its words and the
 * first of Meta's reasons. Null while it's fine (or not known yet).
 */
export const numberHealthWarning = (
  number: Pick<WhatsAppPhoneNumber, "health">
) => {
  const health = number.health;
  if (!health || (health.state !== "limited" && health.state !== "blocked")) {
    return null;
  }
  const text =
    health.text ||
    (health.state === "blocked"
      ? "WhatsApp has stopped this number from sending messages."
      : "WhatsApp is limiting this number.");
  return {
    isBlocked: health.state === "blocked",
    text,
    detail: health.details?.find((line) => line?.trim()) || ""
  };
};

/** "WhatsApp approved your new name “Linen House”. Finish by 12 Dec." */
export const nameFinishText = (name?: WhatsAppNumberName | null) => {
  if (!name?.finishBy) return "";
  const day = shortDate(name.finishBy);
  const approved = name.requested
    ? `WhatsApp approved your new name “${name.requested}”.`
    : "WhatsApp approved your new name.";
  return day ? `${approved} Finish by ${day}.` : `${approved} Finish it now.`;
};

/** Where a requested name change stands, or "" with none. */
export const nameReviewText = (name?: WhatsAppNumberName | null) => {
  if (!name?.requested) return "";
  if (name.finishExpired) {
    return `WhatsApp approved “${name.requested}”, but the 14 days to finish have passed. Ask again.`;
  }
  if (name.requestedStatus === "PENDING_REVIEW") {
    return `“${name.requested}” is waiting for WhatsApp's review.`;
  }
  if (name.requestedStatus === "DECLINED") {
    return `WhatsApp didn't approve “${name.requested}”.`;
  }
  return "";
};

export const DISPLAY_NAME_HELP =
  "WhatsApp reviews the new name. It must match your business. Up to 10 changes in 30 days.";
