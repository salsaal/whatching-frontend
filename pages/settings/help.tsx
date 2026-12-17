"use client";

import {
  ChangeEvent,
  FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { useInfiniteQuery, useMutation } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { ImageIcon, LifeBuoy, Send, X } from "lucide-react";
import { toast } from "sonner";

import {
  createSupportRequest,
  getSupportRequests
} from "@/client-api/functions/organizations";
import {
  SupportRequest,
  SupportRequestCategory,
  SupportRequestStatus,
  SupportRequestPriority
} from "@/client-api/types/organizations.type";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/displayFormat";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { SettingsBackLink } from "@/components/settings/SettingsBackLink";
import {
  supportRepliesLine,
  SupportRequestThread
} from "@/components/settings/SupportRequestThread";
import { ImageWithFallback } from "@/components/shared/ImageWithFallback";
import AppLayout from "@/layouts/AppLayout";
import { useOrganizationStore } from "@/stores/organizationStore";

const categories: Array<{ value: SupportRequestCategory; label: string }> = [
  { value: "technical", label: "Something isn't working" },
  { value: "integration", label: "Connecting WhatsApp, Instagram or a store" },
  { value: "billing", label: "Billing and payments" },
  { value: "contact_sync", label: "Importing or updating contacts" },
  { value: "plan_limit", label: "I've reached a plan limit" },
  { value: "data_recovery", label: "Getting back deleted data" },
  { value: "other", label: "Something else" }
];
const statusLabels: Record<SupportRequestStatus, string> = {
  open: "Sent",
  in_review: "We're looking into it",
  resolved: "Resolved",
  archived: "Closed"
};
// Customers describe the impact; the team reads it as a priority. Asking
// "how urgent?" gets "Urgent" from almost everyone.
const impactOptions: Array<{ value: SupportRequestPriority; label: string }> = [
  { value: "low", label: "It's a question or a small issue" },
  { value: "normal", label: "Something's wrong, but I can work around it" },
  { value: "high", label: "My customers are affected" },
  { value: "urgent", label: "Nothing is sending or receiving" }
];
const allowedSupportImageTypes = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png"
]);

