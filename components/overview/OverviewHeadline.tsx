import { useQuery } from "@tanstack/react-query";

import { getConversations } from "@/client-api/functions/chat";
import type { ConversationListParams } from "@/client-api/types/chat.type";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * The Overview title: "You're all caught up", or "Some chats need you" when
 * chats are unread or waiting for a person. No counts here (owner, 13 Dec):
 * the Needs you and bookings cards below show them. Pure for tests.
 */
export const headlineText = ({
  isReady,
  canSeeChats,
  unread,
  waiting
}: {
  isReady: boolean;
  canSeeChats: boolean;
  unread?: number;
  waiting?: number;
}) => {
  if (!isReady || !canSeeChats) return "Overview";
  return unread || waiting ? "Some chats need you" : "You're all caught up";
};

/** Reads the same query as InboxSummary, so it costs no extra request. */
export function OverviewHeadline({ canSeeChats }: { canSeeChats: boolean }) {
  const organizationId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  // The same key as InboxSummary, so this comes from its cache.
  const unreadParams: ConversationListParams = { unreadOnly: true, limit: 3 };
  const chats = useQuery({
    queryKey: ["conversations", organizationId, unreadParams],
    queryFn: () => getConversations(unreadParams),
    enabled: Boolean(organizationId) && canSeeChats,
    staleTime: 30_000
  });
  const summary = chats.data?.data.summary;

  return (
    <h1 className="font-heading text-2xl font-semibold text-balance sm:text-3xl">
      {headlineText({
        isReady: canSeeChats ? Boolean(summary) : true,
        canSeeChats,
        unread: summary?.unread,
        waiting: summary?.pending
      })}
    </h1>
  );
}
