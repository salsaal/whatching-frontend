import { describe, expect, it } from "vitest";

import type {
  ChatMessage,
  ConversationMessagesResponse
} from "@/client-api/types/chat.type";
import {
  ThreadData,
  addThreadMessage,
  dropMatchingPendingReply,
  isPendingReply,
  makePendingReply,
  settlePendingReply
} from "@/lib/pendingReplies";

const message = (id: string, at: string, text = "") =>
  ({
    _id: id,
    direction: "outbound",
    payload: { text },
    sentAt: at,
    createdAt: at
  }) as ChatMessage;

const thread = (...pages: ChatMessage[][]): ThreadData => ({
  pages: pages.map(
    (messages) =>
      ({
        status: "success",
        results: messages.length,
        pagination: { limit: 30, hasMore: false, nextCursor: null },
        data: { conversation: { id: "c1", unreadCount: 0 }, messages }
      }) as ConversationMessagesResponse
  ),
  pageParams: pages.map(() => null)
});

const ids = (data?: ThreadData) =>
  data?.pages.flatMap((page) => page.data.messages.map((item) => item._id));

describe("a reply that shows before the server has it", () => {
  const now = new Date("2026-12-09T10:00:00.000Z");

  it("looks like a queued reply, with any file named", () => {
    const pending = makePendingReply({
      id: "1",
      conversationId: "c1",
      text: "Sending the bill",
      fileName: "bill.pdf",
      replyToMessageId: "m1",
      now
    });
    expect(isPendingReply(pending)).toBe(true);
    expect(pending.status).toBe("queued");
    expect(pending.payload.text).toBe("📎 bill.pdf\nSending the bill");
    expect(pending.replyContext?.messageId).toBe("m1");
    expect(pending.sentAt).toBe(now.toISOString());
  });

  it("goes at the end of the newest page, once", () => {
    const data = thread([message("m1", "2026-12-09T09:00:00.000Z")]);
    const pending = makePendingReply({
      id: "1",
      conversationId: "c1",
      text: "Hi",
      now
    });
    const added = addThreadMessage(data, pending);
    expect(ids(added)).toEqual(["m1", pending._id]);
    expect(addThreadMessage(added, pending)).toBe(added);
    expect(addThreadMessage(undefined, pending)).toBeUndefined();
  });

  it("is swapped for the server's copy", () => {
    const pending = makePendingReply({
      id: "1",
      conversationId: "c1",
      text: "Hi",
      now
    });
    const data = addThreadMessage(
      thread([message("m1", "2026-12-09T09:00:00.000Z")]),
      pending
    );
    const sent = message("m2", now.toISOString(), "Hi");
    expect(ids(settlePendingReply(data, pending._id, sent))).toEqual([
      "m1",
      "m2"
    ]);
    // The live copy already came in: just the pending one goes.
    const live = addThreadMessage(data, sent);
    expect(ids(settlePendingReply(live, pending._id, sent))).toEqual([
      "m1",
      "m2"
    ]);
  });

  it("isn't shown twice when the live copy comes first", () => {
    const pending = makePendingReply({
      id: "1",
      conversationId: "c1",
      text: "Hi",
      now
    });
    const data = addThreadMessage(thread([]), pending);
    expect(
      ids(
        dropMatchingPendingReply(data, message("m2", now.toISOString(), "Hi"))
      )
    ).toEqual([]);
    expect(
      ids(
        dropMatchingPendingReply(data, message("m3", now.toISOString(), "Bye"))
      )
    ).toEqual([pending._id]);
  });
});