export default function HelpPage() {
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeOrganization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const [category, setCategory] = useState<SupportRequestCategory>("technical");
  const [openRequestId, setOpenRequestId] = useState<string | null>(null);
  const [priority, setPriority] = useState<SupportRequestPriority>("normal");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [images, setImages] = useState<File[]>([]);

  const {
    data,
    isLoading,
    isError,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch
  } = useInfiniteQuery({
    queryKey: ["support-requests", activeOrganization?._id],
    queryFn: ({ pageParam }) =>
      getSupportRequests({ page: pageParam, limit: 10 }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const currentPage = lastPage.pagination.page;
      return currentPage < lastPage.pagination.totalPages
        ? currentPage + 1
        : undefined;
    },
    enabled: Boolean(activeOrganization?._id)
  });

  const { mutate: submitTicket, isPending } = useMutation({
    mutationFn: createSupportRequest,
    meta: { showToast: false },
    onSuccess: async (response) => {
      toast.success(response.message || "Support request created.");
      setSubject("");
      setMessage("");
      setPriority("normal");
      setImages([]);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await refetch();
    },
    onError: (error: AxiosError<{ message?: string }>) => {
      toast.error(
        error.response?.data?.message || "Couldn't submit the support request."
      );
    }
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (subject.trim().length < 3 || message.trim().length < 10) {
      toast.error("Add a subject and at least 10 characters of detail.");
      return;
    }
    submitTicket({
      category,
      priority,
      subject: subject.trim(),
      message: message.trim(),
      images,
      context: { page: window.location.pathname }
    });
  };
  const handleImages = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    const invalid = files.find(
      (file) => !allowedSupportImageTypes.has(file.type)
    );
    if (invalid) {
      toast.error("Support attachments must be PNG or JPG images.");
      event.target.value = "";
      return;
    }
    setImages((current) => [...current, ...files].slice(0, 5));
    event.target.value = "";
  };

  const requests = useMemo(() => {
    const uniqueRequests = new Map<string, SupportRequest>();
    data?.pages
      .flatMap((page) => page.data?.supportRequests || [])
      .forEach((request) => uniqueRequests.set(request._id, request));
    return Array.from(uniqueRequests.values());
  }, [data?.pages]);

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || !hasNextPage) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !isFetchingNextPage) {
          fetchNextPage();
        }
      },
      { rootMargin: "160px 0px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  return (
    <AppLayout>
      <div className="mx-auto max-w-6xl space-y-6">
        <SettingsBackLink />
        <section className="flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-sm bg-primary/10 text-primary">
            <LifeBuoy className="size-5" />
          </div>
          <div>
            <p className="text-sm font-medium text-primary">Settings</p>
            <h1 className="font-heading text-3xl font-semibold">
              Help & support
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Send a support request and track its status.
            </p>
          </div>
        </section>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_420px]">
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-lg bg-white p-5 shadow-xs"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="support-category">Category</Label>
                <Select
                  value={category}
                  onValueChange={(value) =>
                    setCategory(value as SupportRequestCategory)
                  }
                >
                  <SelectTrigger id="support-category" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="support-priority">
                  How is this affecting you?
                </Label>
                <Select
                  value={priority}
                  onValueChange={(value) =>
                    setPriority(value as SupportRequestPriority)
                  }
                >
                  <SelectTrigger id="support-priority" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {impactOptions.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="support-subject">Subject</Label>
              <Input
                id="support-subject"
                maxLength={120}
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                placeholder="What do you need help with?"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="support-message">Details</Label>
              <Textarea
                id="support-message"
                className="min-h-44"
                maxLength={5000}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Describe what happened and what you expected."
              />
            </div>
            <div className="space-y-3 rounded-md border bg-muted/20 p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <Label>Images</Label>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Attach up to 5 PNG or JPG screenshots.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={images.length >= 5 || isPending}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImageIcon className="size-4" />
                  Add image
                </Button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg"
                multiple
                className="hidden"
                onChange={handleImages}
              />
              {images.length > 0 && (
                <div className="grid gap-2 sm:grid-cols-2">
                  {images.map((image, index) => (
                    <div
                      key={`${image.name}-${index}`}
                      className="flex min-w-0 items-center justify-between gap-2 rounded-sm bg-white px-3 py-2 text-sm"
                    >
                      <span className="truncate">{image.name}</span>
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() =>
                          setImages((current) =>
                            current.filter(
                              (_, itemIndex) => itemIndex !== index
                            )
                          )
                        }
                      >
                        <X className="size-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <Button type="submit" isLoading={isPending}>
              <Send className="size-4" />
              Submit ticket
            </Button>
          </form>

          <section className="rounded-lg bg-white p-5 shadow-xs">
            <h2 className="font-heading text-lg font-semibold">
              Recent tickets
            </h2>
            <div className="mt-4 space-y-3">
              {isLoading ? (
                Array.from({ length: 3 }).map((_, index) => (
                  <Skeleton key={index} className="h-20" />
                ))
              ) : isError && !requests.length ? (
                <div className="rounded-md border border-destructive/30 bg-destructive/5 p-6 text-center">
                  <p className="text-sm font-medium">
                    We couldn&apos;t load your requests.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="mt-3"
                    onClick={() => refetch()}
                  >
                    Try again
                  </Button>
                </div>
              ) : requests.length ? (
                requests.map((request) => (
                  <div key={request._id} className="rounded-md border p-3">
                    <button
                      type="button"
                      className="block w-full cursor-pointer text-left"
                      onClick={() => setOpenRequestId(request._id)}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="line-clamp-2 text-sm font-medium">
                          {request.subject}
                        </p>
                        <Badge variant="outline" className="shrink-0">
                          {statusLabels[request.status] ||
                            request.status.replace("_", " ")}
                        </Badge>
                      </div>
                      <p className="mt-2 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                        <span>{formatDateTime(request.createdAt)}</span>
                        <span>· {supportRepliesLine(request)}</span>
                      </p>
                      {request.lastReplyFrom === "support" && (
                        <p className="mt-1 text-xs font-medium text-primary">
                          Support replied. Open to read it.
                        </p>
                      )}
                    </button>
                    {!!request.images?.length && (
                      <div className="mt-3 flex gap-2 overflow-x-auto">
                        {request.images.map((image) => (
                          <a
                            key={image.url}
                            href={image.url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-sm border bg-muted"
                            title={image.name}
                          >
                            <ImageWithFallback
                              src={image.url}
                              alt={image.name || "Attachment"}
                              className="h-full w-full object-cover"
                            />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                  No support requests yet.
                </p>
              )}
              <SupportRequestThread
                request={
                  requests.find((request) => request._id === openRequestId) ||
                  null
                }
                onOpenChange={(open) => !open && setOpenRequestId(null)}
              />
              <div ref={loadMoreRef} className="h-px" />
              {isFetchingNextPage && <Skeleton className="h-20" />}
              {!hasNextPage && requests.length > 0 && (
                <p className="text-center text-xs text-muted-foreground">
                  That&apos;s all your requests.
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    </AppLayout>
  );
}
