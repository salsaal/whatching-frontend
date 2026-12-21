import { useEffect, useState } from "react";

import type { ReplyWindow } from "@/client-api/types/chat.type";
import { liveReplyWindow, msUntilWindowCloses } from "@/lib/replyWindow";

// setTimeout can't wait longer than ~24.8 days; re-check before that.
const MAX_TIMER_MS = 2 ** 31 - 1;

/** The reply window, closing on screen the moment `expiresAt` passes. */
export function useLiveReplyWindow<T extends ReplyWindow | undefined | null>(
  window: T
): T {
  const [now, setNow] = useState(() => Date.now());
  const expiresAt = window?.isOpen ? window.expiresAt : null;

  // Runs only when the window's end changes: once to catch up (a new chat),
  // then the timer re-renders once when the window closes. `now` must not be
  // a dependency, or setting it here would re-run this forever.
  useEffect(() => {
    setNow(Date.now());
    const wait = msUntilWindowCloses(
      expiresAt ? { isOpen: true, expiresAt, remainingMs: 0 } : null
    );
    if (wait === null) return;
    const timer = setTimeout(
      () => setNow(Date.now()),
      Math.min(wait + 250, MAX_TIMER_MS)
    );
    return () => clearTimeout(timer);
  }, [expiresAt]);

  return liveReplyWindow(window, now);
}
