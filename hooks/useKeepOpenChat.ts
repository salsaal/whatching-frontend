import { useEffect, useMemo, useState } from "react";

type Row = { _id: string; unreadCount?: number };

/**
 * The list with `held` put back where it was, if a refresh left it out.
 * Unchanged when it's still there.
 */
export const keepOpenChat = <T extends Row>(
  list: T[],
  held: { item: T; index: number } | null
): T[] => {
  if (!held || list.some((item) => item._id === held.item._id)) return list;
  const index = Math.min(Math.max(held.index, 0), list.length);
  return [...list.slice(0, index), held.item, ...list.slice(index)];
};

/**
 * Keeps the open chat in the chat list after a refresh leaves it out
 * because it stopped matching a filter (Unread once it's read, Pending once
 * it's resolved, an agent once it's reassigned). It stays where it was
 * until another chat is opened or the filters change (owner, 9 Dec).
 * `latest` is a fresher copy of the open chat (its last message, status),
 * used while it's held; the unread count stays the list's, which is cleared
 * the moment the chat is read. A new `listKey` (another search) lets go:
 * the chat stays open, but the list shows only what matches.
 */
export function useKeepOpenChat<T extends Row>(
  list: T[],
  selectedId: string,
  latest?: T | null,
  listKey = ""
): T[] {
  const [held, setHeld] = useState<{
    item: T;
    index: number;
    listKey: string;
  } | null>(null);

  // Remember the open chat and its place while the list has it.
  useEffect(() => {
    const index = selectedId
      ? list.findIndex((item) => item._id === selectedId)
      : -1;
    if (index >= 0) setHeld({ item: list[index], index, listKey });
    else if (!selectedId) setHeld(null);
  }, [list, listKey, selectedId]);

  return useMemo(() => {
    if (!held || held.item._id !== selectedId || held.listKey !== listKey) {
      return list;
    }
    const item =
      latest && latest._id === selectedId
        ? { ...latest, unreadCount: held.item.unreadCount }
        : held.item;
    return keepOpenChat(list, { item, index: held.index });
  }, [held, latest, list, listKey, selectedId]);
}
