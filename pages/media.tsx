"use client";

import {
  FileText,
  ImageIcon,
  Loader2,
  Trash2,
  Upload,
  Video
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { toast } from "sonner";

import {
  bulkDeleteMedia,
  MEDIA_UPLOAD_BATCH_SIZE,
  uploadMedia
} from "@/client-api/functions/media";
import { MediaAsset, MediaFileType } from "@/client-api/types/media.type";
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
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/shared/EmptyState";
import { QueryErrorState } from "@/components/shared/QueryErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import AppLayout from "@/layouts/AppLayout";
import { describePermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { LockedButton, PermissionGate } from "@/components/common/NoAccess";
import { formatDate } from "@/lib/displayFormat";
import { uploadAccept, uploadProblem } from "@/lib/mediaUpload";
import { MediaLoadMore } from "@/components/media/MediaLoadMore";
import { useMediaLibrary } from "@/components/media/useMediaLibrary";

const mediaTabs: Array<{
  value: MediaFileType;
  label: string;
  icon: React.ElementType;
}> = [
  { value: "image", label: "Images", icon: ImageIcon },
  { value: "video", label: "Videos", icon: Video },
  { value: "document", label: "Documents", icon: FileText }
];

const formatFileSize = (bytes: number) => {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), 3);
  return `${(bytes / 1024 ** index).toFixed(index ? 1 : 0)} ${units[index]}`;
};

// What the file is, so it's checked by the same rules as a media slot
// (lib/mediaUpload): 15 MB, JPG/PNG images, MP4/3GP videos.
const getUploadFileType = (file: File): MediaFileType => {
  const name = file.name.toLowerCase();
  if (
    file.type.startsWith("image/") ||
    /\.(jpe?g|png|webp|svg|gif|heic|bmp)$/.test(name)
  ) {
    return "image";
  }
  if (
    file.type.startsWith("video/") ||
    /\.(mp4|3gp|mov|avi|mkv|webm|m4v)$/.test(name)
  ) {
    return "video";
  }
  return "document";
};

const libraryAccept = (["image", "video", "document"] as const)
  .map((kind) => uploadAccept(kind))
  .join(",");

const uploadErrorMessage = (error: unknown) =>
  (error as AxiosError<{ message?: string }>)?.response?.data?.message || "";

interface UploadSummary {
  added: number;
  failed: number;
  total: number;
  /** The server's own words, when everything went in one request. */
  message?: string;
}

/**
 * The server takes 10 files a request, so a bigger pick goes in batches of
 * 10, one after another. Throws only when nothing was added.
 */
const uploadInBatches = async (files: File[]): Promise<UploadSummary> => {
  let added = 0;
  let failed = 0;
  let message: string | undefined;
  let firstError: unknown = null;
  const batches = Math.ceil(files.length / MEDIA_UPLOAD_BATCH_SIZE);

  for (let index = 0; index < files.length; index += MEDIA_UPLOAD_BATCH_SIZE) {
    const batch = files.slice(index, index + MEDIA_UPLOAD_BATCH_SIZE);
    try {
      const response = await uploadMedia(batch);
      const ok = response.data.uploadedCount ?? response.data.media.length;
      added += ok;
      failed += response.data.failedCount ?? Math.max(batch.length - ok, 0);
      if (batches === 1) message = response.message;
    } catch (error) {
      failed += batch.length;
      firstError ??= error;
    }
  }

  if (!added && firstError) throw firstError;
  return { added, failed, total: files.length, message };
};

const plural = (count: number) => `${count} ${count === 1 ? "file" : "files"}`;

