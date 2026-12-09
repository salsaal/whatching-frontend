// The Filter panel's rules, shared by Contacts and the broadcast and drip
// audience ("Filtered"). Contacts sends them as list params; broadcasts and
// drips save them as an AudienceFilter. Every rule must hold.

import type {
  AudienceFilter,
  BroadcastResultFilter,
  ContactActivity
} from "@/client-api/types/subscribers.type";

export type TagMatch = "any" | "all";

export interface FilterRules {
  /** "Has": any or all of these, by `tagMatch`. */
  tags: string[];
  tagMatch: TagMatch;
  /** "Doesn't have" any of these. */
  tagsNone: string[];
  /** Came from any of these ads. */
  adSourceIds: string[];
  broadcast: { id: string; result: BroadcastResultFilter } | null;
  activity: ContactActivity | null;
}

/** Contacts keeps "has all" for its tag row; audiences start at "any". */
export const emptyRules = (tagMatch: TagMatch = "any"): FilterRules => ({
  tags: [],
  tagMatch,
  tagsNone: [],
  adSourceIds: [],
  broadcast: null,
  activity: null
});

export type RuleKey = "tags" | "tagsNone" | "ads" | "broadcast" | "activity";

export const hasRules = (rules: FilterRules) =>
  rules.tags.length > 0 ||
  rules.tagsNone.length > 0 ||
  rules.adSourceIds.length > 0 ||
  Boolean(rules.broadcast) ||
  Boolean(rules.activity);

export const clearRule = (rules: FilterRules, key: RuleKey): FilterRules => {
  switch (key) {
    case "tags":
      return { ...rules, tags: [] };
    case "tagsNone":
      return { ...rules, tagsNone: [] };
    case "ads":
      return { ...rules, adSourceIds: [] };
    case "broadcast":
      return { ...rules, broadcast: null };
    case "activity":
      return { ...rules, activity: null };
  }
};

/** A tag goes in "Has" or "Doesn't have", never both. */
const sameTag = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export const toggleTagIn = (
  rules: FilterRules,
  list: "tags" | "tagsNone",
  name: string
): FilterRules => {
  const other = list === "tags" ? "tagsNone" : "tags";
  const current = rules[list];
  const next = current.some((tag) => sameTag(tag, name))
    ? current.filter((tag) => !sameTag(tag, name))
    : [...current, name];
  return {
    ...rules,
    [list]: next,
    [other]: rules[other].filter((tag) => !sameTag(tag, name))
  };
};

// ---- To and from the API ----------------------------------------------------

/** The Contacts list, export and bulk "all matching" fields. */
export const rulesToListParams = (rules: FilterRules) => ({
  ...(rules.tags.length
    ? rules.tagMatch === "all" || rules.tags.length === 1
      ? { tags: rules.tags }
      : { tagsAny: rules.tags }
    : {}),
  ...(rules.tagsNone.length ? { tagsNone: rules.tagsNone } : {}),
  ...(rules.adSourceIds.length ? { adSourceIds: rules.adSourceIds } : {}),
  ...(rules.broadcast
    ? {
        broadcastId: rules.broadcast.id,
        broadcastResult: rules.broadcast.result
      }
    : {}),
  ...(rules.activity ? { activity: rules.activity } : {})
});

/** What a broadcast or drip saves for mode "filter". */
export const rulesToAudienceFilter = (rules: FilterRules): AudienceFilter => ({
  ...(rules.tags.length
    ? rules.tagMatch === "all"
      ? { tagsAll: rules.tags }
      : { tagsAny: rules.tags }
    : {}),
  ...(rules.tagsNone.length ? { tagsNone: rules.tagsNone } : {}),
  ...(rules.adSourceIds.length ? { adSourceIds: rules.adSourceIds } : {}),
  ...(rules.broadcast ? { broadcast: rules.broadcast } : {}),
  ...(rules.activity ? { activity: rules.activity } : {})
});

