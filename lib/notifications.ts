import type { AppNotification } from "@/client-api/types/notifications.type";

// The bell on Overview (backend notificationService, 11 Dec 2026).

const PAGE_PATHS: Record<string, string> = {
  conversations: "/conversations",
  plans: "/plans",
  billing: "/settings/billing",
  contacts: "/contacts",
  bookings: "/bookings",
  templates: "/templates",
  store: "/store",
  overview: "/overview",
  analytics: "/analytics",
  help: "/settings/help"
};

/** Where an entry leads, or null when it leads nowhere we know. */
export const notificationHref = (
  link: AppNotification["link"]
): string | null => {
  if (!link?.page) return null;
  const path = PAGE_PATHS[link.page];
  if (!path) return null;
  if (link.page === "conversations" && link.conversationId) {
    return `${path}?conversation=${encodeURIComponent(link.conversationId)}`;
  }
  return path;
};

/** The badge: nothing at 0, "99+" past 99. */
export const unreadBadgeText = (count: number) =>
  count <= 0 ? "" : count > 99 ? "99+" : String(count);

/**
 * Whether a live entry is for this person: owner alerts for owners and
 * admins, chat entries for anyone who can see chats (as the server lists).
 */
export const isNotificationForMe = (
  notification: Pick<AppNotification, "audience">,
  me: { isOwnerOrAdmin: boolean; canViewChats: boolean }
) => (notification.audience === "owner" ? me.isOwnerOrAdmin : me.canViewChats);
