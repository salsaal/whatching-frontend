import { describe, expect, it } from "vitest";

import type {
  Conversation,
  ConversationListResponse
} from "@/client-api/types/chat.type";
import {
  InboxListData,
  flattenConversationPages,
  isGoneChatError,
  isGoneChatSocketMessage,
  isStaleListError,
  nextConversationPage,
  updateConversationRows,
  withoutConversations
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

  it("asks for the next page by cursor until the last", () => {
    const withCursor = (hasMore: boolean, nextCursor: string | null) =>
      ({
        ...page(1, 1, []),
        pagination: { limit: 30, hasMore, nextCursor }
      }) as ConversationListResponse;
    expect(nextConversationPage(withCursor(true, "c-42"))).toEqual({
      before: "c-42"
    });
    expect(nextConversationPage(withCursor(false, null))).toBeUndefined();
  });

  it("pages by number on a server without cursors", () => {
    expect(nextConversationPage(page(1, 3, []))).toEqual({ page: 2 });
    expect(nextConversationPage(page(3, 3, []))).toBeUndefined();
  });

  it("starts again only on an out-of-date cursor", () => {
    expect(isStaleListError({ response: { status: 400 } })).toBe(true);
    expect(isStaleListError({ response: { status: 500 } })).toBe(false);
    expect(isStaleListError(new Error("offline"))).toBe(false);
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

describe("withoutConversations", () => {
  const page = (ids: string[]) => ({
    data: { conversations: ids.map((_id) => ({ _id })) }
  });

  it("drops the gone chats from paged and one-page lists", () => {
    const gone = new Set(["b"]);
    expect(
      withoutConversations(
        { pages: [page(["a", "b"]), page(["c"])], pageParams: [{}, {}] },
        gone
      )
    ).toEqual({ pages: [page(["a"]), page(["c"])], pageParams: [{}, {}] });
    expect(withoutConversations(page(["a", "b"]), gone)).toEqual(page(["a"]));
  });

  it("leaves other answers alone", () => {
    const other = { data: { summary: { unread: 2 } } };
    expect(withoutConversations(other, new Set(["a"]))).toBe(other);
    const untouched = page(["a"]);
    expect(withoutConversations(untouched, new Set(["z"]))).toBe(untouched);
  });

  it("knows a gone chat from its errors", () => {
    expect(isGoneChatError({ response: { status: 404 } })).toBe(true);
    expect(isGoneChatError({ response: { status: 500 } })).toBe(false);
    expect(
      isGoneChatSocketMessage("Conversation not found or inaccessible.")
    ).toBe(true);
  });
});
