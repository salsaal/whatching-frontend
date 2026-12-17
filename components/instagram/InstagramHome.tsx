import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  Bot,
  ExternalLink,
  Instagram,
  Loader2,
  MessageSquareQuote,
  MessageSquareText,
  RefreshCcw,
  Sparkles
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import {
  getInstagramActivity,
  getInstagramOverview
} from "@/client-api/functions/instagram";
import type {
  InstagramActivityItem,
  InstagramConfig
} from "@/client-api/types/instagram.type";
import { ImageWithFallback } from "@/components/shared/ImageWithFallback";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCount, formatWhen } from "@/lib/displayFormat";
import { InstagramStartSteps } from "@/components/instagram/InstagramStartSteps";
import {
  ACTIVITY_STATUS_LABELS,
  HEALTH_LABELS,
  InstagramTab,
  instagramHealthOf
} from "@/lib/instagram";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

export type { InstagramTab };

const ACTIVITY_PAGE = 10;
const ACTIVITY_FILTERS: Array<{
  value: "" | "comments" | "dms";
  label: string;
}> = [
  { value: "", label: "All" },
  { value: "comments", label: "Comments" },
  { value: "dms", label: "DMs" }
];

const countWord = (count: number, one: string, many: string) =>
  `${formatCount(count)} ${count === 1 ? one : many}`;

function HomeCard({
  icon: Icon,
  title,
  isOn,
  line,
  warning,
  action,
  onAction
}: {
  icon: React.ElementType;
  title: string;
  isOn: boolean;
  line: string;
  warning?: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-white p-4 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-medium">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="size-4" />
          </span>
          {title}
        </span>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-[11px] font-medium",
            isOn
              ? "bg-emerald-50 text-emerald-800"
              : "bg-muted text-muted-foreground"
          )}
        >
          {isOn ? "On" : "Off"}
        </span>
      </div>
      <p className="text-sm text-muted-foreground">{line}</p>
      {warning && <p className="text-xs text-red-800">{warning}</p>}
      <Button
        variant="outline"
        size="sm"
        className="mt-auto w-fit"
        onClick={onAction}
      >
        {action}
      </Button>
    </div>
  );
}

function ActivityRow({ item }: { item: InstagramActivityItem }) {
  const status = ACTIVITY_STATUS_LABELS[item.status];
  // The contact's chats when the server names them; else search by username.
  const chatHref = item.person?.subscriberId
    ? `/conversations?contact=${encodeURIComponent(item.person.subscriberId)}`
    : item.person?.username
      ? `/conversations?search=${encodeURIComponent(item.person.username)}`
      : "";
  return (
    <li className="flex gap-3 px-4 py-3">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
        {item.kind === "comment" ? (
          <MessageSquareQuote className="size-4" />
        ) : (
          <MessageSquareText className="size-4" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm">{item.text}</p>
        {item.comment && (
          <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground italic">
            “{item.comment}”
          </p>
        )}
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span>{formatWhen(item.at)}</span>
          {item.rule?.name && <span>· {item.rule.name}</span>}
          {status && (
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-medium",
                status.className
              )}
            >
              {status.label}
            </span>
          )}
          {chatHref && (
            <Link
              href={chatHref}
              className="font-medium text-primary hover:underline"
            >
              Open chat
            </Link>
          )}
        </p>
      </div>
      {item.post?.thumbnailUrl &&
        (item.post.permalink ? (
          <a
            href={item.post.permalink}
            target="_blank"
            rel="noreferrer"
            title="Open the post on Instagram"
            className="size-11 shrink-0 overflow-hidden rounded-md bg-muted"
          >
            <ImageWithFallback
              src={item.post.thumbnailUrl}
              alt={item.post.caption || "Instagram post"}
              className="h-full w-full object-cover"
              fallback={null}
            />
          </a>
        ) : (
          <span className="size-11 shrink-0 overflow-hidden rounded-md bg-muted">
            <ImageWithFallback
              src={item.post.thumbnailUrl}
              alt={item.post.caption || "Instagram post"}
              className="h-full w-full object-cover"
              fallback={null}
            />
          </span>
        ))}
    </li>
  );
}

