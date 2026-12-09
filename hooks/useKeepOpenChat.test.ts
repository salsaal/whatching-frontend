import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { keepOpenChat, useKeepOpenChat } from "@/hooks/useKeepOpenChat";

type Chat = { _id: string; unreadCount: number; lastMessage?: string };

const chat = (id: string, unreadCount = 0, lastMessage = ""): Chat => ({
  _id: id,
  unreadCount,
  lastMessage
});

const ids = (list: Chat[]) => list.map((item) => item._id);

describe("keeping the open chat in the list", () => {
  it("puts a held chat back where it was", () => {
    const list = [chat("a"), chat("c")];
    expect(ids(keepOpenChat(list, { item: chat("b"), index: 1 }))).toEqual([
      "a",
      "b",
      "c"
    ]);
    expect(ids(keepOpenChat(list, { item: chat("b"), index: 9 }))).toEqual([
      "a",
      "c",
      "b"
    ]);
    expect(keepOpenChat(list, { item: chat("a"), index: 1 })).toBe(list);
    expect(keepOpenChat(list, null)).toBe(list);
  });

  it("keeps an unread chat in the Unread list once it's read", () => {
    let props = {
      list: [chat("a", 2), chat("b", 1), chat("c", 4)],
      selectedId: "b"
    };
    const { result, rerender } = renderHook(
      ({ list, selectedId }) => useKeepOpenChat(list, selectedId),
      { initialProps: props }
    );
    expect(ids(result.current)).toEqual(["a", "b", "c"]);

    // Read: its row clears, then the refreshed Unread list leaves it out.
    props = { ...props, list: [chat("a", 2), chat("b", 0), chat("c", 4)] };
    rerender(props);
    props = { ...props, list: [chat("a", 2), chat("c", 4)] };
    rerender(props);
    expect(ids(result.current)).toEqual(["a", "b", "c"]);
    expect(result.current[1].unreadCount).toBe(0);

    // Opening another chat lets it go.
    props = { ...props, selectedId: "c" };
    rerender(props);
    expect(ids(result.current)).toEqual(["a", "c"]);
  });

  it("shows the held chat's latest copy, with the list's unread count", () => {
    const { result, rerender } = renderHook(
      ({ list, latest }) => useKeepOpenChat(list, "b", latest),
      {
        initialProps: {
          list: [chat("a"), chat("b", 0, "Hi")],
          latest: null as Chat | null
        }
      }
    );
    rerender({ list: [chat("a")], latest: chat("b", 3, "Any update?") });
    expect(result.current[1]).toEqual(chat("b", 0, "Any update?"));
  });

  it("drops the chat when nothing is open (a filter changed)", () => {
    const { result, rerender } = renderHook(
      ({ list, selectedId }) => useKeepOpenChat(list, selectedId),
      { initialProps: { list: [chat("a"), chat("b")], selectedId: "b" } }
    );
    rerender({ list: [], selectedId: "" });
    expect(result.current).toEqual([]);
    rerender({ list: [chat("a")], selectedId: "b" });
    expect(ids(result.current)).toEqual(["a"]);
  });
});

describe("searching with a chat open", () => {
  it("lists only what matches the new search", () => {
    const { result, rerender } = renderHook(
      ({ list, listKey }) => useKeepOpenChat(list, "b", null, listKey),
      { initialProps: { list: [chat("a"), chat("b")], listKey: "" } }
    );
    rerender({ list: [chat("a")], listKey: "" });
    expect(ids(result.current)).toEqual(["a", "b"]);
    rerender({ list: [chat("c")], listKey: "ravi" });
    expect(ids(result.current)).toEqual(["c"]);
  });
});
