import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { getDashboardAnalytics } from "@/client-api/functions/analytics";
import { getConversations } from "@/client-api/functions/chat";
import type { ConversationListParams } from "@/client-api/types/chat.type";
import { useBookingForms } from "@/hooks/useBookingForms";
import { isLiveBroadcast } from "@/lib/analyticsResults";
import { todaySummary } from "@/lib/bookings";
import { formatCount } from "@/lib/displayFormat";
import { useOrganizationStore } from "@/stores/organizationStore";

const plural = (count: number, one: string, many: string) =>
  `${formatCount(count)} ${count === 1 ? one : many}`;

/** The pieces of the headline, most pressing first; pure for tests. */
export const headlineParts = ({
  unread,
  waiting,
  sending,
  bookingsToday
}: {
  unread?: number;
  waiting?: number;
  /** The broadcast going out now, by name. */
  sending?: string | null;
  bookingsToday?: number | null;
}) => {
  const parts: string[] = [];
  if (unread) parts.push(plural(unread, "unread chat", "unread chats"));
  if (waiting) parts.push(`${formatCount(waiting)} waiting for a person`);
  if (sending) parts.push(`${sending} is sending`);
  if (bookingsToday) {
    parts.push(plural(bookingsToday, "booking today", "bookings today"));
  }
  return parts;
};

/**
 * The Overview title says what needs you: "3 unread chats · Diwali offer
 * is sending · 4 bookings today", or "You're all caught up". Reads the
 * same queries as the cards below, so it costs no extra requests.
 */
export function OverviewHeadline({
  canSeeChats,
  canSeeBookings
}: {
  canSeeChats: boolean;
  canSeeBookings: boolean;
}) {
  const organizationId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  const timezone = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    []
  );
  // The same keys as InboxSummary, so these come from its cache.
  const unreadParams: ConversationListParams = { unreadOnly: true, limit: 3 };
  const chats = useQuery({
    queryKey: ["conversations", organizationId, unreadParams],
    queryFn: () => getConversations(unreadParams),
    enabled: Boolean(organizationId) && canSeeChats,
    staleTime: 30_000
  });
  const dashboard = useQuery({
    queryKey: ["analytics-dashboard", organizationId, "7d", timezone],
    queryFn: () => getDashboardAnalytics({ range: "7d", timezone }),
    enabled: Boolean(organizationId) && canSeeChats
  });
  const bookings = useBookingForms({ enabled: canSeeBookings });

  const summary = chats.data?.data.summary;
  const live = dashboard.data?.data.dashboard.latestBroadcast;
  const hasBookingForm = bookings.forms.some(
    (form) => form.status === "published"
  );
  const parts = headlineParts({
    unread: summary?.unread,
    waiting: summary?.pending,
    sending: live && isLiveBroadcast(live.status) ? live.name : null,
    bookingsToday: hasBookingForm
      ? todaySummary(bookings.bookings, null).count
      : null
  });

  const isReady = canSeeChats ? Boolean(summary) : true;
  const text = !isReady
    ? "Overview"
    : parts.length
      ? parts.join(" · ")
      : canSeeChats
        ? "You're all caught up"
        : "Overview";

  return (
    <h1 className="font-heading text-2xl font-semibold text-balance sm:text-3xl">
      {text}
    </h1>
  );
}
