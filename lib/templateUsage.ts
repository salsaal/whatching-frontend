// What sends a template (GET /templates/:id/usage): unfinished broadcasts,
// live drips and turned-on Store messages. Asked before saving an edit to
// an approved template, and listed when a delete is refused.

import type { TemplateUsage } from "@/client-api/types/templates.type";

const count = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

const joinWords = (parts: string[]) =>
  parts.length <= 1
    ? parts.join("")
    : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;

/** "2 broadcasts, 1 drip and 1 Store message"; "" when nothing uses it. */
export const usageCountText = (usage: TemplateUsage | null | undefined) => {
  if (!usage) return "";
  const parts: string[] = [];
  if (usage.broadcasts?.length)
    parts.push(count(usage.broadcasts.length, "broadcast", "broadcasts"));
  if (usage.drips?.length)
    parts.push(count(usage.drips.length, "drip", "drips"));
  if (usage.storeMessages?.length)
    parts.push(
      count(usage.storeMessages.length, "Store message", "Store messages")
    );
  return joinWords(parts);
};

export const usageTotal = (usage: TemplateUsage | null | undefined) =>
  usage
    ? (usage.broadcasts?.length || 0) +
      (usage.drips?.length || 0) +
      (usage.storeMessages?.length || 0)
    : 0;

/** The question before saving an edit to an approved template in use. */
export const usageSaveText = (usage: TemplateUsage) =>
  `This template is used by ${usageCountText(usage)}. After you save, WhatsApp reviews the change, usually within minutes to a day. Messages using it wait until it's approved again.`;

export interface UsageLink {
  key: string;
  label: string;
  /** "Broadcast", "Drip" or "Store". */
  kind: string;
  note?: string;
  href: string;
}

/** Each use as a link: broadcast, drip, or the Store page. */
export const usageLinks = (usage: TemplateUsage | null | undefined) => {
  if (!usage) return [] as UsageLink[];
  return [
    ...(usage.broadcasts || []).map(
      (broadcast): UsageLink => ({
        key: `b:${broadcast.id}`,
        label: broadcast.name || "Untitled broadcast",
        kind: "Broadcast",
        note: broadcast.statusText || broadcast.status,
        href: `/broadcasts/${broadcast.id}`
      })
    ),
    ...(usage.drips || []).map(
      (drip): UsageLink => ({
        key: `d:${drip.id}`,
        label: drip.name || "Untitled drip",
        kind: "Drip",
        note: drip.status,
        href: `/drips/${drip.id}`
      })
    ),
    ...(usage.storeMessages || []).map(
      (message): UsageLink => ({
        key: `s:${message}`,
        label: message,
        kind: "Store",
        href: "/store"
      })
    )
  ];
};
