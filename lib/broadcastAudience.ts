import {
  AudienceLeftOut,
  Broadcast,
  BroadcastAudience
} from "@/client-api/types/broadcasts.type";
import {
  hasRules,
  ruleChips,
  rulesFromAudienceFilter
} from "@/lib/contactFilters";
import { formatCount } from "@/lib/displayFormat";

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

/** "All contacts", "Tags: vip, new", "12 selected contacts", "2 campaigns". */
export const describeAudience = (audience?: BroadcastAudience | null) => {
  if (!audience) return "All contacts";
  switch (audience.mode) {
    case "tags": {
      const tags = audience.tags || [];
      const shown = tags.slice(0, 3).join(", ");
      const extra = tags.length > 3 ? ` +${tags.length - 3}` : "";
      return tags.length
        ? `Tags (${audience.tagMatch === "all" ? "all of" : "any of"}): ${shown}${extra}`
        : "Tags";
    }
    case "specific":
      return plural(audience.subscriberIds?.length || 0, "selected contact");
    case "campaign":
      return plural(audience.campaignSourceIds?.length || 0, "campaign");
    case "filter":
      return (
        ruleChips(rulesFromAudienceFilter(audience.filter))
          .map((chip) => chip.label)
          .join(" · ") || "Filtered"
      );
    default:
      return "All contacts";
  }
};

export const hasAudienceSelection = (audience: BroadcastAudience) =>
  audience.mode === "all" ||
  (audience.mode === "filter" &&
    hasRules(rulesFromAudienceFilter(audience.filter))) ||
  (audience.mode === "tags" && Boolean(audience.tags?.length)) ||
  (audience.mode === "specific" && Boolean(audience.subscriberIds?.length)) ||
  (audience.mode === "campaign" && Boolean(audience.campaignSourceIds?.length));

/** Backend warnings arrive as strings or { code, message } objects. */
export const warningText = (warning: unknown) =>
  typeof warning === "string"
    ? warning
    : warning && typeof warning === "object" && "message" in warning
      ? String((warning as { message?: unknown }).message || "")
      : "";

export const EMPTY_AUDIENCE: BroadcastAudience = {
  mode: "all",
  tags: [],
  tagMatch: "any",
  subscriberIds: [],
  campaignSourceIds: []
};

/**
 * A saved audience as the picker edits it: older "By tags" and "From an ad"
 * audiences open as Filtered with the same tags or ads. "Send with another
 * template" and "send to the rest" add their own exclusions when sending.
 */
export const editableAudience = (
  from?: BroadcastAudience | null
): BroadcastAudience => {
  if (!from) return EMPTY_AUDIENCE;
  const part = from.limit
    ? { limit: from.limit, order: from.order || "active_first" }
    : {};
  const tags = from.tags || [];
  const ads = from.campaignSourceIds || [];
  switch (from.mode) {
    case "tags":
      return tags.length
        ? {
            ...EMPTY_AUDIENCE,
            ...part,
            mode: "filter",
            filter:
              from.tagMatch === "all" ? { tagsAll: tags } : { tagsAny: tags }
          }
        : { ...EMPTY_AUDIENCE, ...part };
    case "campaign":
      return ads.length
        ? {
            ...EMPTY_AUDIENCE,
            ...part,
            mode: "filter",
            filter: { adSourceIds: ads }
          }
        : { ...EMPTY_AUDIENCE, ...part };
    case "filter":
      return {
        ...EMPTY_AUDIENCE,
        ...part,
        mode: "filter",
        filter: from.filter || {}
      };
    case "specific":
      return {
        ...EMPTY_AUDIENCE,
        ...part,
        mode: "specific",
        subscriberIds: (from.subscriberIds || []).map(String)
      };
    default:
      return { ...EMPTY_AUDIENCE, ...part };
  }
};

// Why people won't get it, in the owner's words (11 Dec). Equal counts
// keep this order.
export const LEFT_OUT_WORDS: Array<[keyof AudienceLeftOut, string]> = [
  ["notAgreed", "opted out"],
  ["setAside", "set aside"],
  ["offersOff", "turned offers off"],
  ["notOnWhatsApp", "not on WhatsApp"],
  ["instagramOnly", "Instagram only"],
  ["noNumber", "no phone number"],
  ["noPlan", "not in your sending list"]
];

/**
 * One sentence, the total once and then why, biggest first: "345 won't get
 * it — 343 not on WhatsApp, 1 opted out, 1 Instagram only". With one
 * reason it isn't counted twice: "50 won't get it — set aside". "" when
 * nobody is left out.
 */
export const leftOutLine = (leftOut?: AudienceLeftOut | null) => {
  const parts = LEFT_OUT_WORDS.map(
    ([key, words]) => [leftOut?.[key] || 0, words] as const
  )
    .filter(([count]) => count > 0)
    // Array sort is stable, so equal counts keep the order above.
    .sort((a, b) => b[0] - a[0]);
  const total = parts.reduce((sum, [count]) => sum + count, 0);
  if (!total) return "";
  const reasons =
    parts.length === 1
      ? parts[0][1]
      : parts
          .map(([count, words]) => `${formatCount(count)} ${words}`)
          .join(", ");
  return `${formatCount(total)} won't get it — ${reasons}`;
};

type PreviewWarning =
  | string
  | { code?: string; message?: string; limit?: number };

/** The server's "above the daily limit" warning (it carries the limit). */
export const isDailyLimitWarning = (warning: unknown) =>
  typeof warning === "object" &&
  warning !== null &&
  (warning as { code?: string }).code === "META_LIMIT_EXCEEDED_WARNING";

/** The daily new-chat limit, when this send goes past it. */
export const dailyLimitOf = (warnings?: PreviewWarning[] | null) => {
  const warning = (warnings || []).find(isDailyLimitWarning) as
    | { limit?: number }
    | undefined;
  return typeof warning?.limit === "number" && warning.limit > 0
    ? warning.limit
    : undefined;
};

/** "2,000" or "2000" → 2000; anything else (or 0) → undefined. */
export const parseCount = (text: string) => {
  const digits = text.replace(/[,\s]/g, "");
  if (!/^\d+$/.test(digits)) return undefined;
  const value = Number(digits);
  return Number.isSafeInteger(value) && value > 0 ? value : undefined;
};

/**
 * "Send to the rest": the same audience without "only the first N", leaving
 * out everyone that broadcast included (and, as before, anyone a paused
 * broadcast it replaced already reached).
 */
export const restAudienceOf = (broadcast: Broadcast): BroadcastAudience => {
  const audience = broadcast.audience;
  return {
    mode: audience.mode,
    ...(audience.mode === "filter" ? { filter: audience.filter || {} } : {}),
    ...(audience.mode === "tags"
      ? { tags: audience.tags || [], tagMatch: audience.tagMatch || "any" }
      : {}),
    ...(audience.mode === "specific"
      ? { subscriberIds: (audience.subscriberIds || []).map(String) }
      : {}),
    ...(audience.mode === "campaign"
      ? { campaignSourceIds: audience.campaignSourceIds || [] }
      : {}),
    ...(audience.optedInOnly === false ? { optedInOnly: false } : {}),
    ...(audience.excludeReachedByBroadcastId
      ? {
          excludeReachedByBroadcastId: String(
            audience.excludeReachedByBroadcastId
          )
        }
      : {}),
    excludeIncludedInBroadcastId: broadcast._id
  };
};

/** "Diwali sale (rest)", within the 120-character name limit. */
export const restName = (name: string) => {
  const suffix = " (rest)";
  return `${name.trim().slice(0, 120 - suffix.length)}${suffix}`;
};
