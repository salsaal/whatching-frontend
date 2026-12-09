// The contact limit (backend 3209dcc + 5c40565, docs/CONTACT_LIMIT_PLAN.md
// on the backend): the plan's number counts WhatsApp contacts that aren't
// deleted or set aside. Over it for 7 days, new broadcasts and drip joins
// stop until it's back under. Plain words only: no "eligibility".

import type {
  ContactLimit,
  ContactLimitList,
  ContactLimitState,
  Subscriber
} from "@/client-api/types/subscribers.type";
import { formatCount } from "@/lib/displayFormat";

/** Where "Make room" goes from anywhere: the Contacts page opens the dialog. */
export const MAKE_ROOM_HREF = "/contacts?makeRoom=1";

const shortDate = (value?: string | null) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString("en-IN", { day: "numeric", month: "short" })
    : "";
};

export const CONTACT_LIMIT_NEAR_TEXT =
  "Your contacts are almost full. Set aside contacts you no longer message to keep room.";

export const CONTACT_LIMIT_STOPPED_TEXT =
  "New broadcasts have stopped because you're over your contact limit. Set aside some contacts or move to a bigger plan, and it works again straight away.";

/** The over-the-limit banner, with the day new broadcasts stop. */
export const contactLimitOverText = (stopsAt?: string | null) => {
  const day = shortDate(stopsAt);
  return `You're over your contact limit. ${day ? `On ${day}` : "Soon"}, new broadcasts stop and new people stop joining drips. Set aside some contacts or move to a bigger plan.`;
};

/** Which banner the contact limit asks for, if any. */
export const contactLimitBanner = (
  status?: {
    state?: ContactLimitState | string;
    stopsAt?: string | null;
  } | null
): { kind: "near" | "over" | "stopped"; text: string } | null => {
  switch (status?.state) {
    case "near":
      return { kind: "near", text: CONTACT_LIMIT_NEAR_TEXT };
    case "over_warning":
      return { kind: "over", text: contactLimitOverText(status.stopsAt) };
    case "over_stopped":
      return { kind: "stopped", text: CONTACT_LIMIT_STOPPED_TEXT };
    default:
      return null;
  }
};

export const isContactLimitStopped = (status?: { state?: string } | null) =>
  status?.state === "over_stopped";

/**
 * "10,240 of 10,000 active contacts · 2,400 set aside" (owner, 9 Dec: the
 * plan says "active contacts"; active = not set aside).
 */
export const contactMeterLine = (limit: ContactLimit) => {
  // No limit (Enterprise, null) or no plan (0): just the count.
  const counted = !limit.limit
    ? `${formatCount(limit.counted)} active contact${limit.counted === 1 ? "" : "s"}`
    : `${formatCount(limit.counted)} of ${formatCount(limit.limit)} active contacts`;
  return limit.setAside > 0
    ? `${counted} · ${formatCount(limit.setAside)} set aside`
    : counted;
};

/** Amber from 90%, red when over; none without a limit. */
export const contactMeterTone = (
  limit: Pick<ContactLimit, "limit" | "counted">
): "ok" | "near" | "over" | null => {
  if (!limit.limit) return null;
  if (limit.counted > limit.limit) return "over";
  if (limit.counted >= limit.limit * 0.9) return "near";
  return "ok";
};

/** The plan pages' hint under "10,000 active contacts". */
export const ACTIVE_CONTACTS_HINT =
  "Active contacts get your broadcasts and drips. Set aside the rest: they keep their chats and don't count.";

export const SET_ASIDE_EXPLAINER =
  "Set-aside contacts keep their chats, don't count toward your plan, and don't get broadcasts or drips. You can bring them back after 15 days. If they message you, they come back by themselves.";

export const SET_ASIDE_REASON_TEXT =
  "Set aside: doesn't count toward your plan and gets no broadcasts or drips.";

/** "Can come back from 24 Dec", or any time. */
export const canComeBackText = (setAside?: Subscriber["setAside"]) => {
  if (!setAside) return "";
  const at = setAside.canComeBackAt ? new Date(setAside.canComeBackAt) : null;
  return at && !Number.isNaN(at.getTime()) && at > new Date()
    ? `Can come back from ${shortDate(setAside.canComeBackAt)}`
    : "Can come back any time";
};

/** The Make room choices, in order, without the empty ones. */
export const makeRoomChoices = (
  limit: Pick<ContactLimit, "lists" | "over" | "state">
) => {
  const lists = limit.lists || ({} as Record<ContactLimitList, number>);
  const isOver =
    limit.over > 0 ||
    limit.state === "over_warning" ||
    limit.state === "over_stopped";
  return [
    isOver &&
      lists.make_room > 0 && {
        list: "make_room" as const,
        count: lists.make_room,
        label: `Set aside your ${formatCount(lists.make_room)} least active contact${lists.make_room === 1 ? "" : "s"}`,
        hint: "The ones whose last message, either way, is oldest.",
        main: true
      },
    lists.offers_off > 0 && {
      list: "offers_off" as const,
      count: lists.offers_off,
      label: `People who turned off offers or opted out (${formatCount(lists.offers_off)})`,
      hint: "",
      main: false
    },
    lists.not_on_whatsapp > 0 && {
      list: "not_on_whatsapp" as const,
      count: lists.not_on_whatsapp,
      label: `People not on WhatsApp (${formatCount(lists.not_on_whatsapp)})`,
      hint: "",
      main: false
    },
    lists.inactive > 0 && {
      list: "inactive" as const,
      count: lists.inactive,
      label: `No messages in 6 months (${formatCount(lists.inactive)})`,
      hint: "",
      main: false
    }
  ].filter(Boolean) as Array<{
    list: ContactLimitList;
    count: number;
    label: string;
    hint: string;
    main: boolean;
  }>;
};

/**
 * A send or drip refused for the contact limit. The server's 409 has no
 * code, so it's known by its words ("…new broadcasts are stopped…", "…new
 * people can't join drips…") or by the workspace being stopped.
 */
export const isContactLimitRefusal = (
  message?: string | null,
  status?: { state?: string } | null
) =>
  isContactLimitStopped(status) ||
  /contact limit|new broadcasts are stopped|new people can.t join drips|Set aside \S+ contacts? on the Contacts page/i.test(
    message || ""
  );

/** The import preview's line when the file takes the workspace over. */
export const importContactLimitNote = (summary?: {
  contactsAfterImport?: number;
  subscriberLimit?: number | null;
}) => {
  const after = summary?.contactsAfterImport;
  const limit = summary?.subscriberLimit;
  if (typeof after !== "number" || typeof limit !== "number") return null;
  if (limit <= 0 || after <= limit) return null;
  return `This import takes you to ${formatCount(after)} active contacts; your plan includes ${formatCount(limit)}. You'll have 7 days to set aside ${formatCount(after - limit)} or move to a bigger plan before new broadcasts stop.`;
};

/** The downgrade warning when there are more contacts than the new plan has. */
export const downgradeContactsNote = (
  counted: number | null | undefined,
  planLimit: number | null | undefined,
  planName: string
) => {
  if (typeof counted !== "number" || typeof planLimit !== "number") return "";
  if (planLimit <= 0 || counted <= planLimit) return "";
  return `You have ${formatCount(counted)} active contacts and ${planName} includes ${formatCount(planLimit)}. After the change you'll have 7 days to set aside ${formatCount(counted - planLimit)} before new broadcasts stop.`;
};
