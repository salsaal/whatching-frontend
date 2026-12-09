// Plain words for contact fields the backend sends as codes.

import { formatCount } from "@/lib/displayFormat";

/** Where a contact came from, when it was the store; null otherwise. */
export const storeOptInText = (optInSource?: string | null) => {
  if (optInSource === "store_checkout") return "Added from your store (order)";
  if (optInSource === "store_cart") return "Added from your store (checkout)";
  return null;
};

// Since 9 Dec the plan's number counts contacts (set-aside ones don't), and
// everyone counted gets broadcasts. These older reasons are no longer sent;
// an old answer still reads plainly, without "over your plan's limit".
const PLAN_LIMIT_WAIT = "Can't get broadcasts or drips right now.";

// Every reason the backend sets in broadcastEligibilityReason for a
// restricted contact. (recent_engagement is why one is included, so it
// isn't a restriction.)
const RESTRICTION_REASONS: Record<string, string> = {
  opted_out: "Opted out of marketing messages.",
  not_whatsapp_reachable: "Can't be reached on WhatsApp.",
  set_aside:
    "Set aside: not in your sending list, so it gets no broadcasts or drips and doesn't count toward your plan.",
  manual_exclusion:
    "Set aside: not in your sending list, so it gets no broadcasts or drips and doesn't count toward your plan.",
  archived: "Archived.",
  plan_subscriber_capacity: PLAN_LIMIT_WAIT,
  plan_subscriber_limit: PLAN_LIMIT_WAIT,
  awaiting_plan_capacity: PLAN_LIMIT_WAIT,
  less_recent_than_plan_pool: PLAN_LIMIT_WAIT
};

export const RESTRICTED_FALLBACK = "Currently restricted from broadcasts.";

/** Why a contact is kept out of broadcasts, in plain words. */
export const broadcastRestrictionText = (reason?: string | null) =>
  (reason && Object.hasOwn(RESTRICTION_REASONS, reason)
    ? RESTRICTION_REASONS[reason]
    : null) || RESTRICTED_FALLBACK;

/** "N of M contacts get broadcasts", or null without WhatsApp contacts. */
export const broadcastListLine = (summary?: {
  broadcastEligible?: number;
  whatsapp?: number;
}) =>
  typeof summary?.broadcastEligible === "number" && summary.whatsapp
    ? `${formatCount(summary.broadcastEligible)} of ${formatCount(summary.whatsapp)} contacts get broadcasts`
    : null;

/**
 * A contact's custom fields (from an import or the API) as rows to show,
 * in the order saved. Empty values are left out.
 */
export const customFieldRows = (
  metadata?: Record<string, unknown> | null
): Array<[string, string]> =>
  Object.entries(metadata || {})
    .map(([key, value]): [string, string] => {
      if (value === null || value === undefined) return [key, ""];
      if (typeof value === "boolean") return [key, value ? "Yes" : "No"];
      if (typeof value === "object") return [key, JSON.stringify(value)];
      return [key, String(value).trim()];
    })
    .filter(([key, value]) => key.trim() && value);

/**
 * The Delete confirmations' second line. Deleted contacts are removed for
 * good 30 days later (backend 64c441a); until then a message or an import
 * brings one back with their history.
 */
export const contactDeleteNote = (count: number) =>
  count === 1
    ? "They're removed for good, with their chats, after 30 days. If they message you before then, they come back."
    : "They're removed for good, with their chats, after 30 days. If one of them messages you before then, they come back.";
