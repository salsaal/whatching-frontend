// The inbox chat list (pages/conversations.tsx): loaded page by page as you
// scroll, kept live from realtime updates.

import type { InfiniteData } from "@tanstack/react-query";

import type {
  Conversation,
  ConversationListResponse
} from "@/client-api/types/chat.type";

/** Chats per page of the list. */
export const INBOX_LIST_PAGE_SIZE = 30;

/** Marks the list's query key, apart from Overview's inbox counts. */
export const INBOX_LIST_KEY = "inbox-list";

/** At most one list refresh this often, however busy the chats are. */
export const INBOX_LIST_REFRESH_MS = 1000;

export type InboxListData = InfiniteData<ConversationListResponse>;

/**
 * Every loaded chat, once. Paging by position can repeat a chat that moved
 * down between pages; its first (newer) place wins.
 */
export const flattenConversationPages = (data?: InboxListData | null) => {
  const seen = new Set<string>();
  const rows: Conversation[] = [];
  for (const page of data?.pages || []) {
    for (const conversation of page.data.conversations || []) {
      if (seen.has(conversation._id)) continue;
      seen.add(conversation._id);
      rows.push(conversation);
    }
  }
  return rows;
};

/** Where a page of the list starts: the first, or after a cursor. */
export type ConversationPageParam = { before?: string; page?: number };

/**
 * The next page to load, or undefined once they're all in. Pages go by the
 * server's cursor (a chat moving to the top can't repeat or knock another
 * out); a server without cursors still pages by number.
 */
export const nextConversationPage = (
  lastPage: ConversationListResponse
): ConversationPageParam | undefined => {
  const { pagination } = lastPage;
  if (pagination.nextCursor !== undefined || pagination.hasMore !== undefined) {
    return pagination.hasMore && pagination.nextCursor
      ? { before: pagination.nextCursor }
      : undefined;
  }
  const page = pagination.page || 1;
  return page < (pagination.totalPages || 1) ? { page: page + 1 } : undefined;
};

/** A cursor the server no longer accepts: start the list again. */
export const isStaleListError = (error: unknown) =>
  (error as { response?: { status?: number } })?.response?.status === 400;

/**
 * The list with each row passed through `update`: return the row (changed
 * or not) to keep it, or null to drop it.
 */
export const updateConversationRows = (
  data: InboxListData | undefined,
  update: (conversation: Conversation) => Conversation | null
): InboxListData | undefined => {
  if (!data) return data;
  let changed = false;
  const pages = data.pages.map((page) => {
    const conversations: Conversation[] = [];
    for (const conversation of page.data.conversations || []) {
      const next = update(conversation);
      if (next !== conversation) changed = true;
      if (next) conversations.push(next);
    }
    return { ...page, data: { ...page.data, conversations } };
  });
  return changed ? { ...data, pages } : data;
};
