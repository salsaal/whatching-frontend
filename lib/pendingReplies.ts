// A reply shows in the chat the moment it's sent, with a clock, and is
// swapped for the server's copy when that arrives (owner, 9 Dec: sending
// felt slow, and "Reply queued." popped up every time).

import type { InfiniteData } from "@tanstack/react-query";

import type {
  ChatMessage,
  ConversationMessagesResponse
} from "@/client-api/types/chat.type";
import { insertMessageInOrder } from "@/lib/inbox";

export type ThreadData = InfiniteData<ConversationMessagesResponse>;

export const PENDING_REPLY_PREFIX = "pending-reply-";

export const isPendingReply = (message: Pick<ChatMessage, "_id">) =>
  message._id.startsWith(PENDING_REPLY_PREFIX);

/** The reply as it shows before the server has it. */
export const makePendingReply = ({
  id,
  conversationId,
  text,
  fileName,
  replyToMessageId,
  sender,
  now = new Date()
}: {
  id: string;
  conversationId: string;
  text: string;
  /** A file or library item going with it. */
  fileName?: string;
  replyToMessageId?: string;
  /** Who's sending, so it's labelled "You". */
  sender?: ChatMessage["senderUserId"];
  now?: Date;
}): ChatMessage => {
  const at = now.toISOString();
  const body = [fileName ? `📎 ${fileName}` : "", text]
    .filter(Boolean)
    .join("\n");
  return {
    _id: `${PENDING_REPLY_PREFIX}${id}`,
    orgId: "",
    conversationId,
    subscriberId: "",
    direction: "outbound",
    source: "agent" as ChatMessage["source"],
    type: "text",
    displayType: "text",
    senderRole: "agent",
    senderUserId: sender || null,
    status: "queued",
    payload: { text: body },
    replyContext: replyToMessageId
      ? { messageId: replyToMessageId, metaMessageId: null }
      : null,
    sentAt: at,
    createdAt: at,
    updatedAt: at
  };
};

const hasMessage = (data: ThreadData, id: string) =>
  data.pages.some((page) =>
    page.data.messages.some((message) => message._id === id)
  );

/** Adds a message to the newest page, in order, once. */
export const addThreadMessage = (
  data: ThreadData | undefined,
  message: ChatMessage
): ThreadData | undefined => {
  const latest = data?.pages[0];
  if (!data || !latest || hasMessage(data, message._id)) return data;
  return {
    ...data,
    pages: [
      {
        ...latest,
        results: latest.results + 1,
        data: {
          ...latest.data,
          messages: insertMessageInOrder(latest.data.messages, message)
        }
      },
      ...data.pages.slice(1)
    ]
  };
};

/** Takes a message out of the thread, wherever it is. */
export const removeThreadMessage = (
  data: ThreadData | undefined,
  id: string
): ThreadData | undefined => {
  if (!data || !hasMessage(data, id)) return data;
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      data: {
        ...page.data,
        messages: page.data.messages.filter((message) => message._id !== id)
      }
    }))
  };
};

/** Swaps the pending reply for the server's copy (once, if it's there). */
export const settlePendingReply = (
  data: ThreadData | undefined,
  pendingId: string,
  sent?: ChatMessage | null
) => {
  const withoutPending = removeThreadMessage(data, pendingId);
  return sent ? addThreadMessage(withoutPending, sent) : withoutPending;
};

/**
 * A sent reply came in live before the send call answered: drop the
 * pending copy with the same text, so it doesn't show twice.
 */
export const dropMatchingPendingReply = (
  data: ThreadData | undefined,
  incoming: ChatMessage
) => {
  if (!data || incoming.direction !== "outbound") return data;
  const text = incoming.payload?.text;
  if (typeof text !== "string" || !text) return data;
  for (const page of data.pages) {
    const match = page.data.messages.find(
      (message) => isPendingReply(message) && message.payload?.text === text
    );
    if (match) return removeThreadMessage(data, match._id);
  }
  return data;
};
