import {
  useInfiniteQuery,
  useMutation,
  useQueryClient
} from "@tanstack/react-query";
import { Loader2, MessageSquareText, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import {
  deleteInstagramCommentRule,
  disableInstagramCommentRule,
  enableInstagramCommentRule,
  getInstagramCommentRules
} from "@/client-api/functions/instagram";
import type { InstagramCommentRule } from "@/client-api/types/instagram.type";
import { CommentRuleDialog } from "@/components/instagram/CommentRuleDialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CardGridLoadingSkeleton } from "@/components/ui/loading-skeletons";
import { Switch } from "@/components/ui/switch";
import { describeCommentRule, repliesToEveryComment } from "@/lib/commentRules";
import { ruleStatsLine } from "@/lib/instagram";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

const PAGE_SIZE = 30;

const errorText = (error: unknown) =>
  (error as { response?: { data?: { message?: string } } }).response?.data
    ?.message || "That didn't work. Please try again.";

/** The Comments tab: every comment reply, with this week's numbers. */
export function CommentRulesTab({
  username,
  dmAssistantHref
}: {
  username?: string | null;
  dmAssistantHref: string;
}) {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const queryClient = useQueryClient();
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const [editing, setEditing] = useState<InstagramCommentRule | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState<InstagramCommentRule | null>(null);

  const { data, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage } =
    useInfiniteQuery({
      queryKey: ["instagram-comment-rules", orgId],
      queryFn: ({ pageParam }) =>
        getInstagramCommentRules({ page: pageParam, limit: PAGE_SIZE }),
      initialPageParam: 1,
      getNextPageParam: (lastPage) => {
        const pagination = lastPage.data.pagination;
        return pagination.page < pagination.pages
          ? pagination.page + 1
          : undefined;
      },
      enabled: Boolean(orgId)
    });
  const rules = useMemo(() => {
    const unique = new Map<string, InstagramCommentRule>();
    data?.pages
      .flatMap((page) => page.data.rules || [])
      .forEach((rule) => unique.set(rule._id, rule));
    return Array.from(unique.values());
  }, [data?.pages]);

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || !hasNextPage) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !isFetchingNextPage) fetchNextPage();
      },
      { rootMargin: "200px 0px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["instagram-comment-rules"] });
    queryClient.invalidateQueries({ queryKey: ["instagram-overview"] });
  };

  const status = useMutation({
    mutationFn: ({
      ruleId,
      action
    }: {
      ruleId: string;
      action: "enable" | "disable" | "delete";
    }) =>
      action === "enable"
        ? enableInstagramCommentRule(ruleId)
        : action === "disable"
          ? disableInstagramCommentRule(ruleId)
          : deleteInstagramCommentRule(ruleId),
    meta: { showToast: false },
    onSuccess: (_response, variables) => {
      if (variables.action === "delete") {
        setDeleting(null);
        toast.success("Comment reply deleted.");
      }
      refresh();
    },
    onError: (error) => toast.error(errorText(error))
  });

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-col gap-4 rounded-xl bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-heading text-2xl font-semibold">
              Comment replies
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Reply to comments on your posts, publicly and by private message.
              Each one has its own on/off.
            </p>
          </div>
          <Button onClick={openNew}>
            <Plus className="size-4" />
            New comment reply
          </Button>
        </div>

        {isLoading ? (
          <CardGridLoadingSkeleton
            count={3}
            className="lg:grid-cols-2 xl:grid-cols-3"
          />
        ) : rules.length ? (
          <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
            {rules.map((rule) => {
              const isOn = rule.status === "enabled";
              const stats = ruleStatsLine(rule.stats);
              return (
                <div
                  key={rule._id}
                  className="flex flex-col gap-3 rounded-xl border bg-white p-5 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate font-heading text-lg font-semibold">
                        {rule.name}
                      </h3>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {describeCommentRule(rule)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <Switch
                        checked={isOn}
                        disabled={
                          status.isPending &&
                          status.variables?.ruleId === rule._id
                        }
                        onCheckedChange={(checked) =>
                          status.mutate({
                            ruleId: rule._id,
                            action: checked ? "enable" : "disable"
                          })
                        }
                        aria-label={`${isOn ? "Pause" : "Switch on"} ${rule.name}`}
                      />
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {isOn ? "On" : "Off"}
                      </span>
                    </div>
                  </div>
                  {(rule.keywords.length > 0 ||
                    repliesToEveryComment(rule)) && (
                    <div className="flex flex-wrap gap-1.5">
                      {rule.keywords.map((keyword) => (
                        <Badge key={keyword} variant="secondary">
                          {keyword}
                        </Badge>
                      ))}
                      {repliesToEveryComment(rule) && (
                        <span className="rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-900">
                          No words, so it answers any comment.
                        </span>
                      )}
                    </div>
                  )}
                  {stats && (
                    <p
                      className={cn(
                        "text-xs",
                        rule.stats?.failedThisWeek
                          ? "text-red-800"
                          : "text-muted-foreground"
                      )}
                    >
                      {stats}
                    </p>
                  )}
                  <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditing(rule);
                        setDialogOpen(true);
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => setDeleting(rule)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed bg-white p-12 text-center">
            <MessageSquareText className="mx-auto size-9 text-primary" />
            <p className="mt-3 font-medium">No comment replies yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              For example: when someone comments “price”, reply under it and
              send them the price in a private message.
            </p>
            <Button className="mt-4" onClick={openNew}>
              <Plus className="size-4" />
              New comment reply
            </Button>
          </div>
        )}
        <div ref={loadMoreRef} className="h-px" />
        {isFetchingNextPage && (
          <CardGridLoadingSkeleton
            count={3}
            className="lg:grid-cols-2 xl:grid-cols-3"
          />
        )}
      </div>

      <CommentRuleDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        rule={editing}
        rules={rules}
        username={username}
        dmAssistantHref={dmAssistantHref}
      />

      <AlertDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open && !status.isPending) setDeleting(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this comment reply?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting ? `“${deleting.name}”` : "It"} stops replying to
              comments and is removed from this list.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={status.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={status.isPending || !deleting}
              onClick={(event) => {
                event.preventDefault();
                if (deleting) {
                  status.mutate({ ruleId: deleting._id, action: "delete" });
                }
              }}
            >
              {status.isPending && <Loader2 className="size-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