export const rulesFromAudienceFilter = (
  filter?: AudienceFilter | null
): FilterRules => {
  const all = filter?.tagsAll || [];
  const any = filter?.tagsAny || [];
  return {
    tags: all.length ? all : any,
    tagMatch: all.length ? "all" : "any",
    tagsNone: filter?.tagsNone || [],
    adSourceIds: filter?.adSourceIds || [],
    broadcast: filter?.broadcast || null,
    activity: filter?.activity || null
  };
};

// ---- Words ------------------------------------------------------------------

export const BROADCAST_RESULTS: Array<{
  value: BroadcastResultFilter;
  label: string;
}> = [
  { value: "reached", label: "Got it" },
  { value: "read", label: "Read it" },
  { value: "unread", label: "Got it, didn't read" },
  { value: "failed", label: "Didn't get it" },
  { value: "not_in_it", label: "Weren't in it" }
];

const RESULT_CHIP: Record<BroadcastResultFilter, string> = {
  reached: "Got",
  read: "Read",
  unread: "Didn't read",
  failed: "Didn't get",
  not_in_it: "Weren't in"
};

export const MESSAGED_DAYS: Array<{ value: ContactActivity; days: number }> = [
  { value: "messaged_7", days: 7 },
  { value: "messaged_30", days: 30 },
  { value: "messaged_90", days: 90 }
];
export const QUIET_DAYS: Array<{ value: ContactActivity; days: number }> = [
  { value: "quiet_30", days: 30 },
  { value: "quiet_60", days: 60 },
  { value: "quiet_90", days: 90 }
];

export const activityText = (activity: ContactActivity) => {
  if (activity === "never") return "Never messaged";
  const messaged = MESSAGED_DAYS.find((item) => item.value === activity);
  if (messaged) return `Messaged in the last ${messaged.days} days`;
  const quiet = QUIET_DAYS.find((item) => item.value === activity);
  return quiet ? `Quiet for ${quiet.days}+ days` : "";
};

const listText = (names: string[], joiner: "or" | "and") =>
  names.length <= 1
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} ${joiner} ${names[names.length - 1]}`;

export interface RuleChip {
  key: RuleKey;
  label: string;
}

/**
 * One chip per rule, in the panel's order. Names that haven't loaded yet
 * read as "an ad" or "a broadcast".
 */
export const ruleChips = (
  rules: FilterRules,
  names: {
    adName?: (sourceId: string) => string | undefined;
    broadcastName?: string;
  } = {}
): RuleChip[] => {
  const chips: RuleChip[] = [];
  if (rules.tags.length) {
    chips.push({
      key: "tags",
      label: `Has ${listText(rules.tags, rules.tagMatch === "all" ? "and" : "or")}`
    });
  }
  if (rules.tagsNone.length) {
    chips.push({
      key: "tagsNone",
      label: `Doesn't have ${listText(rules.tagsNone, "or")}`
    });
  }
  if (rules.adSourceIds.length) {
    const first = names.adName?.(rules.adSourceIds[0]);
    chips.push({
      key: "ads",
      label:
        rules.adSourceIds.length === 1
          ? first
            ? `From "${first}"`
            : "From an ad"
          : `From ${rules.adSourceIds.length} ads`
    });
  }
  if (rules.broadcast) {
    const name = names.broadcastName
      ? `"${names.broadcastName}"`
      : "a broadcast";
    chips.push({
      key: "broadcast",
      label: `${RESULT_CHIP[rules.broadcast.result]} ${name}`
    });
  }
  if (rules.activity) {
    chips.push({ key: "activity", label: activityText(rules.activity) });
  }
  return chips;
};

const dayMonth = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short"
});

/** "Diwali sale · 3 Dec" in the broadcast picker. */
export const broadcastOptionText = (broadcast: {
  name: string;
  startedAt?: string | null;
}) => {
  const date = broadcast.startedAt ? new Date(broadcast.startedAt) : null;
  return date && Number.isFinite(date.getTime())
    ? `${broadcast.name} · ${dayMonth.format(date)}`
    : broadcast.name;
};
