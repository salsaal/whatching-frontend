import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ReplyWindow } from "@/client-api/types/chat.type";
import { useLiveReplyWindow } from "@/hooks/useLiveReplyWindow";

const busyWait = (ms: number) => {
  const end = performance.now() + ms;
  while (performance.now() < end) {
    // A slow render, like the real inbox: Date.now() moves between renders.
  }
};

function Probe({
  window,
  onRender,
  slow = true
}: {
  window: ReplyWindow | undefined;
  onRender: (live: ReplyWindow | undefined) => void;
  slow?: boolean;
}) {
  const live = useLiveReplyWindow(window);
  // A render loop fails the test instead of hanging it.
  renderCount += 1;
  if (renderCount > 50)
    throw new Error("useLiveReplyWindow keeps re-rendering");
  // Fake timers freeze performance.now(), so only real-clock tests wait.
  if (slow) busyWait(2);
  onRender(live);
  return null;
}

let renderCount = 0;

afterEach(() => {
  vi.useRealTimers();
  renderCount = 0;
});

describe("useLiveReplyWindow", () => {
  it("settles after a render or two with no chat open", async () => {
    let renders = 0;
    render(<Probe window={undefined} onRender={() => (renders += 1)} />);
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
    expect(renders).toBeLessThan(5);
  });

  it("settles after a render or two with an open window", async () => {
    let renders = 0;
    const window: ReplyWindow = {
      isOpen: true,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      remainingMs: 60 * 60 * 1000
    };
    render(<Probe window={window} onRender={() => (renders += 1)} />);
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
    expect(renders).toBeLessThan(5);
  });

  it("closes on screen once expiresAt passes", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-21T10:00:00Z"));
    const window: ReplyWindow = {
      isOpen: true,
      expiresAt: "2026-12-21T10:00:05Z",
      remainingMs: 5000
    };
    let latest: ReplyWindow | undefined;
    render(
      <Probe
        window={window}
        slow={false}
        onRender={(live) => (latest = live)}
      />
    );
    expect(latest?.isOpen).toBe(true);
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(latest?.isOpen).toBe(false);
  });
});
