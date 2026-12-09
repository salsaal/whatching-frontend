import { X } from "lucide-react";
import { useEffect } from "react";

import type { MessageMediaPreview } from "@/lib/inboxMessages";

export function MediaLightbox({
  preview,
  onClose
}: {
  preview: MessageMediaPreview;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute right-4 top-4 flex size-10 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
        aria-label="Close preview"
      >
        <X className="size-5" />
      </button>
      <div
        className="flex max-h-[90vh] max-w-6xl flex-col overflow-hidden rounded-xl bg-black shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3 text-white">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium" title={preview.name}>
              {preview.name}
            </p>
            {preview.caption && (
              <p className="truncate text-xs text-white/65">
                {preview.caption}
              </p>
            )}
          </div>
          <a
            href={preview.url}
            target="_blank"
            rel="noreferrer"
            className="shrink-0 cursor-pointer rounded-full bg-white/10 px-3 py-1.5 text-xs transition hover:bg-white/20"
          >
            Open original
          </a>
        </div>
        <div className="flex min-h-0 items-center justify-center bg-black">
          {preview.type === "image" ? (
            <img
              src={preview.url}
              alt={preview.name}
              className="max-h-[80vh] max-w-full object-contain"
            />
          ) : (
            <video
              src={preview.url}
              controls
              autoPlay
              className="max-h-[80vh] max-w-full"
            />
          )}
        </div>
      </div>
    </div>
  );
}
