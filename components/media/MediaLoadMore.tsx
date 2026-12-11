import { Button } from "@/components/ui/button";

/**
 * "Showing 100 of 240 files · Load more" under the Media library and the
 * picker. Nothing when every file is loaded.
 */
export function MediaLoadMore({
  loaded,
  total,
  hasNextPage,
  isFetchingNextPage,
  isFetchNextPageError,
  onLoadMore
}: {
  loaded: number;
  total: number;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError?: boolean;
  onLoadMore: () => void;
}) {
  if (!hasNextPage) return null;

  return (
    <div className="flex flex-col items-center gap-2 py-2 text-sm text-muted-foreground sm:flex-row sm:justify-center sm:gap-3">
      <span>
        Showing {loaded} of {total} files
      </span>
      {isFetchNextPageError && (
        <span className="text-destructive">Couldn&apos;t load more files.</span>
      )}
      <Button
        type="button"
        variant="outline"
        size="sm"
        isLoading={isFetchingNextPage}
        disabled={isFetchingNextPage}
        onClick={onLoadMore}
      >
        {isFetchNextPageError ? "Try again" : "Load more"}
      </Button>
    </div>
  );
}
