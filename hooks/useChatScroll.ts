import {
  RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from "react";

/** How close to the end still counts as reading the latest messages. */
export const NEAR_BOTTOM_PX = 120;

export const isNearBottom = (element: {
  scrollHeight: number;
  scrollTop: number;
  clientHeight: number;
}) =>
  element.scrollHeight - element.scrollTop - element.clientHeight <=
  NEAR_BOTTOM_PX;

// Layout effects don't run on the server; plain effects there are no-ops.
const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Where the open chat is scrolled. A chat opens at its latest message and
 * stays there while photos and other late content load. A new message
 * follows on screen only when they're already at the end; reading older
 * messages, they get a "New messages" pill instead (owner, 9 Dec).
 */
export function useChatScroll({
  scrollRef,
  conversationId,
  latestMessageId
}: {
  /** The thread's scrolling box. */
  scrollRef: RefObject<HTMLDivElement | null>;
  conversationId: string;
  latestMessageId: string;
}) {
  const atBottomRef = useRef(true);
  const lastSeenRef = useRef("");
  const [hasNewBelow, setHasNewBelow] = useState(false);

  const scrollToBottom = useCallback(
    (behavior: ScrollBehavior = "auto") => {
      atBottomRef.current = true;
      setHasNewBelow(false);
      const element = scrollRef.current;
      if (!element) return;
      if (typeof element.scrollTo === "function") {
        element.scrollTo({ top: element.scrollHeight, behavior });
      } else {
        element.scrollTop = element.scrollHeight;
      }
    },
    [scrollRef]
  );

  const onScroll = useCallback(() => {
    const element = scrollRef.current;
    if (!element) return;
    const atBottom = isNearBottom(element);
    atBottomRef.current = atBottom;
    if (atBottom) setHasNewBelow(false);
  }, [scrollRef]);

  // Another chat: start at its end.
  useIsomorphicLayoutEffect(() => {
    lastSeenRef.current = "";
    scrollToBottom();
  }, [conversationId, scrollToBottom]);

  // A new latest message: follow it at the end, or say it's there.
  useIsomorphicLayoutEffect(() => {
    if (!latestMessageId || latestMessageId === lastSeenRef.current) return;
    const isFirstLoad = !lastSeenRef.current;
    lastSeenRef.current = latestMessageId;
    if (isFirstLoad || atBottomRef.current) scrollToBottom();
    else setHasNewBelow(true);
  }, [latestMessageId, scrollToBottom]);

  // Photos load after the thread is drawn and push the end down; while
  // they're at the end, keep them there.
  const observerRef = useRef<ResizeObserver | null>(null);
  const contentRef = useCallback(
    (node: HTMLDivElement | null) => {
      observerRef.current?.disconnect();
      observerRef.current = null;
      if (!node || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => {
        const element = scrollRef.current;
        if (element && atBottomRef.current) {
          element.scrollTop = element.scrollHeight;
        }
      });
      observer.observe(node);
      observerRef.current = observer;
    },
    [scrollRef]
  );

  useEffect(() => () => observerRef.current?.disconnect(), []);

  return { contentRef, onScroll, hasNewBelow, scrollToBottom };
}
