import { useInfiniteQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { getAllMedia, MEDIA_PAGE_SIZE } from "@/client-api/functions/media";
import { MediaAsset } from "@/client-api/types/media.type";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * Per workspace, so switching workspaces never shows the last one's files.
 * Starts with "media" so `invalidateQueries({ queryKey: ["media"] })`
 * (uploads, deletes) refreshes it.
 */
export const mediaLibraryKey = (orgId?: string | null) =>
  ["media", "library", orgId ?? null] as const;

/**
 * The Media library, newest first, a page of 100 at a time. `media` is every
 * file loaded so far; `total` is the server's count of all of them.
 */
export function useMediaLibrary({
  enabled = true,
  refetchOnMount
}: { enabled?: boolean; refetchOnMount?: boolean | "always" } = {}) {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);

  const query = useInfiniteQuery({
    queryKey: mediaLibraryKey(orgId),
    queryFn: ({ pageParam }) =>
      getAllMedia({ page: pageParam, limit: MEDIA_PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const pagination = lastPage.pagination;
      if (!pagination) return undefined;
      return pagination.page < pagination.totalPages
        ? pagination.page + 1
        : undefined;
    },
    enabled,
    ...(refetchOnMount !== undefined ? { refetchOnMount } : {})
  });

  const media = useMemo(() => {
    // Pages are by position, so a file added or removed between two page
    // loads can show up on both: keep the first.
    const seen = new Set<string>();
    const items: MediaAsset[] = [];
    for (const page of query.data?.pages || []) {
      for (const item of page.data.media || []) {
        if (seen.has(item._id)) continue;
        seen.add(item._id);
        items.push(item);
      }
    }
    return items;
  }, [query.data]);

  const pages = query.data?.pages;
  const lastPagination = pages?.[pages.length - 1]?.pagination;
  const total = lastPagination
    ? Math.max(lastPagination.total, media.length)
    : media.length;

  return { ...query, media, total };
}
