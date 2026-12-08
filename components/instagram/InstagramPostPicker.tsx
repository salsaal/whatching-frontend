import {
  useInfiniteQuery,
  useMutation,
  useQueryClient
} from "@tanstack/react-query";
import { Check, Loader2, RefreshCcw, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import {
  getInstagramMedia,
  syncInstagramMedia
} from "@/client-api/functions/instagram";
import type { InstagramMedia } from "@/client-api/types/instagram.type";
import { InstagramMediaThumb } from "@/components/instagram/InstagramMediaThumb";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CardGridLoadingSkeleton } from "@/components/ui/loading-skeletons";
import { formatCount } from "@/lib/displayFormat";
import { MEDIA_NOT_ELIGIBLE_TEXT, mediaTypeLabel } from "@/lib/instagram";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

const PAGE_SIZE = 36;

/** Brings in the newest posts; again with `after` for older ones. */
export function useInstagramPostSync() {
  const queryClient = useQueryClient();
  // Instagram's cursor for older posts, when it said there are more.
  const [olderAfter, setOlderAfter] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: (after?: string) =>
      syncInstagramMedia({ limit: 50, ...(after ? { after } : {}) }),
    meta: { showToast: false },
    onSuccess: (response) => {
      const count = response.data.synced || 0;
      const after = response.data.paging?.cursors?.after;
      setOlderAfter(response.data.hasMore && after ? after : null);
      toast.success(
        count
          ? `Got ${formatCount(count)} post${count === 1 ? "" : "s"} from Instagram.`
          : "Your posts are up to date."
      );
      queryClient.invalidateQueries({ queryKey: ["instagram-media"] });
    },
    onError: (error) =>
      toast.error(
        (error as { response?: { data?: { message?: string } } }).response?.data
          ?.message || "Couldn't get your posts. Please try again."
      )
  });
  return {
    getLatest: () => mutation.mutate(undefined),
    getOlder: () => olderAfter && mutation.mutate(olderAfter),
    hasOlder: Boolean(olderAfter),
    isPending: mutation.isPending
  };
}

/** "Get latest posts", and "Get older posts" once Instagram says there are more. */
export function PostSyncButtons({
  sync
}: {
  sync: ReturnType<typeof useInstagramPostSync>;
}) {
  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={sync.getLatest}
        disabled={sync.isPending}
      >
        {sync.isPending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <RefreshCcw className="size-4" />
        )}
        Get latest posts
      </Button>
      {sync.hasOlder && (
        <Button
          type="button"
          variant="ghost"
          onClick={sync.getOlder}
          disabled={sync.isPending}
        >
          Get older posts
        </Button>
      )}
    </>
  );
}

/** Choose the posts a comment automation watches. */
export function InstagramPostPicker({
  open,
  onOpenChange,
  selected,
  onDone
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selected: string[];
  onDone: (mediaIds: string[], picked: InstagramMedia[]) => void;
}) {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const [pending, setPending] = useState<string[]>(selected);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const sync = useInstagramPostSync();

  useEffect(() => {
    if (!open) return;
    setPending(selected);
    setSearchInput("");
    setSearch("");
    // Only when it opens: `selected` is the automation's posts then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const { data, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage } =
    useInfiniteQuery({
      queryKey: ["instagram-media", orgId, "picker", search],
      queryFn: ({ pageParam }) =>
        getInstagramMedia({ page: pageParam, limit: PAGE_SIZE, search }),
      initialPageParam: 1,
      getNextPageParam: (lastPage) => {
        const pagination = lastPage.data.pagination;
        return pagination.page < pagination.pages
          ? pagination.page + 1
          : undefined;
      },
      enabled: Boolean(orgId && open)
    });
  const media = useMemo(() => {
    const unique = new Map<string, InstagramMedia>();
    data?.pages
      .flatMap((page) => page.data.media || [])
      .forEach((item) => unique.set(item._id, item));
    return Array.from(unique.values());
  }, [data?.pages]);

  useEffect(() => {
    const sentinel = open ? loadMoreRef.current : null;
    if (!sentinel || !hasNextPage) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !isFetchingNextPage) fetchNextPage();
      },
      { rootMargin: "200px 0px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage, open]);

  const toggle = (mediaId: string) =>
    setPending((current) =>
      current.includes(mediaId)
        ? current.filter((id) => id !== mediaId)
        : [...current, mediaId]
    );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-hidden sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Choose posts</DialogTitle>
          <DialogDescription>
            Pick the posts this automation watches.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search captions"
              aria-label="Search posts to choose"
            />
          </div>
          <PostSyncButtons sync={sync} />
        </div>
        <div className="max-h-[56vh] overflow-y-auto pr-1">
          {isLoading ? (
            <CardGridLoadingSkeleton
              count={8}
              className="md:grid-cols-3 lg:grid-cols-4"
            />
          ) : media.length ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
              {media.map((item) => {
                const isSelected = pending.includes(item.mediaId);
                const eligible = item.isCommentAutomationEligible !== false;
                return (
                  <button
                    key={item.mediaId}
                    type="button"
                    disabled={!eligible}
                    onClick={() => toggle(item.mediaId)}
                    aria-pressed={isSelected}
                    title={
                      eligible
                        ? isSelected
                          ? "Remove this post from the selection"
                          : "Choose this post"
                        : MEDIA_NOT_ELIGIBLE_TEXT
                    }
                    className={cn(
                      "relative overflow-hidden rounded-xl border-2 bg-white text-left transition",
                      isSelected
                        ? "border-primary ring-2 ring-primary/20"
                        : "border-transparent hover:border-primary/40",
                      !eligible && "cursor-not-allowed opacity-50"
                    )}
                  >
                    <div className="relative aspect-square bg-muted">
                      <InstagramMediaThumb item={item} />
                      <span className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-medium text-white">
                        {mediaTypeLabel(item)}
                      </span>
                    </div>
                    <div className="p-3">
                      <p className="line-clamp-2 text-sm">
                        {item.caption || "No caption"}
                      </p>
                      {!eligible && (
                        <p className="mt-1 text-xs text-amber-800">
                          {MEDIA_NOT_ELIGIBLE_TEXT}
                        </p>
                      )}
                    </div>
                    {isSelected && (
                      <span className="absolute right-2 top-2 flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md">
                        <Check className="size-4" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
              {search
                ? `No post matches “${search}”.`
                : "No posts yet. Use Get latest posts to bring them in from Instagram."}
            </div>
          )}
          <div ref={loadMoreRef} className="h-px" />
          {isFetchingNextPage && (
            <CardGridLoadingSkeleton
              count={4}
              className="md:grid-cols-3 lg:grid-cols-4"
            />
          )}
        </div>
        <DialogFooter className="items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            {pending.length} chosen
          </p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              onClick={() =>
                onDone(
                  pending,
                  media.filter((item) => pending.includes(item.mediaId))
                )
              }
            >
              Done
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
