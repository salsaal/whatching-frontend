import { describe, expect, it } from "vitest";

import type {
  Conversation,
  ConversationListResponse
} from "@/client-api/types/chat.type";
import {
  InboxListData,
  flattenConversationPages,
  nextConversationPage,
  updateConversationRows
} from "@/lib/inboxList";

const chat = (id: string, unreadCount = 0) =>
  ({ _id: id, unreadCount }) as Conversation;

const page = (
  number: number,
  totalPages: number,
  conversations: Conversation[]
) =>
  ({
    status: "success",
    results: conversations.length,
    pagination: { page: number, limit: 30, total: 0, totalPages },
    data: { conversations }
  }) as unknown as ConversationListResponse;

const list = (...pages: ConversationListResponse[]): InboxListData => ({
  pages,
  pageParams: pages.map((_, index) => index + 1)
});

describe("the inbox chat list", () => {
  it("shows each loaded chat once, in its newer place", () => {
    const data = list(
      page(1, 2, [chat("a"), chat("b")]),
      page(2, 2, [chat("b"), chat("c")])
    );
    expect(flattenConversationPages(data).map((row) => row._id)).toEqual([
      "a",
      "b",
      "c"
    ]);
    expect(flattenConversationPages(undefined)).toEqual([]);
  });

  it("asks for the next page until the last", () => {
    expect(nextConversationPage(page(1, 3, []))).toBe(2);
    expect(nextConversationPage(page(3, 3, []))).toBeUndefined();
  });

  it("changes or drops loaded rows in place", () => {
    const data = list(
      page(1, 2, [chat("a", 2), chat("b")]),
      page(2, 2, [chat("c", 1)])
    );
    const read = updateConversationRows(data, (row) =>
      row._id === "c" ? { ...row, unreadCount: 0 } : row
    );
    expect(read?.pages[1].data.conversations[0].unreadCount).toBe(0);

    const dropped = updateConversationRows(data, (row) =>
      row._id === "a" ? null : row
    );
    expect(flattenConversationPages(dropped).map((row) => row._id)).toEqual([
      "b",
      "c"
    ]);

    // Nothing changed: the same data back, so nothing re-renders.
    expect(updateConversationRows(data, (row) => row)).toBe(data);
    expect(updateConversationRows(undefined, (row) => row)).toBeUndefined();
  });
});
