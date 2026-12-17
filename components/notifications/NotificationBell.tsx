import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQueryClient
} from "@tanstack/react-query";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import {
  getNotifications,
  markNotificationsRead
} from "@/client-api/functions/notifications";
import type {
  AppNotification,
  NotificationsResponse
} from "@/client-api/types/notifications.type";
import { useRealtimeSocket } from "@/components/app/RealtimeProvider";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from "@/components/ui/popover";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { formatRelative } from "@/lib/displayFormat";
import {
  isNotificationForMe,
  notificationHref,
  unreadBadgeText
} from "@/lib/notifications";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

const PAGE_SIZE = 20;

type NotificationPages = InfiniteData<NotificationsResponse, string | null>;

export const notificationsKey = (orgId?: string | null) =>
  ["notifications", orgId ?? null] as const;

/** Applies a change to every loaded entry and to the unread count. */
const updatePages = (
  data: NotificationPages | undefined,
  change: {
    item?: (notification: AppNotification) => AppNotification;
    unreadCount?: (current: number) => number;
  }
): NotificationPages | undefined => {
  if (!data) return data;
  return {
    ...data,
    pages: data.pages.map((page, index) => ({
      ...page,
      data: {
        notifications: change.item
          ? page.data.notifications.map(change.item)
          : page.data.notifications,
        unreadCount:
          index === 0 && change.unreadCount
            ? Math.max(0, change.unreadCount(page.data.unreadCount))
            : page.data.unreadCount
      }
    }))
  };
};

/**
 * The bell on Overview: new chats, chats waiting for a person, and alerts
 * about billing, templates, the store and numbers. Read per person.
 */
export function NotificationBell() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const { isOwnerOrAdmin, can } = useCurrentMembership();
  const canViewChats = can("conversations:view");
  const socket = useRealtimeSocket();
  const [open, setOpen] = useState(false);
  const key = notificationsKey(orgId);

  const query = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) =>
      getNotifications({
        limit: PAGE_SIZE,
        ...(pageParam ? { before: pageParam } : {})
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => {
      const items = lastPage.data.notifications;
      return items.length >= PAGE_SIZE
        ? items[items.length - 1].createdAt
        : undefined;
    },
    enabled: Boolean(orgId),
    refetchOnMount: "always",
    // With no live connection (no chat access), check now and then.
    refetchInterval: socket ? false : 60_000
  });

  const notifications =
    query.data?.pages.flatMap((page) => page.data.notifications) || [];
  const unreadCount = query.data?.pages[0]?.data.unreadCount ?? 0;
  const badge = unreadBadgeText(unreadCount);

  // Live: a new entry goes on top (once), and the count goes up.
  useEffect(() => {
    if (!socket || !orgId) return;
    const onCreated = (payload: { notification?: AppNotification }) => {
      const notification = payload?.notification;
      if (!notification?.id) return;
      if (!isNotificationForMe(notification, { isOwnerOrAdmin, canViewChats }))
        return;
      queryClient.setQueryData<NotificationPages>(
        notificationsKey(orgId),
        (data) => {
          if (!data?.pages.length) return data;
          const seen = data.pages.some((page) =>
            page.data.notifications.some((item) => item.id === notification.id)
          );
          if (seen) return data;
          const [first, ...rest] = data.pages;
          return {
            ...data,
            pages: [
              {
                ...first,
                data: {
                  notifications: [
                    { ...notification, read: false },
                    ...first.data.notifications
                  ],
                  unreadCount: first.data.unreadCount + 1
                }
              },
              ...rest
            ]
          };
        }
      );
    };
    socket.on("notification.created", onCreated);
    return () => {
      socket.off("notification.created", onCreated);
    };
  }, [canViewChats, isOwnerOrAdmin, orgId, queryClient, socket]);

  const { mutate: markRead } = useMutation({
    mutationFn: markNotificationsRead,
    meta: { showToast: false },
    onMutate: (ids) => {
      queryClient.setQueryData<NotificationPages>(key, (data) =>
        updatePages(data, {
          item: (item) =>
            !ids || ids.includes(item.id) ? { ...item, read: true } : item,
          unreadCount: (current) =>
            ids
              ? current -
                notifications.filter(
                  (item) => !item.read && ids.includes(item.id)
                ).length
              : 0
        })
      );
    },
    onSuccess: (response) => {
      queryClient.setQueryData<NotificationPages>(key, (data) =>
        updatePages(data, { unreadCount: () => response.data.unreadCount })
      );
    },
    onError: (_error, ids) => {
      if (!ids) toast.error("Couldn't mark them as read. Try again.");
      void query.refetch();
    }
  });

  const openNotification = (notification: AppNotification) => {
    if (!notification.read) markRead([notification.id]);
    const href = notificationHref(notification.link, notification.kind);
    if (href) {
      setOpen(false);
      void router.push(href);
    }
  };

  if (!orgId) return null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {/* In the top bar on every page, where the inbox icon was. */}
        <button
          type="button"
          aria-label={
            unreadCount ? `Notifications, ${badge} unread` : "Notifications"
          }
          className="relative flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-[state=open]:bg-muted"
        >
          <Bell className="size-5" />
          {badge && (
            <span className="absolute top-1 right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] leading-none font-semibold text-white ring-2 ring-white">
              {badge}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[min(22rem,calc(100vw-2rem))] p-0"
      >
        <div className="flex items-center justify-between gap-2 border-b px-3 py-2.5">
          <p className="text-sm font-semibold">Notifications</p>
          <button
            type="button"
            className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-primary hover:underline disabled:cursor-default disabled:text-muted-foreground disabled:no-underline"
            disabled={!unreadCount}
            onClick={() => markRead(undefined)}
          >
            <CheckCheck className="size-3.5" />
            Mark all as read
          </button>
        </div>
        <div className="max-h-[60vh] overflow-y-auto">
          {query.isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          ) : query.isError && !notifications.length ? (
            <div className="space-y-2 px-3 py-6 text-center text-sm text-muted-foreground">
              <p>Notifications couldn&apos;t be loaded.</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => query.refetch()}
              >
                Try again
              </Button>
            </div>
          ) : notifications.length ? (
            <ul>
              {notifications.map((notification) => (
                <li key={notification.id}>
                  <button
                    type="button"
                    className={cn(
                      "flex w-full cursor-pointer gap-2.5 border-b px-3 py-2.5 text-left last:border-0 hover:bg-muted/50",
                      !notification.read && "bg-primary/5"
                    )}
                    onClick={() => openNotification(notification)}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "mt-1.5 size-2 shrink-0 rounded-full",
                        notification.read ? "bg-transparent" : "bg-primary"
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "block text-sm",
                          !notification.read && "font-medium"
                        )}
                      >
                        {notification.title}
                      </span>
                      {notification.body && (
                        <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">
                          {notification.body}
                        </span>
                      )}
                      <span className="mt-1 block text-[11px] text-muted-foreground">
                        {formatRelative(notification.createdAt)}
                        {!notification.read && (
                          <span className="sr-only"> · unread</span>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">
              Nothing yet. New chats and alerts show up here.
            </p>
          )}
          {query.hasNextPage && (
            <div className="border-t p-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full"
                isLoading={query.isFetchingNextPage}
                onClick={() => query.fetchNextPage()}
              >
                Show older
              </Button>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
