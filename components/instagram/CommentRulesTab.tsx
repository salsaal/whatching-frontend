import {
  useInfiniteQuery,
  useMutation,
  useQueryClient
} from "@tanstack/react-query";
import { Edit3, Loader2, MessageSquareText, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import {
  deleteInstagramCommentRule,
  disableInstagramCommentRule,
  enableInstagramCommentRule,
  getInstagramCommentRules
} from "@/client-api/functions/instagram";
import type { InstagramCommentRule } from "@/client-api/types/instagram.type";
import { FlowStatusPill } from "@/components/flows/FlowStatusPill";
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
import { commentRuleOffTitle, ruleStatsLine } from "@/lib/instagram";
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
  // Switching one off asks first; a refusal shows the server's reason.
  const [turningOff, setTurningOff] = useState<InstagramCommentRule | null>(
    null
  );
  const [refusal, setRefusal] = useState<{
    title: string;
    text: string;
  } | null>(null);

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
      if (variables.action === "disable") setTurningOff(null);
      refresh();
    },
    onError: (error, variables) => {
      setDeleting(null);
      setTurningOff(null);
      setRefusal({
        title:
          variables.action === "enable"
            ? "Couldn't switch it on"
            : variables.action === "disable"
              ? "Couldn't switch it off"
              : "Couldn't delete it",
        text: errorText(error)
      });
    }
  });

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  return (
    <div>
      <div className="space-y-5">
        {/* A plain header row, like DM flows. */}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-heading text-lg font-semibold">
              Comment replies
            </h2>
            <p className="text-sm text-muted-foreground">
              Reply under a comment and by private message. Each one has its own
              on/off.
            </p>
          </div>
          <Button className="shrink-0 cursor-pointer" onClick={openNew}>
            <Plus className="size-4" />
            <span className="hidden sm:inline">New comment reply</span>
            <span className="sm:hidden">New</span>
          </Button>
        </div>

        {isLoading ? (
          <CardGridLoadingSkeleton
            count={3}
            className="lg:grid-cols-2 xl:grid-cols-3"
          />
        ) : rules.length ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {rules.map((rule) => {
              const isOn = rule.status === "enabled";
              const stats = ruleStatsLine(rule.stats);
              return (
                <div
                  key={rule._id}
                  className="flex h-full flex-col gap-4 rounded-lg border bg-white p-5 shadow-xs transition hover:border-primary/40 hover:shadow-md"
                >
                  <div className="min-w-0">
                    <div className="flex items-start gap-2">
                      <MessageSquareText className="mt-1.5 size-4 shrink-0 text-pink-600" />
                      <h3
                        className="line-clamp-2 min-w-0 flex-1 break-words font-heading text-xl font-semibold"
                        title={rule.name}
                      >
                        {rule.name}
                      </h3>
                      <Switch
                        className="mt-1 shrink-0"
                        checked={isOn}
                        disabled={
                          status.isPending &&
                          status.variables?.ruleId === rule._id
                        }
                        onCheckedChange={(checked) =>
                          checked
                            ? status.mutate({
                                ruleId: rule._id,
                                action: "enable"
                              })
                            : setTurningOff(rule)
                        }
                        aria-label={`${isOn ? "Switch off" : "Switch on"} ${rule.name}`}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <p
                        className={cn(
                          "text-sm",
                          rule.stats?.failedThisWeek
                            ? "text-red-800"
                            : "text-muted-foreground"
                        )}
                      >
                        {stats || "No replies yet this week"}
                      </p>
                      <FlowStatusPill
                        tone={isOn ? "active" : "paused"}
                        label={isOn ? "Replying" : "Off"}
                      />
                    </div>
                  </div>
                  <div className="space-y-2 text-sm">
                    <p className="text-muted-foreground">
                      {describeCommentRule(rule)}
                    </p>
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
                  </div>
                  <div className="mt-auto flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      className="cursor-pointer"
                      onClick={() => {
                        setEditing(rule);
                        setDialogOpen(true);
                      }}
                    >
                      <Edit3 className="size-4" />
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="ml-auto cursor-pointer text-muted-foreground hover:text-destructive"
                      aria-label={`Delete ${rule.name}`}
                      title="Delete"
                      onClick={() => setDeleting(rule)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed bg-white p-12 text-center">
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
        open={Boolean(turningOff)}
        onOpenChange={(open) => {
          if (!open && !status.isPending) setTurningOff(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {commentRuleOffTitle(turningOff?.name || "")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              New comments on its posts get no reply until you switch it back
              on.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={status.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={status.isPending || !turningOff}
              onClick={(event) => {
                event.preventDefault();
                if (turningOff) {
                  status.mutate({ ruleId: turningOff._id, action: "disable" });
                }
              }}
            >
              {status.isPending && <Loader2 className="size-4 animate-spin" />}
              Switch off
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(refusal)}
        onOpenChange={(open) => !open && setRefusal(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{refusal?.title}</AlertDialogTitle>
            <AlertDialogDescription>{refusal?.text}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction>OK</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
