import type { ReplyWindow } from "@/client-api/types/chat.type";

/**
 * The reply window as it is now: the server says open until `expiresAt`,
 * so once that time passes it's closed, even before the next reload.
 */
export const liveReplyWindow = <T extends ReplyWindow | undefined | null>(
  window: T,
  now = Date.now()
): T => {
  if (!window || !window.isOpen || !window.expiresAt) return window;
  const closesAt = Date.parse(window.expiresAt);
  if (Number.isNaN(closesAt)) return window;
  const remainingMs = Math.max(0, closesAt - now);
  return {
    ...window,
    isOpen: remainingMs > 0,
    remainingMs
  } as T;
};

/** How long until the open window closes, or null when there's no timer. */
export const msUntilWindowCloses = (
  window: ReplyWindow | undefined | null,
  now = Date.now()
) => {
  if (!window?.isOpen || !window.expiresAt) return null;
  const closesAt = Date.parse(window.expiresAt);
  if (Number.isNaN(closesAt)) return null;
  return Math.max(0, closesAt - now);
};
