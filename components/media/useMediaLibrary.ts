import { useInfiniteQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { getAllMedia, MEDIA_PAGE_SIZE } from "@/client-api/functions/media";
import { MediaAsset, MediaFileType } from "@/client-api/types/media.type";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * Per workspace, so switching workspaces never shows the last one's files.
 * Starts with "media" so `invalidateQueries({ queryKey: ["media"] })`
 * (uploads, deletes) refreshes it.
 */
export const mediaLibraryKey = (
  orgId?: string | null,
  filter: { fileType?: MediaFileType; q?: string } = {}
) =>
  filter.fileType || filter.q?.trim()
    ? ([
        "media",
        "library",
        orgId ?? null,
        filter.fileType ?? null,
        filter.q?.trim() ?? ""
      ] as const)
    : (["media", "library", orgId ?? null] as const);

/** A type's count (server side): "media" first so uploads refresh it. */
export const mediaCountKey = (
  orgId: string | null | undefined,
  fileType: MediaFileType
) => ["media", "count", orgId ?? null, fileType] as const;

/**
 * The Media library, newest first, a page of 100 at a time. `media` is every
 * file loaded so far; `total` is the server's count of all of them.
 */
export function useMediaLibrary({
  enabled = true,
  refetchOnMount,
  fileType,
  q
}: {
  enabled?: boolean;
  refetchOnMount?: boolean | "always";
  /** Only this type, filtered by the server. */
  fileType?: MediaFileType;
  /** Name search, by the server. */
  q?: string;
} = {}) {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const search = q?.trim() || "";

  const query = useInfiniteQuery({
    queryKey: mediaLibraryKey(orgId, { fileType, q: search }),
    queryFn: ({ pageParam }) =>
      getAllMedia({
        page: pageParam,
        limit: MEDIA_PAGE_SIZE,
        ...(fileType ? { fileType } : {}),
        ...(search ? { q: search } : {})
      }),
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