/** What the automation did, newest first, with "Show more". */
function RecentActivity() {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const [type, setType] = useState<"" | "comments" | "dms">("");
  const {
    data,
    isLoading,
    isError,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage
  } = useInfiniteQuery({
    queryKey: ["instagram-activity", orgId, type],
    queryFn: ({ pageParam }) =>
      getInstagramActivity({
        ...(type ? { type } : {}),
        ...(pageParam ? { before: pageParam } : {}),
        limit: ACTIVITY_PAGE
      }),
    initialPageParam: "",
    getNextPageParam: (lastPage) => lastPage.data.nextBefore || undefined,
    enabled: Boolean(orgId),
    refetchInterval: 30_000
  });
  const items = useMemo(() => {
    const unique = new Map<string, InstagramActivityItem>();
    data?.pages
      .flatMap((page) => page.data.items || [])
      .forEach((item) => unique.set(item.id, item));
    return Array.from(unique.values());
  }, [data?.pages]);

  return (
    <section className="rounded-lg bg-white shadow-xs">
      <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="font-heading text-lg font-semibold">Recent activity</h2>
        <div className="flex gap-1">
          {ACTIVITY_FILTERS.map((filter) => (
            <button
              key={filter.value || "all"}
              type="button"
              aria-pressed={type === filter.value}
              onClick={() => setType(filter.value)}
              className={cn(
                "cursor-pointer rounded-full px-3 py-1 text-sm font-medium transition",
                type === filter.value
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>
      {isLoading ? (
        <div className="space-y-3 p-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-12" />
          ))}
        </div>
      ) : isError ? (
        <div className="flex items-center gap-3 p-4 text-sm text-destructive">
          Activity couldn&apos;t be loaded.
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : items.length === 0 ? (
        <p className="p-6 text-center text-sm text-muted-foreground">
          Nothing yet. Replies to comments and DMs show up here.
        </p>
      ) : (
        <>
          <ul className="divide-y">
            {items.map((item) => (
              <ActivityRow key={item.id} item={item} />
            ))}
          </ul>
          {hasNextPage && (
            <div className="border-t p-3 text-center">
              <Button
                variant="ghost"
                size="sm"
                disabled={isFetchingNextPage}
                onClick={() => fetchNextPage()}
              >
                {isFetchingNextPage && (
                  <Loader2 className="size-4 animate-spin" />
                )}
                Show more
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** Instagram Home: is it working, what's on, and what it did. */
export function InstagramHome({
  instagram,
  onReconnect,
  onCheckAgain,
  isChecking,
  onOpenTab,
  connectWarnings = [],
  onDismissWarnings
}: {
  instagram?: InstagramConfig;
  onReconnect: () => void;
  onCheckAgain: () => void;
  isChecking: boolean;
  onOpenTab: (tab: InstagramTab) => void;
  /** What the server warned about when connecting, said once each. */
  connectWarnings?: string[];
  onDismissWarnings?: () => void;
}) {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const { data, isLoading } = useQuery({
    queryKey: ["instagram-overview", orgId],
    queryFn: getInstagramOverview,
    enabled: Boolean(orgId),
    refetchInterval: 60_000
  });
  const overview = data?.data.overview;
  const health = overview?.health || instagramHealthOf(instagram);
  const healthText = overview?.healthText ?? instagram?.healthText ?? null;
  const lastEventAt = overview?.lastEventAt ?? instagram?.lastEventAt ?? null;
  const healthLabel = HEALTH_LABELS[health];
  const followers = instagram?.followersCount;
  const posts = instagram?.mediaCount;

  return (
    <div className="space-y-4">
      <section className="rounded-lg bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-pink-500 to-orange-400 text-white">
              <ImageWithFallback
                src={instagram?.profilePictureUrl}
                alt={instagram?.username || "Instagram profile"}
                className="size-full object-cover"
                fallback={<Instagram className="size-7" />}
              />
            </div>
            <div className="min-w-0">
              <p className="truncate font-heading text-xl font-semibold">
                {instagram?.name || instagram?.username || "Instagram"}
              </p>
              <p className="truncate text-sm text-muted-foreground">
                {[
                  instagram?.username && `@${instagram.username}`,
                  typeof followers === "number" &&
                    countWord(followers, "follower", "followers"),
                  typeof posts === "number" && countWord(posts, "post", "posts")
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          </div>
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <span
              className={cn(
                "rounded-full px-2.5 py-1 text-xs font-medium",
                healthLabel.className
              )}
            >
              {healthLabel.label}
            </span>
            <span className="text-xs text-muted-foreground">
              {lastEventAt
                ? `Last activity ${formatWhen(lastEventAt)}`
                : "No activity from Instagram yet"}
            </span>
            {health === "working" && (
              <button
                type="button"
                className="cursor-pointer text-xs font-medium text-primary hover:underline disabled:cursor-default disabled:opacity-60"
                disabled={isChecking}
                onClick={onCheckAgain}
              >
                {isChecking ? "Checking…" : "Check connection"}
              </button>
            )}
          </div>
        </div>
        {health !== "working" && (healthText || health !== "not_connected") && (
          <div
            className={cn(
              "mt-4 flex flex-col gap-3 rounded-lg p-3 text-sm sm:flex-row sm:items-center sm:justify-between",
              health === "needs_reconnect"
                ? "bg-red-50 text-red-900"
                : "bg-amber-50 text-amber-900"
            )}
          >
            <p>
              {healthText ||
                "Something isn't right with this Instagram connection."}
            </p>
            <div className="flex shrink-0 gap-2">
              {health === "needs_reconnect" && (
                <Button size="sm" onClick={onReconnect}>
                  Reconnect Instagram
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                disabled={isChecking}
                onClick={onCheckAgain}
              >
                {isChecking ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <RefreshCcw className="size-4" />
                )}
                Check again
              </Button>
            </div>
          </div>
        )}
        {connectWarnings.length > 0 && (
          <div className="mt-4 space-y-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            <ul className="list-disc space-y-1 pl-5">
              {connectWarnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
            {onDismissWarnings && (
              <button
                type="button"
                className="cursor-pointer font-medium underline"
                onClick={onDismissWarnings}
              >
                Got it
              </button>
            )}
          </div>
        )}
      </section>

      <InstagramStartSteps />

      {isLoading || !overview ? (
        <div className="grid gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-36 rounded-lg" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          <HomeCard
            icon={MessageSquareText}
            title="Comment replies"
            isOn={overview.comments.rulesOn > 0}
            line={
              overview.comments.rulesOn > 0
                ? `${formatCount(overview.comments.rulesOn)} on · ${countWord(overview.comments.repliesThisWeek, "reply", "replies")} this week`
                : "None on. Reply to comments with a public reply and a private message."
            }
            warning={
              overview.comments.failedThisWeek
                ? `${countWord(overview.comments.failedThisWeek, "reply", "replies")} didn't go out this week.`
                : undefined
            }
            action="Open comment replies"
            onAction={() => onOpenTab("comments")}
          />
          <HomeCard
            icon={Bot}
            title="DM flows"
            isOn={overview.dms.on}
            line={
              overview.dms.on
                ? `${overview.dms.flowName || "Your flow"} · answered ${countWord(overview.dms.chatsAnsweredThisWeek, "chat", "chats")} this week`
                : overview.dms.flowName
                  ? `${overview.dms.flowName} is chosen, but Instagram DMs are off.`
                  : "No flow is switched on. Every DM goes to your team."
            }
            action="Open DMs"
            onAction={() => onOpenTab("dms")}
          />
          <HomeCard
            icon={Sparkles}
            title="AI replies"
            isOn={overview.ai.on}
            line={
              overview.ai.on
                ? `${countWord(overview.ai.repliesThisWeek, "reply", "replies")} this week, for DMs your flow doesn't cover`
                : "Off. Turn on to answer DMs your flow doesn't cover."
            }
            action="Open settings"
            onAction={() => onOpenTab("settings")}
          />
        </div>
      )}

      <RecentActivity />

      {instagram?.username && (
        <p className="text-center text-xs text-muted-foreground">
          <a
            href={`https://www.instagram.com/${instagram.username}/`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 hover:text-foreground"
          >
            Open @{instagram.username} on Instagram
            <ExternalLink className="size-3" />
          </a>
        </p>
      )}
    </div>
  );
}
