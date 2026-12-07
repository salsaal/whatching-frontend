"use client";

import {
  Contact as ContactIcon,
  RefreshCw,
  Download,
  Edit3,
  Instagram,
  Loader2,
  Plus,
  Search,
  Tag as TagIcon,
  Trash2,
  Upload
} from "lucide-react";
import { ElementType, useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { useRouter } from "next/router";
import { toast } from "sonner";
import { FaWhatsapp } from "react-icons/fa";

import {
  getWhatsAppPhoneNumbers,
  requestCoexistenceContactSync
} from "@/client-api/functions/organizations";
import {
  addSubscriberTags,
  bulkDeleteSubscribers,
  createTag,
  deleteTag,
  deleteSubscriber,
  getAllSubscribers,
  getTags,
  importSubscribers,
  removeSubscriberTag,
  updateSubscriber,
  updateTag
} from "@/client-api/functions/subscribers";
import { WhatsAppPhoneNumber } from "@/client-api/types/organizations.type";
import {
  Subscriber,
  SubscriberPayload
} from "@/client-api/types/subscribers.type";
import {
  CreateTagPayload,
  Tag,
  UpdateTagPayload
} from "@/client-api/types/tags.type";
import { EmptyState } from "@/components/shared/EmptyState";
import { QueryErrorState } from "@/components/shared/QueryErrorState";
import ImportSubscribersModal from "@/components/subscribers/ImportSubscribersModal";
import SubscriberModal from "@/components/subscribers/SubscriberModal";
import TagFormDialog from "@/components/subscribers/TagFormDialog";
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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import AppLayout from "@/layouts/AppLayout";
import { describePermission } from "@/lib/permissions";
import { isPhoneContactsImportOff } from "@/lib/phoneContactsImport";
import { cn } from "@/lib/utils";
import { LockedButton, PermissionGate } from "@/components/common/NoAccess";
import { broadcastListLine, contactDeleteNote } from "@/lib/contactText";
import { formatCount, formatDate } from "@/lib/displayFormat";
import {
  contactFullName,
  formatPhoneNumber,
  formatWhatsAppUsername
} from "@/lib/inbox";

type ContactChannel = "all" | "whatsapp" | "instagram";
const CONTACTS_PAGE_SIZE = 50;

type BroadcastFilter = "all" | "eligible" | "retained_only";

// "Left out" also covers contacts who unsubscribed or were excluded by hand.
const broadcastFilterOptions: Array<{ value: BroadcastFilter; label: string }> =
  [
    { value: "all", label: "All" },
    { value: "eligible", label: "Included" },
    { value: "retained_only", label: "Left out" }
  ];

const contactChannelOptions: Array<{
  value: ContactChannel;
  label: string;
  icon: ElementType;
}> = [
  { value: "all", label: "All", icon: TagIcon },
  { value: "whatsapp", label: "WhatsApp", icon: FaWhatsapp },
  { value: "instagram", label: "Instagram", icon: Instagram }
];

const getContactSyncState = (number?: WhatsAppPhoneNumber) => {
  if (!number) return undefined;
  if (number.coexistenceContactSync) return number.coexistenceContactSync;

  const status = number.coexistenceContactSyncStatus || "not_requested";
  return {
    requestId: number.coexistenceContactSyncRequestId || null,
    status,
    lastReceivedAt: number.coexistenceContactSyncLastReceivedAt || null,
    lastProcessedAt: number.coexistenceContactSyncLastProcessedAt || null,
    lastError: number.coexistenceContactSyncLastError || null,
    contactsActive: number.coexistenceContactsAdded || 0,
    contactsRemoved: number.coexistenceContactsRemoved || 0,
    contactsSkipped: number.coexistenceContactsSkipped || 0,
    recoveredContactChanges: 0,
    warning: null,
    maxAttempts: 1,
    attemptsUsed: number.coexistenceContactSyncRequestAttempts || 0,
    attemptsRemaining:
      status === "not_requested" &&
      (number.coexistenceContactSyncRequestAttempts || 0) === 0
        ? 1
        : 0
  };
};

function ContactsPageContent() {
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  // Viewing needs contacts:view (the page gate); changing contacts, tags, or
  // syncing Business App contacts each need their own grant.
  const { can, permissionSchema } = useCurrentMembership();
  const canManageContacts = can("contacts:manage");
  const canManageTags = can("tags:manage");
  const canSyncContacts = canManageContacts && can("integrations:manage");
  const lockedReason = (permission: string) =>
    `You need ${describePermission(permission, permissionSchema)} access`;
  const [query, setQuery] = useState("");
  const [channel, setChannel] = useState<ContactChannel>("all");
  const [broadcastFilter, setBroadcastFilter] =
    useState<BroadcastFilter>("all");
  const [selectedSubscriber, setSelectedSubscriber] =
    useState<Subscriber | null>(null);
  const [isSubscriberModalOpen, setIsSubscriberModalOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedTagFilters, setSelectedTagFilters] = useState<string[]>([]);
  // A link can open the list filtered by one tag (?tag=Not%20on%20WhatsApp,
  // from Analytics).
  const router = useRouter();
  const linkedTag =
    router.isReady && typeof router.query.tag === "string"
      ? router.query.tag.trim()
      : "";
  useEffect(() => {
    if (linkedTag) setSelectedTagFilters([linkedTag]);
  }, [linkedTag]);
  const [editingTag, setEditingTag] = useState<Tag | null>(null);
  const [deleteTagTarget, setDeleteTagTarget] = useState<Tag | null>(null);
  // Shown in the dialog, e.g. a drip still uses the tag (409).
  const [deleteTagError, setDeleteTagError] = useState("");
  const [deleteSubscriberTarget, setDeleteSubscriberTarget] =
    useState<Subscriber | null>(null);
  const [isTagsModalOpen, setIsTagsModalOpen] = useState(false);
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
  const [selectedSyncNumberId, setSelectedSyncNumberId] = useState("");
  const [isExporting, setIsExporting] = useState(false);

  const primaryTagFilter = selectedTagFilters[0] || "";
  const remainingTagFilters = selectedTagFilters.slice(1);
  const {
    data,
    isLoading,
    isError,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch
  } = useInfiniteQuery({
    queryKey: [
      "subscribers",
      channel,
      query.trim(),
      primaryTagFilter,
      remainingTagFilters,
      broadcastFilter
    ],
    queryFn: ({ pageParam }) =>
      getAllSubscribers({
        channel,
        q: query,
        tag: primaryTagFilter,
        broadcastEligibility: broadcastFilter,
        page: pageParam,
        limit: CONTACTS_PAGE_SIZE
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const currentPage = lastPage.pagination.page;
      return currentPage < lastPage.pagination.totalPages
        ? currentPage + 1
        : undefined;
    },
    refetchOnMount: "always"
  });
  const { data: allCountData } = useQuery({
    queryKey: ["subscribers-count", "all"],
    queryFn: () => getAllSubscribers({ channel: "all", limit: 1 }),
    refetchOnMount: "always"
  });
  const { data: whatsappCountData } = useQuery({
    queryKey: ["subscribers-count", "whatsapp"],
    queryFn: () => getAllSubscribers({ channel: "whatsapp", limit: 1 }),
    refetchOnMount: "always"
  });
  const { data: instagramCountData } = useQuery({
    queryKey: ["subscribers-count", "instagram"],
    queryFn: () => getAllSubscribers({ channel: "instagram", limit: 1 }),
    refetchOnMount: "always"
  });

  const {
    data: tagsData,
    isLoading: isTagsLoading,
    refetch: refetchTags
  } = useQuery({
    queryKey: ["subscriber-tags"],
    queryFn: getTags,
    refetchOnMount: "always"
  });
  const { data: phoneNumbersData, refetch: refetchPhoneNumbers } = useQuery({
    enabled: can("whatsapp_numbers:view"),
    queryKey: ["whatsapp-phone-numbers", "contacts-sync"],
    queryFn: getWhatsAppPhoneNumbers,
    refetchOnMount: "always"
  });

  const subscribers = useMemo(() => {
    const uniqueSubscribers = new Map<string, Subscriber>();
    data?.pages
      .flatMap((page) => page.data?.subscribers || [])
      .forEach((subscriber) =>
        uniqueSubscribers.set(subscriber._id, subscriber)
      );
    return Array.from(uniqueSubscribers.values());
  }, [data?.pages]);
  // Counted over every contact, whatever the filters.
  const broadcastLine = broadcastListLine(allCountData?.data.summary);
  const channelCounts = {
    all: allCountData?.pagination.total,
    whatsapp: whatsappCountData?.pagination.total,
    instagram: instagramCountData?.pagination.total
  };
  const availableTags = useMemo(
    () => tagsData?.data.tags || [],
    [tagsData?.data.tags]
  );
  const coexistenceNumbers = useMemo(
    () =>
      (phoneNumbersData?.data.phoneNumbers || []).filter(
        (number) =>
          number.coexistenceEnabled &&
          number.status === "active" &&
          number.connectionStatus === "ready"
      ),
    [phoneNumbersData?.data.phoneNumbers]
  );
  const syncEligibleNumbers = useMemo(
    () =>
      coexistenceNumbers.filter((number) => {
        // Turned off on the WhatsApp numbers card: the backend refuses (409).
        if (isPhoneContactsImportOff(number)) return false;
        const sync = getContactSyncState(number);
        return sync?.status === "not_requested" && sync.attemptsUsed === 0;
      }),
    [coexistenceNumbers]
  );
  const selectedSyncNumber =
    syncEligibleNumbers.find((number) => number.id === selectedSyncNumberId) ||
    syncEligibleNumbers[0];
  const selectedContactSyncState = selectedSyncNumber
    ? getContactSyncState(selectedSyncNumber)
    : null;
  const filteredSubscribers = useMemo(() => {
    const value = query.trim().toLowerCase();

    return subscribers.filter((subscriber) => {
      const matchesTags =
        !remainingTagFilters.length ||
        remainingTagFilters.every((tag) => subscriber.tags.includes(tag));

      const matchesQuery =
        !value ||
        [
          subscriber.phoneNumber,
          subscriber.firstName,
          subscriber.lastName,
          subscriber.waId,
          subscriber.whatsappUsername,
          subscriber.instagramUsername,
          subscriber.instagramUserId,
          subscriber.tags.join(",")
        ]
          .filter(Boolean)
          .some((item) => String(item).toLowerCase().includes(value));

      return matchesTags && matchesQuery;
    });
  }, [query, remainingTagFilters, subscribers]);
  const selectedVisibleIds = useMemo(
    () =>
      filteredSubscribers
        .filter((subscriber) => selectedIds.includes(subscriber._id))
        .map((subscriber) => subscriber._id),
    [filteredSubscribers, selectedIds]
  );
  const loadedSubscriberCount =
    data?.pages.reduce((total, page) => total + page.results, 0) || 0;
  const totalSubscriberCount =
    data?.pages[data.pages.length - 1]?.pagination.total || 0;
  const isFilteringContacts = Boolean(
    query.trim() || selectedTagFilters.length || broadcastFilter !== "all"
  );
  const describeContacts = (count: number) =>
    `${formatCount(count)} ${isFilteringContacts ? "matching " : ""}contact${
      count === 1 ? "" : "s"
    }`;
  // Search and the first tag are filtered by the server, so its total is
  // exact; further tags are only applied to the contacts loaded so far.
  const contactsSummary = remainingTagFilters.length
    ? hasNextPage
      ? `${describeContacts(filteredSubscribers.length)} so far. Scroll down to load more.`
      : `${describeContacts(filteredSubscribers.length)}.`
    : hasNextPage
      ? `Showing ${formatCount(filteredSubscribers.length)} of ${describeContacts(totalSubscriberCount)}. Scroll down to load more.`
      : `${describeContacts(totalSubscriberCount || filteredSubscribers.length)}.`;

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || !hasNextPage) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !isFetchingNextPage) {
          fetchNextPage();
        }
      },
      { rootMargin: "240px 0px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  const { mutate: saveSubscriber, isPending: isSaving } = useMutation({
    mutationFn: async (payload: SubscriberPayload) => {
      if (selectedSubscriber) {
        // The general update endpoint silently drops `tags` -- it's
        // deliberately only settable through the dedicated attach/detach
        // routes below, so a full desired-state array has to be diffed
        // against what the subscriber already has.
        // phoneNumber is the contact's WhatsApp identity and can't change
        // after creation (the backend ignores it anyway), so it never goes
        // out on an update.
        const nextTags = payload.tags;
        const result = await updateSubscriber({
          subscriberId: selectedSubscriber._id,
          payload: {
            firstName: payload.firstName,
            lastName: payload.lastName
          }
        });

        if (nextTags) {
          const previousTags = selectedSubscriber.tags || [];
          const tagsToAdd = nextTags.filter(
            (tag) => !previousTags.includes(tag)
          );
          const tagsToRemove = previousTags.filter(
            (tag) => !nextTags.includes(tag)
          );

          if (tagsToAdd.length) {
            await addSubscriberTags({
              subscriberId: selectedSubscriber._id,
              tags: tagsToAdd
            });
          }
          for (const tag of tagsToRemove) {
            await removeSubscriberTag({
              subscriberId: selectedSubscriber._id,
              tag
            });
          }
        }

        return result;
      }

      return importSubscribers({
        dryRun: false,
        subscribers: [payload]
      });
    },
    onSuccess: () => {
      setIsSubscriberModalOpen(false);
      setSelectedSubscriber(null);
      refetch();
      refetchTags();
    }
  });

  const { mutate: importBulk, isPending: isImporting } = useMutation({
    mutationFn: (subscribersPayload: SubscriberPayload[]) =>
      importSubscribers({
        dryRun: false,
        subscribers: subscribersPayload
      }),
    onSuccess: () => {
      setIsImportOpen(false);
      refetch();
      refetchTags();
    }
  });
  const { mutate: syncCoexistenceContacts, isPending: isSyncingContacts } =
    useMutation({
      mutationFn: (phoneNumber: WhatsAppPhoneNumber) =>
        requestCoexistenceContactSync({ phoneNumberRecordId: phoneNumber.id }),
      meta: { showToast: false },
      onSuccess: async (response) => {
        toast.success(response.message || "Contact sync requested.");
        await Promise.all([refetch(), refetchPhoneNumbers()]);
      },
      onError: (error: AxiosError<{ message?: string }>) => {
        toast.error(
          error.response?.data?.message ||
            "Coexistence contacts could not be synced."
        );
      }
    });

  const { mutate: saveTag, isPending: isSavingTag } = useMutation({
    mutationFn: (payload: CreateTagPayload | UpdateTagPayload) =>
      editingTag
        ? updateTag({ tagId: editingTag.id, payload })
        : createTag(payload as CreateTagPayload),
    meta: { showToast: false },
    onSuccess: () => {
      setEditingTag(null);
      setIsTagsModalOpen(false);
      refetchTags();
      toast.success(editingTag ? "Tag updated." : "Tag added.");
    },
    onError: (error: AxiosError<{ message?: string }>) => {
      toast.error(error.response?.data?.message || "Unable to save tag.");
    }
  });

  const { mutate: removeTag, isPending: isDeletingTag } = useMutation({
    mutationFn: (tag: Tag) => deleteTag(tag.name),
    meta: { showToast: false },
    onSuccess: (_, tag) => {
      if (editingTag?.id === tag.id) resetTagForm();
      setDeleteTagTarget(null);
      setDeleteTagError("");
      refetchTags();
    },
    onError: (error: AxiosError<{ message?: string }>) =>
      setDeleteTagError(
        error.response?.data?.message ||
          "The tag couldn't be deleted. Please try again."
      )
  });

  const { mutate: deleteSelectedSubscribers, isPending: isDeletingSelected } =
    useMutation({
      mutationFn: bulkDeleteSubscribers,
      onSuccess: () => {
        setSelectedIds([]);
        setIsBulkDeleteOpen(false);
        refetch();
      }
    });

  const { mutate: deleteSingleSubscriber, isPending: isDeletingSubscriber } =
    useMutation({
      mutationFn: deleteSubscriber,
      onSuccess: () => {
        setDeleteSubscriberTarget(null);
        setSelectedIds((current) =>
          current.filter((item) => item !== deleteSubscriberTarget?._id)
        );
        refetch();
      }
    });

  const toggleSubscriber = (subscriberId: string) => {
    setSelectedIds((current) =>
      current.includes(subscriberId)
        ? current.filter((item) => item !== subscriberId)
        : [...current, subscriberId]
    );
  };

  const toggleAllVisible = () => {
    if (selectedVisibleIds.length === filteredSubscribers.length) {
      setSelectedIds((current) =>
        current.filter((item) => !selectedVisibleIds.includes(item))
      );
      return;
    }

    setSelectedIds((current) =>
      Array.from(
        new Set([...current, ...filteredSubscribers.map((item) => item._id)])
      )
    );
  };

  const openEditTag = (tag: Tag) => {
    setEditingTag(tag);
    setIsTagsModalOpen(true);
  };

  const resetTagForm = () => {
    setEditingTag(null);
  };

  const toggleTagFilter = (tag: string) => {
    setSelectedTagFilters((current) =>
      current.includes(tag)
        ? current.filter((item) => item !== tag)
        : [...current, tag]
    );
  };

  const exportContacts = async () => {
    setIsExporting(true);
    try {
      const first = await getAllSubscribers({
        channel,
        q: query,
        tag: primaryTagFilter,
        broadcastEligibility: broadcastFilter,
        page: 1,
        limit: 100
      });
      const pages = Array.from(
        { length: Math.max(0, first.pagination.totalPages - 1) },
        (_, index) => index + 2
      );
      const remaining = [];
      for (let index = 0; index < pages.length; index += 5) {
        const batch = await Promise.all(
          pages.slice(index, index + 5).map((page) =>
            getAllSubscribers({
              channel,
              q: query,
              tag: primaryTagFilter,
              broadcastEligibility: broadcastFilter,
              page,
              limit: 100
            })
          )
        );
        remaining.push(...batch);
      }
      const rows = [
        ...(first.data?.subscribers || []),
        ...remaining.flatMap((response) => response.data?.subscribers || [])
      ].filter(
        (subscriber) =>
          !selectedTagFilters.length ||
          selectedTagFilters.every((tag) => subscriber.tags?.includes(tag))
      );
      const escapeCsv = (value: unknown) =>
        `"${String(value ?? "").replace(/"/g, '""')}"`;
      const csv = [
        [
          "First name",
          "Last name",
          "Phone",
          "WhatsApp ID",
          "Instagram",
          "Tags"
        ],
        ...rows.map((subscriber) => [
          subscriber.firstName,
          subscriber.lastName,
          subscriber.phoneNumber,
          subscriber.waId,
          subscriber.instagramUsername || subscriber.instagramUserId,
          subscriber.tags?.join("; ")
        ])
      ]
        .map((row) => row.map(escapeCsv).join(","))
        .join("\n");
      const url = URL.createObjectURL(
        new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" })
      );
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `whatching-contacts-${new Date()
        .toISOString()
        .slice(0, 10)}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${rows.length} contacts.`);
    } catch {
      toast.error("Contacts could not be exported.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-7xl space-y-6">
        <section className="flex flex-col gap-4 rounded-lg bg-white p-5 shadow-xs lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-sm font-medium text-primary">Contacts</p>
            <h1 className="mt-1 font-heading text-3xl font-semibold">
              Your contacts
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Manage WhatsApp subscribers, tags, and opt-in records.
            </p>
            {broadcastLine && (
              <p className="mt-1 text-sm font-medium text-foreground">
                {broadcastLine}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            {selectedIds.length > 0 && canManageContacts && (
              <Button
                variant="outline"
                className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => setIsBulkDeleteOpen(true)}
              >
                <Trash2 className="size-4" />
                Delete selected
              </Button>
            )}
            {syncEligibleNumbers.length > 0 && canSyncContacts && (
              <div className="flex min-w-0 flex-col gap-2">
                <div className="flex min-w-0 flex-wrap gap-2">
                  {syncEligibleNumbers.length > 1 && (
                    <Select
                      value={selectedSyncNumber?.id || ""}
                      onValueChange={(value) => setSelectedSyncNumberId(value)}
                    >
                      <SelectTrigger className="w-full sm:w-56">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {syncEligibleNumbers.map((number) => (
                          <SelectItem key={number.id} value={number.id}>
                            {number.displayPhoneNumber ||
                              number.verifiedName ||
                              number.phoneNumberId}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <Button
                    variant="outline"
                    disabled={!selectedSyncNumber || isSyncingContacts}
                    isLoading={isSyncingContacts}
                    onClick={() =>
                      selectedSyncNumber &&
                      syncCoexistenceContacts(selectedSyncNumber)
                    }
                  >
                    <RefreshCw className="size-4" />
                    Sync WhatsApp Business contacts
                  </Button>
                </div>
                {selectedContactSyncState && (
                  <div className="rounded-md border bg-muted/30 px-3 py-2 text-xs">
                    <p className="font-medium">
                      Business App contact sync:{" "}
                      <span className="capitalize">
                        {selectedContactSyncState.status}
                      </span>
                    </p>
                    <p className="mt-1 text-muted-foreground">
                      Active {selectedContactSyncState.contactsActive || 0},
                      removed {selectedContactSyncState.contactsRemoved || 0},
                      skipped {selectedContactSyncState.contactsSkipped || 0}
                    </p>
                  </div>
                )}
              </div>
            )}
            {canManageContacts ? (
              <Button variant="outline" onClick={() => setIsImportOpen(true)}>
                <Upload className="size-4" />
                Import bulk
              </Button>
            ) : (
              <LockedButton
                variant="outline"
                reason={lockedReason("contacts:manage")}
              >
                <Upload className="size-4" />
                Import bulk
              </LockedButton>
            )}
            <Button
              variant="outline"
              isLoading={isExporting}
              onClick={exportContacts}
            >
              <Download className="size-4" />
              Export CSV
            </Button>
            {canManageContacts ? (
              <Button
                onClick={() => {
                  setSelectedSubscriber(null);
                  setIsSubscriberModalOpen(true);
                }}
              >
                <Plus className="size-4" />
                Add contact
              </Button>
            ) : (
              <LockedButton reason={lockedReason("contacts:manage")}>
                <Plus className="size-4" />
                Add contact
              </LockedButton>
            )}
          </div>
        </section>

        <section className="rounded-lg bg-white p-4 shadow-xs">
          <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)_auto] lg:items-center">
            <div className="grid w-full grid-cols-3 gap-1 rounded-xl bg-muted p-1">
              {contactChannelOptions.map((option) => {
                const Icon = option.icon;
                const count = channelCounts[option.value];
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      setChannel(option.value);
                      setSelectedIds([]);
                    }}
                    className={cn(
                      "flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium text-muted-foreground transition",
                      channel === option.value &&
                        "bg-white text-foreground shadow-xs"
                    )}
                  >
                    <Icon className="size-3.5" />
                    {option.label}
                    {typeof count === "number" && (
                      <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px]">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="relative w-full">
              <Search className="absolute left-3 top-3.5 size-4 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search by name, phone, Instagram, or tag"
                className="h-12 rounded-sm border-0 bg-muted/70 pl-9 shadow-none"
              />
            </div>
            <Select
              value={broadcastFilter}
              onValueChange={(value) => {
                setBroadcastFilter(value as BroadcastFilter);
                setSelectedIds([]);
              }}
            >
              <SelectTrigger
                aria-label="Broadcasts"
                className="h-12 w-full lg:w-52"
              >
                <span className="text-muted-foreground">Broadcasts:</span>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {broadcastFilterOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            {isTagsLoading ? (
              <Skeleton className="h-10 w-32 shrink-0" />
            ) : availableTags.length ? (
              availableTags.map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    "group inline-flex h-10 shrink-0 items-center gap-1 rounded-sm pr-1 text-sm font-medium text-muted-foreground transition",
                    "hover:bg-accent hover:text-accent-foreground",
                    selectedTagFilters.includes(item.name) &&
                      "bg-primary/10 text-primary shadow-xs"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => toggleTagFilter(item.name)}
                    className="inline-flex h-full cursor-pointer items-center gap-2 pl-3"
                  >
                    <TagIcon className="size-4" />
                    {item.name}
                    {item.mode === "bot_decides" && (
                      <span className="rounded-sm bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">
                        Auto
                      </span>
                    )}
                  </button>
                  {canManageTags && (
                    <>
                      <button
                        type="button"
                        className="hidden shrink-0 cursor-pointer rounded-sm p-1 hover:text-primary group-hover:inline-flex"
                        onClick={() => openEditTag(item)}
                      >
                        <Edit3 className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        className="hidden shrink-0 cursor-pointer rounded-sm p-1 hover:text-destructive group-hover:inline-flex"
                        onClick={() => setDeleteTagTarget(item)}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </>
                  )}
                </div>
              ))
            ) : (
              <span className="inline-flex h-10 items-center text-sm text-muted-foreground">
                No tags found
              </span>
            )}
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Checkbox
                checked={
                  filteredSubscribers.length > 0 &&
                  selectedVisibleIds.length === filteredSubscribers.length
                }
                disabled={!filteredSubscribers.length}
                onCheckedChange={toggleAllVisible}
              />
              Select all visible
            </label>
            {canManageTags ? (
              <Button
                type="button"
                variant="outline"
                className="w-full sm:w-auto"
                onClick={() => {
                  resetTagForm();
                  setIsTagsModalOpen(true);
                }}
              >
                <Plus className="size-4" />
                Add tag
              </Button>
            ) : (
              <LockedButton
                type="button"
                variant="outline"
                className="w-full sm:w-auto"
                reason={lockedReason("tags:manage")}
              >
                <Plus className="size-4" />
                Add tag
              </LockedButton>
            )}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {contactsSummary}
          </p>
        </section>

        {isError && (
          <QueryErrorState message="Contacts could not be loaded for this organisation." />
        )}

        <section className="rounded-lg bg-white p-2 shadow-xs">
          {isLoading ? (
            <div className="space-y-3 p-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <div key={index} className="grid gap-4 md:grid-cols-6">
                  <Skeleton className="h-5" />
                  <Skeleton className="h-5" />
                  <Skeleton className="h-5" />
                  <Skeleton className="h-5" />
                  <Skeleton className="h-5" />
                  <Skeleton className="h-5" />
                </div>
              ))}
            </div>
          ) : filteredSubscribers.length === 0 ? (
            <EmptyState
              icon={ContactIcon}
              title="No contacts found"
              description="Import contacts or add one manually to start building your audience."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-primary">
                    <th className="w-12 p-4"></th>
                    <th className="p-4">Name</th>
                    <th className="p-4">Contact</th>
                    <th className="p-4">Tags</th>
                    {channel !== "instagram" && <th className="p-4">Opt-in</th>}
                    <th className="p-4">Last interaction</th>
                    <th className="p-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSubscribers.map((subscriber) => (
                    <tr key={subscriber._id} className="border-t">
                      <td className="p-4">
                        <Checkbox
                          checked={selectedIds.includes(subscriber._id)}
                          onCheckedChange={() =>
                            toggleSubscriber(subscriber._id)
                          }
                        />
                      </td>
                      <td className="p-4 font-medium">
                        {contactFullName(subscriber) ||
                          formatWhatsAppUsername(
                            subscriber.whatsappUsername
                          ) || (
                            <span className="font-normal text-muted-foreground">
                              No name
                            </span>
                          )}
                      </td>
                      <td className="p-4">
                        <div className="space-y-1">
                          {subscriber.phoneNumber ? (
                            <p className="whitespace-nowrap">
                              {formatPhoneNumber(subscriber.phoneNumber)}
                            </p>
                          ) : (
                            subscriber.whatsappUsername && (
                              <p
                                className="whitespace-nowrap"
                                title="WhatsApp username. This customer hasn't shared their phone number."
                              >
                                {formatWhatsAppUsername(
                                  subscriber.whatsappUsername
                                )}
                              </p>
                            )
                          )}
                          {(subscriber.instagramUsername ||
                            subscriber.instagramUserId) && (
                            <p className="text-xs text-muted-foreground">
                              @
                              {subscriber.instagramUsername ||
                                subscriber.instagramUserId}
                            </p>
                          )}
                          {!subscriber.phoneNumber &&
                            !subscriber.whatsappUsername &&
                            !subscriber.instagramUsername &&
                            !subscriber.instagramUserId &&
                            "-"}
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="flex max-w-md flex-wrap gap-2">
                          {subscriber.tags.length ? (
                            subscriber.tags.map((tagName) => (
                              <span
                                key={tagName}
                                className="inline-flex items-center rounded-sm bg-muted px-2 py-1 text-xs"
                              >
                                {tagName}
                              </span>
                            ))
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </div>
                      </td>
                      {channel !== "instagram" && (
                        <td className="p-4">
                          {subscriber.instagramUserId &&
                          !subscriber.phoneNumber &&
                          !subscriber.whatsappUsername
                            ? "-"
                            : subscriber.isOptedIn
                              ? "Yes"
                              : "No"}
                        </td>
                      )}
                      <td className="p-4">
                        {formatDate(subscriber.lastInteraction)}
                      </td>
                      <td className="p-4">
                        {canManageContacts && (
                          <div className="flex justify-end gap-2">
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Edit contact"
                              title="Edit contact"
                              onClick={() => {
                                setSelectedSubscriber(subscriber);
                                setIsSubscriberModalOpen(true);
                              }}
                            >
                              <Edit3 className="size-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Delete contact"
                              title="Delete contact"
                              className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                              onClick={() =>
                                setDeleteSubscriberTarget(subscriber)
                              }
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div ref={loadMoreRef} className="h-px" />
              {isFetchingNextPage && (
                <div className="space-y-3 border-t p-3">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <div key={index} className="grid gap-4 md:grid-cols-6">
                      <Skeleton className="h-5" />
                      <Skeleton className="h-5" />
                      <Skeleton className="h-5" />
                      <Skeleton className="h-5" />
                      <Skeleton className="h-5" />
                      <Skeleton className="h-5" />
                    </div>
                  ))}
                </div>
              )}
              {!hasNextPage && loadedSubscriberCount > 0 && (
                <p className="border-t p-4 text-center text-xs text-muted-foreground">
                  That&apos;s everyone.
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      <SubscriberModal
        open={isSubscriberModalOpen}
        subscriber={selectedSubscriber}
        isSaving={isSaving}
        availableTags={availableTags.map((item) => item.name)}
        onOpenChange={setIsSubscriberModalOpen}
        onSave={saveSubscriber}
      />

      <ImportSubscribersModal
        open={isImportOpen}
        isImporting={isImporting}
        onOpenChange={setIsImportOpen}
        onImport={importBulk}
      />

      <TagFormDialog
        open={isTagsModalOpen}
        tag={editingTag}
        isSaving={isSavingTag}
        onOpenChange={(open) => {
          setIsTagsModalOpen(open);
          if (!open) resetTagForm();
        }}
        onSave={saveTag}
      />

      <AlertDialog
        open={Boolean(deleteTagTarget)}
        onOpenChange={(open) => {
          if (open) return;
          setDeleteTagTarget(null);
          setDeleteTagError("");
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete tag?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes &quot;{deleteTagTarget?.name}&quot; from the
              organisation tag list.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteTagError && (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 p-3 text-sm text-destructive"
            >
              {deleteTagError}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={isDeletingTag}
              onClick={(event) => {
                // Stays open until the tag is gone, to show any refusal.
                event.preventDefault();
                if (!deleteTagTarget) return;
                setDeleteTagError("");
                removeTag(deleteTagTarget);
              }}
            >
              {isDeletingTag ? (
                <Loader2 className="size-4 animate-spin" />
              ) : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(deleteSubscriberTarget)}
        onOpenChange={(open) => !open && setDeleteSubscriberTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete subscriber?</AlertDialogTitle>
            <AlertDialogDescription>
              This will delete{" "}
              {contactFullName(deleteSubscriberTarget) ||
                formatWhatsAppUsername(
                  deleteSubscriberTarget?.whatsappUsername
                ) ||
                formatPhoneNumber(deleteSubscriberTarget?.phoneNumber) ||
                "this contact"}
              . {contactDeleteNote(1)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={isDeletingSubscriber}
              onClick={() =>
                deleteSubscriberTarget &&
                deleteSingleSubscriber(deleteSubscriberTarget._id)
              }
            >
              {isDeletingSubscriber ? (
                <Loader2 className="size-4 animate-spin" />
              ) : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={isBulkDeleteOpen} onOpenChange={setIsBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete selected contacts?</AlertDialogTitle>
            <AlertDialogDescription>
              This will delete {selectedIds.length} selected contact
              {selectedIds.length === 1 ? "" : "s"}.{" "}
              {contactDeleteNote(selectedIds.length)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={isDeletingSelected}
              onClick={() => deleteSelectedSubscribers(selectedIds)}
            >
              {isDeletingSelected ? (
                <Loader2 className="size-4 animate-spin" />
              ) : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}

export default function ContactsPage() {
  return (
    <PermissionGate permission="contacts:view" feature="Contacts">
      <ContactsPageContent />
    </PermissionGate>
  );
}
