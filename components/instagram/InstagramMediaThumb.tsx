import { ImageIcon } from "lucide-react";

import type { InstagramMedia } from "@/client-api/types/instagram.type";
import { ImageWithFallback } from "@/components/shared/ImageWithFallback";
import { cn } from "@/lib/utils";

/**
 * A post's picture. Reels and videos come with a thumbnail picture, which
 * must be shown as an image: in a <video> it stays blank.
 */
export function InstagramMediaThumb({
  item,
  iconClassName
}: {
  item: Pick<
    InstagramMedia,
    "thumbnailUrl" | "mediaUrl" | "mediaType" | "caption"
  >;
  iconClassName?: string;
}) {
  const fallback = (
    <div className="flex h-full items-center justify-center">
      <ImageIcon
        className={cn("size-8 text-muted-foreground", iconClassName)}
      />
    </div>
  );
  const picture =
    item.thumbnailUrl ||
    (item.mediaType !== "VIDEO" ? item.mediaUrl : undefined);
  if (picture) {
    return (
      <ImageWithFallback
        src={picture}
        alt={item.caption || "Instagram post"}
        className="h-full w-full object-cover"
        fallback={fallback}
      />
    );
  }
  if (item.mediaUrl) {
    return (
      <video
        src={item.mediaUrl}
        className="h-full w-full object-cover"
        muted
        playsInline
        preload="metadata"
      />
    );
  }
  return fallback;
}
