import { describe, expect, it } from "vitest";

import type {
  ChatMessage,
  ConversationMessagesResponse
} from "@/client-api/types/chat.type";
import {
  ThreadData,
  makePendingReply,
  mergeLatestPage
} from "@/lib/pendingReplies";

const msg = (id: string, minute: number, extra: Partial<ChatMessage> = {}) =>
  ({
    _id: id,
    direction: "inbound",
    type: "text",
    displayType: "text",
    senderRole: "customer",
    status: "received",
    payload: { text: id },
    sentAt: `2026-12-12T10:${String(minute).padStart(2, "0")}:00.000Z`,
    createdAt: `2026-12-12T10:${String(minute).padStart(2, "0")}:00.000Z`,
    ...extra
  }) as ChatMessage;

const page = (messages: ChatMessage[], hasMore = false) =>
  ({
    status: "success",
    results: messages.length,
    pagination: { hasMore, nextCursor: hasMore ? "c" : null },
    data: { messages }
  }) as unknown as ConversationMessagesResponse;

const thread = (...pages: ChatMessage[][]): ThreadData => ({
  pages: pages.map((messages, index) =>
    page(messages, index < pages.length - 1)
  ),
  pageParams: pages.map((_, index) => (index ? `c${index}` : null))
});

const ids = (data: ThreadData | null) =>
  data?.pages.map((p) => p.data.messages.map((m) => m._id));

describe("refreshing only the newest messages", () => {
  it("adds new ones and keeps older pages as they are", () => {
    const older = [msg("a", 1), msg("b", 2)];
    const latest = [msg("c", 3), msg("d", 4)];
    const data = thread(latest, older);
    const merged = mergeLatestPage(
      data,
      page([msg("c", 3), msg("d", 4), msg("e", 5)])
    );
    expect(ids(merged)).toEqual([
      ["c", "d", "e"],
      ["a", "b"]
    ]);
    // The older page is the same object: nothing there redraws.
    expect(merged?.pages[1]).toBe(data.pages[1]);
  });

  it("swaps a changed message and keeps unchanged ones as the same object", () => {
    const c = msg("c", 3, { direction: "outbound", status: "sent" });
    const d = msg("d", 4);
    const data = thread([c, d]);
    const merged = mergeLatestPage(
      data,
      page([{ ...c, status: "read" }, { ...d }])
    );
    expect(merged?.pages[0].data.messages[0].status).toBe("read");
    expect(merged?.pages[0].data.messages[1]).toBe(d);
  });

  it("changes nothing when nothing changed", () => {
    const data = thread([msg("c", 3), msg("d", 4)]);
    expect(mergeLatestPage(data, page([msg("c", 3), msg("d", 4)]))).toBe(data);
  });

  it("swaps a sent reply's pending copy for the real one", () => {
    const pending = makePendingReply({
      id: "1",
      conversationId: "x",
      text: "On its way",
      now: new Date("2026-12-12T10:05:00.000Z")
    });
    const data = thread([msg("c", 3), pending]);
    const sent = msg("s", 5, {
      direction: "outbound",
      payload: { text: "On its way" }
    });
    expect(ids(mergeLatestPage(data, page([msg("c", 3), sent])))).toEqual([
      ["c", "s"]
    ]);
  });

  it("says to load everything again when more came in than a page", () => {
    const data = thread([msg("c", 3)]);
    expect(mergeLatestPage(data, page([msg("x", 8), msg("y", 9)], true))).toBe(
      null
    );
  });
});