function MediaPageContent() {
  const { can, permissionSchema } = useCurrentMembership();
  const canManageMedia = can("media:manage");
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<MediaFileType>("image");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [uploadError, setUploadError] = useState("");

  const {
    media,
    total,
    isLoading,
    isError,
    refetch,
    isRefetching,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
    isFetchNextPageError
  } = useMediaLibrary({ refetchOnMount: "always" });

  const refreshLibrary = () =>
    queryClient.invalidateQueries({ queryKey: ["media"] });
  const activeTabLabel =
    mediaTabs.find((tab) => tab.value === activeTab)?.label || "Files";
  const visibleMedia = useMemo(
    () => media.filter((item) => item.fileType === activeTab),
    [activeTab, media]
  );
  const selectedVisibleIds = useMemo(
    () =>
      visibleMedia
        .filter((item) => selectedIds.includes(item._id))
        .map((item) => item._id),
    [selectedIds, visibleMedia]
  );

  const { mutate: uploadFiles, isPending: isUploading } = useMutation({
    mutationFn: uploadInBatches,
    meta: { showToast: false },
    onSuccess: ({ added, failed, total: picked, message }) => {
      setSelectedIds([]);
      setUploadError("");
      refreshLibrary();
      const text =
        message ||
        (failed
          ? `${added} of ${picked} files added. ${failed} couldn't be added.`
          : `${plural(added)} added.`);
      if (failed) toast.warning(text);
      else toast.success(text);
    },
    onError: (error) => {
      refreshLibrary();
      toast.error(
        uploadErrorMessage(error) ||
          "Upload failed. Check the file and try again."
      );
    }
  });

  const { mutate: deleteSelected, isPending: isDeleting } = useMutation({
    mutationFn: bulkDeleteMedia,
    meta: { showToast: false },
    onSuccess: (_response, mediaIds) => {
      setSelectedIds([]);
      setIsDeleteOpen(false);
      refreshLibrary();
      toast.success(`${plural(mediaIds.length)} deleted.`);
    },
    onError: (error) => {
      toast.error(
        uploadErrorMessage(error) || "Couldn't delete the selected files."
      );
    }
  });

  const toggleSelection = (mediaId: string) => {
    setSelectedIds((current) =>
      current.includes(mediaId)
        ? current.filter((item) => item !== mediaId)
        : [...current, mediaId]
    );
  };

  const toggleAllVisible = () => {
    if (selectedVisibleIds.length === visibleMedia.length) {
      setSelectedIds((current) =>
        current.filter((item) => !selectedVisibleIds.includes(item))
      );
      return;
    }

    setSelectedIds((current) =>
      Array.from(new Set([...current, ...visibleMedia.map((item) => item._id)]))
    );
  };

  const handleUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";

    for (const file of files) {
      const problem = uploadProblem(file, getUploadFileType(file));
      if (problem) {
        setUploadError(`${file.name}: ${problem}`);
        return;
      }
    }

    setUploadError("");
    if (files.length) uploadFiles(files);
  };

  const renderPreview = (item: MediaAsset) => {
    if (item.fileType === "image") {
      return (
        <img
          src={item.cloudinaryUrl}
          alt={item.name}
          className="h-full w-full object-contain"
        />
      );
    }

    if (item.fileType === "video") {
      return (
        <video
          src={item.cloudinaryUrl}
          className="h-full w-full object-contain"
          muted
          controls
        />
      );
    }

    return (
      <div className="flex h-full items-center justify-center bg-muted">
        <FileText className="size-10 text-primary" />
      </div>
    );
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-7xl space-y-6">
        <section className="flex flex-col gap-4 rounded-lg bg-white p-5 shadow-xs lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-sm font-medium text-primary">Media</p>
            <h1 className="mt-1 font-heading text-3xl font-semibold">
              Media library
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Upload and manage reusable WhatsApp images, videos, and documents.
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Files in chats are kept for 15 days and messages for 180 days.
              Save anything you need to keep to your Media library.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            {selectedIds.length > 0 && canManageMedia && (
              <Button
                variant="outline"
                className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => setIsDeleteOpen(true)}
              >
                <Trash2 className="size-4" />
                Delete selected
              </Button>
            )}
            {canManageMedia ? (
              <Button
                onClick={() => fileInputRef.current?.click()}
                isLoading={isUploading}
              >
                <Upload className="size-4" />
                Upload media
              </Button>
            ) : (
              <LockedButton
                reason={`You need ${describePermission(
                  "media:manage",
                  permissionSchema
                )} access`}
              >
                <Upload className="size-4" />
                Upload media
              </LockedButton>
            )}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={libraryAccept}
              className="hidden"
              onChange={handleUpload}
            />
          </div>
        </section>

        <section className="rounded-lg bg-white p-4 shadow-xs">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {mediaTabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.value;
                const count = media.filter(
                  (item) => item.fileType === tab.value
                ).length;

                return (
                  <button
                    key={tab.value}
                    onClick={() => {
                      // Selection is scoped to what's visible -- carrying
                      // it across tabs let "Delete selected" silently
                      // delete items the user could no longer see.
                      setActiveTab(tab.value);
                      setSelectedIds([]);
                    }}
                    className={cn(
                      "inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-sm px-3 text-sm font-medium text-muted-foreground transition hover:-translate-y-0.5 hover:bg-accent hover:text-accent-foreground",
                      active && "bg-primary/10 text-primary shadow-xs"
                    )}
                  >
                    <Icon className="size-4" />
                    {tab.label}
                    <span className="text-xs text-muted-foreground">
                      {/* Only what's loaded so far; "+" while there's more. */}
                      {count}
                      {hasNextPage ? "+" : ""}
                    </span>
                  </button>
                );
              })}
            </div>

            {canManageMedia && (
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <Checkbox
                  checked={
                    visibleMedia.length > 0 &&
                    selectedVisibleIds.length === visibleMedia.length
                  }
                  disabled={!visibleMedia.length}
                  onCheckedChange={toggleAllVisible}
                />
                Select all
              </label>
            )}
          </div>
          {uploadError && (
            <p className="mt-3 text-sm text-destructive">{uploadError}</p>
          )}
        </section>

        {isLoading ? (
          <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <Skeleton key={index} className="aspect-square rounded-lg" />
            ))}
          </section>
        ) : isError && !media.length ? (
          // Only when nothing loaded; a failed "Load more" shows by its button.
          <section className="space-y-3 rounded-lg bg-white p-4 shadow-xs">
            <QueryErrorState message="Your media couldn't be loaded." />
            <Button
              variant="outline"
              size="sm"
              isLoading={isRefetching}
              onClick={() => refetch()}
            >
              Try again
            </Button>
          </section>
        ) : visibleMedia.length ? (
          <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
            {visibleMedia.map((item) => {
              const selected = selectedIds.includes(item._id);

              return (
                <article
                  key={item._id}
                  className={cn(
                    "overflow-hidden rounded-lg bg-white shadow-xs ring-1 ring-transparent transition",
                    selected && "ring-primary"
                  )}
                >
                  <div className="relative aspect-square overflow-hidden bg-muted">
                    {renderPreview(item)}
                    {canManageMedia && (
                      <div className="absolute top-2 left-2 rounded-sm bg-white/95 p-1 shadow-xs sm:top-3 sm:left-3">
                        <Checkbox
                          checked={selected}
                          aria-label={`Select ${item.name}`}
                          onCheckedChange={() => toggleSelection(item._id)}
                        />
                      </div>
                    )}
                  </div>
                  <div className="space-y-1.5 p-3 sm:space-y-2 sm:p-4">
                    <div className="flex items-start justify-between gap-2 sm:gap-3">
                      <p
                        className="min-w-0 truncate text-sm font-medium sm:text-base"
                        title={item.name}
                      >
                        {item.name}
                      </p>
                      <a
                        href={item.cloudinaryUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="shrink-0 text-sm font-medium text-primary"
                      >
                        Open
                      </a>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs text-muted-foreground">
                      <span>{formatFileSize(item.fileSize)}</span>
                      <span>{formatDate(item.createdAt)}</span>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        ) : (
          <section className="rounded-lg bg-white shadow-xs">
            <EmptyState
              icon={ImageIcon}
              title={`No ${activeTabLabel.toLowerCase()} yet`}
              description={
                hasNextPage
                  ? "None in the files loaded so far. Load more to see the rest."
                  : "Upload files to build this workspace's media library."
              }
            />
          </section>
        )}

        {!isLoading && media.length > 0 && (
          <MediaLoadMore
            loaded={media.length}
            total={total}
            hasNextPage={hasNextPage}
            isFetchingNextPage={isFetchingNextPage}
            isFetchNextPageError={isFetchNextPageError}
            onLoadMore={() => fetchNextPage()}
          />
        )}
      </div>

      <AlertDialog
        open={isDeleteOpen}
        onOpenChange={(open) => {
          if (!isDeleting) setIsDeleteOpen(open);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete selected files?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove {plural(selectedIds.length)} from the library.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                // Stays open until the delete is done; closed on success.
                event.preventDefault();
                deleteSelected(selectedIds);
              }}
              disabled={isDeleting}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {isDeleting ? <Loader2 className="size-4 animate-spin" /> : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}

export default function MediaPage() {
  return (
    <PermissionGate permission="media:view" feature="Media">
      <MediaPageContent />
    </PermissionGate>
  );
}
