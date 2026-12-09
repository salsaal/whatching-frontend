import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { isNearBottom, useChatScroll } from "@/hooks/useChatScroll";

// A scrolling box 400px tall with 2,000px of messages.
const makeBox = () => {
  const box = document.createElement("div");
  let scrollHeight = 2000;
  Object.defineProperty(box, "scrollHeight", { get: () => scrollHeight });
  Object.defineProperty(box, "clientHeight", { get: () => 400 });
  box.scrollTo = ((options: ScrollToOptions) => {
    box.scrollTop = Number(options.top);
  }) as typeof box.scrollTo;
  return {
    box,
    grow: (by: number) => {
      scrollHeight += by;
    }
  };
};

const setup = (box: HTMLDivElement) => {
  // A ref object lives as long as the page, like the real one.
  const scrollRef = { current: box };
  return renderHook(
    ({ conversationId, latestMessageId }) =>
      useChatScroll({
        scrollRef,
        conversationId,
        latestMessageId
      }),
    { initialProps: { conversationId: "c1", latestMessageId: "m1" } }
  );
};

describe("where the open chat is scrolled", () => {
  it("counts the last 120px as the end", () => {
    expect(
      isNearBottom({ scrollHeight: 2000, clientHeight: 400, scrollTop: 1480 })
    ).toBe(true);
    expect(
      isNearBottom({ scrollHeight: 2000, clientHeight: 400, scrollTop: 1000 })
    ).toBe(false);
  });

  it("opens a chat at its latest message and follows new ones there", () => {
    const { box, grow } = makeBox();
    const { result, rerender } = setup(box);
    expect(box.scrollTop).toBe(2000);

    grow(100);
    rerender({ conversationId: "c1", latestMessageId: "m2" });
    expect(box.scrollTop).toBe(2100);
    expect(result.current.hasNewBelow).toBe(false);
  });

  it("shows the pill instead of jumping while they read older messages", () => {
    const { box, grow } = makeBox();
    const { result, rerender } = setup(box);

    box.scrollTop = 500;
    act(() => result.current.onScroll());
    grow(100);
    rerender({ conversationId: "c1", latestMessageId: "m2" });
    expect(box.scrollTop).toBe(500);
    expect(result.current.hasNewBelow).toBe(true);

    act(() => result.current.scrollToBottom());
    expect(box.scrollTop).toBe(2100);
    expect(result.current.hasNewBelow).toBe(false);
  });

  it("starts another chat at its end, with no pill", () => {
    const { box } = makeBox();
    const { result, rerender } = setup(box);
    box.scrollTop = 0;
    act(() => result.current.onScroll());
    rerender({ conversationId: "c2", latestMessageId: "x1" });
    expect(box.scrollTop).toBe(2000);
    expect(result.current.hasNewBelow).toBe(false);
  });
});
