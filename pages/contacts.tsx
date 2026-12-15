"use client";

import {
  InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient
} from "@tanstack/react-query";
import { AxiosError } from "axios";
import {
  ArrowLeft,
  ChevronDown,
  Download,
  Droplets,
  HelpCircle,
  Instagram,
  Loader2,
  Megaphone,
  MoreHorizontal,
  Plus,
  Search,
  SlidersHorizontal,
  Smartphone,
  Upload,
  Users,
  X
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/router";
import { ElementType, useEffect, useMemo, useRef, useState } from "react";
import { FaWhatsapp } from "react-icons/fa";
import { toast } from "sonner";

import {
  addSubscriberTags,
  bulkContactAction,
  createTag,
  deleteTag,
  exportContacts,
  getAllSubscribers,
  getTags,
  importSubscribers,
  removeSubscriberTag,
  updateSubscriber,
  updateTag
} from "@/client-api/functions/subscribers";
import type { Drip } from "@/client-api/types/drips.type";
import {
  BulkContactActionPayload,
  ContactFilter,
  ContactSort,
  Subscriber,
  SubscriberPayload,
  SubscribersResponse
} from "@/client-api/types/subscribers.type";
import {
  CreateTagPayload,
  Tag,
  UpdateTagPayload
} from "@/client-api/types/tags.type";
import { LockedButton, PermissionGate } from "@/components/common/NoAccess";
import {
  BulkBar,
  BulkTagDialog,
  BulkTagMode
} from "@/components/contacts/BulkBar";
import {
  FilterChip,
  FilterFields,
  FilterPanel,
  FilterSection,
  useFilterSources
} from "@/components/contacts/ContactFilterPanel";
import { ContactPanel } from "@/components/contacts/ContactPanel";
import { AddToDripDialog } from "@/components/drips/AddToDripDialog";
import { DripAudienceDialog } from "@/components/drips/DripAudienceDialog";
import {
  MakeRoomDialog,
  SendingListLine,
  useContactLimit
} from "@/components/contacts/MakeRoom";
import { ContactsList } from "@/components/contacts/ContactsList";
import { TagStrip } from "@/components/contacts/TagStrip";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { useWhatsAppNumberContext } from "@/components/whatsapp/WhatsAppNumberSwitcher";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { useFreeTrialOffer } from "@/hooks/useFreeTrialOffer";
import { usePlanPrompt } from "@/hooks/usePlanPrompt";
import AppLayout from "@/layouts/AppLayout";
import {
  bulkFilterFrom,
  contactTitle,
  IMPORT_SAMPLE_CSV,
  isFiltering
} from "@/lib/contacts";
import {
  clearRule,
  emptyRules,
  type FilterRules,
  ruleChips,
  rulesToAudienceFilter,
  rulesToListParams,
  toggleTagIn
} from "@/lib/contactFilters";
import { SET_ASIDE_EXPLAINER } from "@/lib/contactLimit";
import { formatCount } from "@/lib/displayFormat";
import { describePermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import {
  FREE_TRIAL_BUTTON,
  FREE_TRIAL_HREF,
  FREE_TRIAL_TEXT,
  neverHadPlan
} from "@/lib/freeTrial";
import { hasWorkspacePlan } from "@/lib/workspaces";
import { useAuthStore } from "@/stores/authStore";
import { useAudienceHandoffStore } from "@/stores/audienceHandoffStore";
import { useOrganizationStore } from "@/stores/organizationStore";

type Channel = "all" | "whatsapp" | "instagram";
type BroadcastFilter = "all" | "eligible" | "retained_only";

const PAGE_SIZE = 50;
const NO_PLAN_TEXT = "Choose a plan to add contacts.";
// Only for a workspace that had a plan before.
const SAFE_TEXT = "Your saved contacts and chats are safe.";
const DELETE_NOTE =
  "Their chats go too. They're removed for good after 30 days.";

const CHANNELS: Array<{ value: Channel; label: string; icon: ElementType }> = [
  { value: "all", label: "All", icon: Users },
  { value: "whatsapp", label: "WhatsApp", icon: FaWhatsapp },
  { value: "instagram", label: "Instagram", icon: Instagram }
];

const BROADCAST_FILTERS: Array<{ value: BroadcastFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "eligible", label: "Included" },
  { value: "retained_only", label: "Left out" }
];

const SORTS: Array<{ value: ContactSort; label: string }> = [
  { value: "recent", label: "Recent" },
  { value: "name", label: "Name" },
  { value: "added", label: "Date added" }
];

const messageOf = (error: unknown, fallback: string) =>
  (error as AxiosError<{ message?: string }>)?.response?.data?.message ||
  fallback;

const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
};

function ContactsPageContent() {
  const queryClient = useQueryClient();
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const organization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const { can, isOwner, permissionSchema } = useCurrentMembership();
  const canManageContacts = can("contacts:manage");
  const canManageTags = can("tags:manage");
  const planPrompt = usePlanPrompt();
  const hasPlan = organization ? hasWorkspacePlan(organization) : true;
  const { offerTrial } = useFreeTrialOffer();
  // The same reading as the top banner: while WhatsApp isn't connected,
  // that banner says so and this page's plan box waits (one at a time).
  const integration = useOrganizationStore((state) => state.integration);
  const whatsappStatus =
    (can("integrations:view") ? integration?.state : undefined) ||
    organization?.metaConfig?.status ||
    "pending";
  const showPlanBox = !hasPlan && whatsappStatus === "ready";
  const noPlanText = offerTrial
    ? FREE_TRIAL_TEXT
    : neverHadPlan(organization)
      ? NO_PLAN_TEXT
      : `${NO_PLAN_TEXT} ${SAFE_TEXT}`;
  const { numbers } = useWhatsAppNumberContext();
  const hasAppNumber = numbers.some((number) => number.coexistenceEnabled);
  // The app-contacts note: an × hides it for good, per person and device.
  const userId = useAuthStore((state) => state.user?._id);
  const phoneNoteKey = userId
    ? `whatching:dismissed-phone-contacts-note:${userId}`
    : null;
  const [isPhoneNoteHidden, setIsPhoneNoteHidden] = useState(false);
  useEffect(() => {
    if (!phoneNoteKey) return;
    try {
      setIsPhoneNoteHidden(window.localStorage.getItem(phoneNoteKey) === "1");
    } catch {
      setIsPhoneNoteHidden(false);
    }
  }, [phoneNoteKey]);
  const hidePhoneNote = () => {
    setIsPhoneNoteHidden(true);
    if (!phoneNoteKey) return;
    try {
      window.localStorage.setItem(phoneNoteKey, "1");
    } catch {
      // Hidden for this visit only.
    }
  };
  const lockedReason = (permission: string) =>
    `You need ${describePermission(permission, permissionSchema)} access`;

  // ---------- filters ----------
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  const [channel, setChannel] = useState<Channel>("all");
  const [broadcastFilter, setBroadcastFilter] =
    useState<BroadcastFilter>("all");
  const [sort, setSort] = useState<ContactSort>("recent");
  // The Filter panel's rules; the tag row picks "Has" tags (all of them).
  const [rules, setRules] = useState<FilterRules>(() => emptyRules("all"));
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  // The sending list, or the set-aside contacts from the line's link.
  const [tab, setTab] = useState<"auto" | "excluded">("auto");
  const filter: ContactFilter = useMemo(
    () => ({
      channel,
      q,
      ...rulesToListParams(rules),
      broadcastEligibility: tab === "excluded" ? "all" : broadcastFilter,
      broadcastEligibilityMode: tab
    }),
    [broadcastFilter, channel, q, rules, tab]
  );
  const filtering = isFiltering(filter);
  const clearPanel = () => {
    setRules(emptyRules("all"));
    setBroadcastFilter("all");
  };
  const clearFilters = () => {
    setSearch("");
    setQ("");
    setChannel("all");
    clearPanel();
  };

  // ---------- selection (cleared whenever the filter changes) ----------
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [allMatching, setAllMatching] = useState(false);
  const clearSelection = () => {
    setSelectedIds([]);
    setAllMatching(false);
  };
  useEffect(() => {
    setSelectedIds([]);
    setAllMatching(false);
  }, [filter]);

  // ---------- data (kept per workspace) ----------
  const listKey = ["subscribers", orgId, "list", filter, sort] as const;
  const {
    data,
    isLoading,
    isError,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage
  } = useInfiniteQuery({
    queryKey: listKey,
    queryFn: ({ pageParam }) =>
      getAllSubscribers({ ...filter, sort, page: pageParam, limit: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.pagination.page < lastPage.pagination.totalPages
        ? lastPage.pagination.page + 1
        : undefined,
    enabled: Boolean(orgId),
    refetchOnMount: "always"
  });
  const contacts = useMemo(() => {
    const byId = new Map<string, Subscriber>();
    data?.pages
      .flatMap((page) => page.data?.subscribers || [])
      .forEach((contact) => byId.set(contact._id, contact));
    return Array.from(byId.values());
  }, [data?.pages]);
  const totalMatching = data?.pages[0]?.pagination.total ?? 0;
  // The summary counts every contact, whatever the filters.
  const summary = data?.pages[0]?.data.summary;
  const channelCounts: Record<Channel, number | undefined> = {
    all: summary?.total,
    whatsapp: summary?.whatsapp,
    instagram: summary?.instagram
  };
  const isEmptyWorkspace = !isLoading && summary?.total === 0 && !filtering;

  const tagsKey = ["contact-tags", orgId] as const;
  const { data: tagsData, isLoading: isTagsLoading } = useQuery({
    queryKey: tagsKey,
    queryFn: () => getTags({ withCounts: true }),
    enabled: Boolean(orgId),
    refetchOnMount: "always"
  });
  const tags = useMemo(() => tagsData?.data.tags || [], [tagsData?.data.tags]);

  // Counts, chips and the list after any change.
  const refreshContacts = () => {
    queryClient.invalidateQueries({ queryKey: ["subscribers", orgId] });
    queryClient.invalidateQueries({ queryKey: ["contact-tags", orgId] });
    queryClient.invalidateQueries({ queryKey: ["subscriber-tags"] });
    // The meter and the banner count contacts too.
    queryClient.invalidateQueries({ queryKey: ["contact-limit"] });
    queryClient.invalidateQueries({ queryKey: ["organization"] });
  };

  // ---------- contact limit: the sending list line, Make room ----------
  const router = useRouter();
  const { data: contactLimitData } = useContactLimit();
  const contactLimit = contactLimitData?.data.contactLimit;
  const [isMakeRoomOpen, setIsMakeRoomOpen] = useState(false);
  // From the banner or a refused send: /contacts?makeRoom=1.
  useEffect(() => {
    if (router.query.makeRoom !== "1" || !canManageContacts) return;
    setIsMakeRoomOpen(true);
    void router.replace("/contacts", undefined, { shallow: true });
  }, [canManageContacts, router]);
  const [setAsideAction, setSetAsideAction] = useState<
    "set_aside" | "bring_back" | null
  >(null);

  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || !hasNextPage) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !isFetchingNextPage) fetchNextPage();
      },
      { rootMargin: "240px 0px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  // ---------- panel, edit, import ----------
  const [panelId, setPanelId] = useState<string | null>(null);
  // Always the latest copy from the list, so changes show at once.
  const panelContact = contacts.find((item) => item._id === panelId) || null;
  const [editTarget, setEditTarget] = useState<Subscriber | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isImportHelpOpen, setIsImportHelpOpen] = useState(false);

  const openAdd = () => {
    setEditTarget(null);
    setIsEditOpen(true);
  };

  const { mutate: saveContact, isPending: isSavingContact } = useMutation({
    mutationFn: async (payload: SubscriberPayload) => {
      if (!editTarget) {
        return importSubscribers({ dryRun: false, subscribers: [payload] });
      }
      // Tags change through their own routes, so compare with what's saved.
      // The number is how WhatsApp knows them and never changes here.
      const result = await updateSubscriber({
        subscriberId: editTarget._id,
        payload: { firstName: payload.firstName, lastName: payload.lastName }
      });
      const before = editTarget.tags || [];
      const next = payload.tags || [];
      const added = next.filter((tag) => !before.includes(tag));
      const removed = before.filter((tag) => !next.includes(tag));
      if (added.length) {
        await addSubscriberTags({ subscriberId: editTarget._id, tags: added });
      }
      for (const tag of removed) {
        await removeSubscriberTag({ subscriberId: editTarget._id, tag });
      }
      return result;
    },
    onSuccess: () => {
      setIsEditOpen(false);
      setEditTarget(null);
      refreshContacts();
    }
  });

  // A row's note: saved with the contact, the row's icon changes at once.
  const saveRowNote = async (contact: Subscriber, text: string) => {
    try {
      await updateSubscriber({
        subscriberId: contact._id,
        payload: { note: text || null }
      });
    } catch (error) {
      toast.error(
        messageOf(error, "The note couldn't be saved. Please try again.")
      );
      throw error;
    }
    const note = text
      ? {
          text,
          updatedBy: userId || undefined,
          updatedAt: new Date().toISOString()
        }
      : null;
    queryClient.setQueriesData<InfiniteData<SubscribersResponse>>(
      { queryKey: ["subscribers", orgId] },
      (old) =>
        old?.pages
          ? {
              ...old,
              pages: old.pages.map((page) => ({
                ...page,
                data: {
                  ...page.data,
                  subscribers: (page.data?.subscribers || []).map((row) =>
                    row._id === contact._id ? { ...row, note } : row
                  )
                }
              }))
            }
          : old
    );
    queryClient.invalidateQueries({ queryKey: ["subscriber", contact._id] });
    queryClient.invalidateQueries({ queryKey: ["conversation-context"] });
  };

  const { mutateAsync: createTagFromPicker, isPending: isCreatingTag } =
    useMutation({
      mutationFn: (name: string) => createTag(name),
      meta: { showToast: false },
      onSuccess: () => refreshContacts(),
      onError: (error) =>
        toast.error(messageOf(error, "The tag couldn't be created."))
    });
  const onCreateTag = canManageTags
    ? (name: string) => createTagFromPicker(name)
    : undefined;

  // ---------- tags: add, edit, delete ----------
  const [tagDialog, setTagDialog] = useState<{
    open: boolean;
    tag: Tag | null;
  }>({ open: false, tag: null });
  const [deleteTagTarget, setDeleteTagTarget] = useState<Tag | null>(null);
  const [deleteTagError, setDeleteTagError] = useState("");

  const { mutate: saveTag, isPending: isSavingTag } = useMutation({
    mutationFn: (payload: CreateTagPayload | UpdateTagPayload) =>
      tagDialog.tag
        ? updateTag({ tagId: tagDialog.tag.id, payload })
        : createTag(payload as CreateTagPayload),
    meta: { showToast: false },
    onSuccess: () => {
      toast.success(tagDialog.tag ? "Tag saved." : "Tag added.");
      setTagDialog({ open: false, tag: null });
      refreshContacts();
    },
    onError: (error) =>
      toast.error(messageOf(error, "The tag couldn't be saved."))
  });

  const { mutate: removeTag, isPending: isDeletingTag } = useMutation({
    mutationFn: (tag: Tag) => deleteTag(tag.name),
    meta: { showToast: false },
    onSuccess: (_response, tag) => {
      toast.success(`Deleted "${tag.name}".`);
      setDeleteTagTarget(null);
      setDeleteTagError("");
      setRules((current) => {
        const other = (name: string) =>
          name.toLowerCase() !== tag.name.toLowerCase();
        return {
          ...current,
          tags: current.tags.filter(other),
          tagsNone: current.tagsNone.filter(other)
        };
      });
      refreshContacts();
      // The tag comes off contacts in the background; look again shortly.
      setTimeout(refreshContacts, 4000);
    },
    // e.g. a drip still uses it, or it's one Whatching adds (409).
    onError: (error) =>
      setDeleteTagError(messageOf(error, "The tag couldn't be deleted."))
  });

  // ---------- bulk actions and deletes ----------
  const selectedCount = allMatching ? totalMatching : selectedIds.length;
  const [bulkTagMode, setBulkTagMode] = useState<BulkTagMode | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    { kind: "one"; contact: Subscriber } | { kind: "selected" } | null
  >(null);

  const bulkPayload = (
    action: BulkContactActionPayload["action"],
    tagNames?: string[]
  ): BulkContactActionPayload => ({
    action,
    ...(tagNames ? { tags: tagNames } : {}),
    ...(allMatching
      ? { filter: bulkFilterFrom(filter), expectedCount: totalMatching }
      : { subscriberIds: selectedIds })
  });

  const { mutate: runBulk, isPending: isBulkRunning } = useMutation({
    mutationFn: bulkContactAction,
    meta: { showToast: false },
    onSuccess: (response, payload) => {
      toast.success(response.message);
      setBulkTagMode(null);
      setDeleteTarget(null);
      setSetAsideAction(null);
      if (
        payload.action === "delete" ||
        payload.action === "set_aside" ||
        payload.action === "bring_back"
      ) {
        clearSelection();
      }
      if (payload.action === "delete") setPanelId(null);
      refreshContacts();
    },
    onError: (error) => {
      // 409: the list changed since it was shown. Show the new count.
      toast.error(messageOf(error, "That didn't work. Please try again."));
      if ((error as AxiosError)?.response?.status === 409) refreshContacts();
    }
  });

  const confirmDelete = () => {
    if (!deleteTarget) return;
    runBulk(
      deleteTarget.kind === "one"
        ? { action: "delete", subscriberIds: [deleteTarget.contact._id] }
        : bulkPayload("delete")
    );
  };

  const toggleOne = (id: string) => {
    if (allMatching) {
      // Unticking one leaves "all matching": keep the rest that are shown.
      setAllMatching(false);
      setSelectedIds(
        contacts.map((item) => item._id).filter((item) => item !== id)
      );
      return;
    }
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  };
  const pageTicked =
    contacts.length > 0 &&
    (allMatching || contacts.every((item) => selectedIds.includes(item._id)));
  const toggleAllShown = () => {
    if (pageTicked) return clearSelection();
    setSelectedIds(contacts.map((item) => item._id));
  };

  // ---------- export ----------
  // The file takes a few seconds to make: the menu stays open on
  // "Preparing your file…" until the download starts.
  const [isExporting, setIsExporting] = useState(false);
  const [openMenu, setOpenMenu] = useState<"more" | "these" | null>(null);
  // Open/close for the two menus that export; closing waits for the file.
  const menuProps = (menu: "more" | "these") => ({
    open: openMenu === menu,
    onOpenChange: (open: boolean) => {
      if (isExporting) return;
      setOpenMenu(open ? menu : null);
    }
  });
  const runExport = async (menu: "more" | "these") => {
    if (isExporting) return;
    setOpenMenu(menu);
    setIsExporting(true);
    try {
      const file = await exportContacts({ ...filter, sort });
      downloadBlob(file.blob, file.filename);
      setOpenMenu(null);
      const count = file.total ?? totalMatching;
      toast.success(
        `Exported ${formatCount(count)} contact${count === 1 ? "" : "s"}.`
      );
    } catch (error) {
      // Errors come back as JSON inside the blob.
      let message = "We couldn't prepare the file. Try again.";
      const blob = (error as AxiosError<Blob>)?.response?.data;
      if (blob instanceof Blob) {
        try {
          message = JSON.parse(await blob.text()).message || message;
        } catch {
          // keep the general message
        }
      }
      setOpenMenu(null);
      toast.error(message);
    } finally {
      setIsExporting(false);
    }
  };

  const downloadSample = () =>
    downloadBlob(
      new Blob([`﻿${IMPORT_SAMPLE_CSV}`], { type: "text/csv;charset=utf-8" }),
      "contacts-sample.csv"
    );

  const toggleTag = (name: string) =>
    setRules((current) => toggleTagIn(current, "tags", name));

  // ---------- the Filter panel and its chips ----------
  const filterSources = useFilterSources(rules, isFilterOpen);
  const showSendingList = tab === "auto";
  const sendingListChip =
    showSendingList && broadcastFilter !== "all"
      ? broadcastFilter === "eligible"
        ? "Included in broadcasts"
        : "Left out of broadcasts"
      : null;
  const chips = ruleChips(rules, {
    adName: filterSources.adName,
    broadcastName: filterSources.broadcastName
  });
  const panelCount = chips.length + (sendingListChip ? 1 : 0);

  // ---------- "Use these": broadcast, drip or export the filtered list ----------
  // Search text isn't part of an audience, so the menu waits until it's
  // cleared; the Set aside tab never sends.
  const canSend = can("broadcasts:manage") && channel !== "instagram";
  const canUseThese =
    tab === "auto" &&
    !search.trim() &&
    chips.length > 0 &&
    !isLoading &&
    totalMatching > 0;
  const setHandoffFilter = useAudienceHandoffStore((state) => state.setFilter);
  const sendBroadcastToThese = () => {
    setHandoffFilter(rulesToAudienceFilter(rules));
    void router.push("/broadcasts?new=1&from=contacts");
  };
  const [isDripPickerOpen, setIsDripPickerOpen] = useState(false);
  const [dripTarget, setDripTarget] = useState<Drip | null>(null);

  const canAdd = canManageContacts && hasPlan;
  const addButton = canAdd ? (
    <Button onClick={openAdd}>
      <Plus className="size-4" />
      Add contact
    </Button>
  ) : (
    <LockedButton
      reason={
        hasPlan
          ? lockedReason("contacts:manage")
          : offerTrial
            ? "Start your free trial to add contacts"
            : "Choose a plan to add contacts"
      }
    >
      <Plus className="size-4" />
      Add contact
    </LockedButton>
  );
  const exportLabel = `Export ${formatCount(totalMatching)} contact${totalMatching === 1 ? "" : "s"}`;

  return (
    <AppLayout>
      <div
        className={cn(
          "mx-auto max-w-7xl space-y-4",
          selectedCount > 0 && "pb-28"
        )}
      >
        {/* ---------- header ---------- */}
        <section className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-heading text-2xl font-semibold">Contacts</h1>
            {contactLimit && !isEmptyWorkspace && (
              <SendingListLine
                limit={contactLimit}
                canManage={canManageContacts}
                onMakeRoom={() => setIsMakeRoomOpen(true)}
                offersStopped={summary?.broadcastEligibleOffersStopped ?? 0}
                onShowSetAside={
                  tab === "auto" ? () => setTab("excluded") : undefined
                }
              />
            )}
          </div>
          {/* A new workspace has the same buttons in the middle of the page. */}
          <div
            className={cn(
              "flex shrink-0 items-center gap-2",
              isEmptyWorkspace && "hidden"
            )}
          >
            {addButton}
            <DropdownMenu {...menuProps("more")}>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="More">
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem
                  disabled={!canAdd}
                  onSelect={() => setIsImportOpen(true)}
                >
                  <Upload className="size-4" />
                  Import contacts
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={isExporting || totalMatching === 0}
                  onSelect={(event) => {
                    event.preventDefault();
                    void runExport("more");
                  }}
                >
                  {isExporting ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Download className="size-4" />
                  )}
                  {isExporting ? "Preparing your file…" : exportLabel}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setIsImportHelpOpen(true)}>
                  <HelpCircle className="size-4" />
                  Import help
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </section>

        {showPlanBox && (
          <div className="flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between">
            <p>{noPlanText}</p>
            {offerTrial ? (
              <Button asChild size="sm" className="shrink-0">
                <Link href={FREE_TRIAL_HREF}>{FREE_TRIAL_BUTTON}</Link>
              </Button>
            ) : (
              isOwner && (
                <Button
                  size="sm"
                  className="shrink-0"
                  onClick={planPrompt.open}
                >
                  {planPrompt.label("Choose a plan")}
                </Button>
              )
            )}
          </div>
        )}

        {hasAppNumber && !isPhoneNoteHidden && (
          <div className="flex items-start gap-2 text-sm text-muted-foreground">
            <Smartphone className="mt-0.5 size-4 shrink-0" />
            <p className="flex-1">
              Contacts from your WhatsApp Business app come in by themselves.{" "}
              <Link
                href="/overview#whatsapp-numbers"
                className="font-medium text-primary hover:underline"
              >
                See the number on Overview
              </Link>
              .
            </p>
            <button
              type="button"
              aria-label="Hide this note"
              onClick={hidePhoneNote}
              className="-mt-0.5 flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}

        {isError && (
          <QueryErrorState message="Contacts couldn't be loaded. Please try again." />
        )}

        {isEmptyWorkspace ? (
          <section className="flex flex-col items-center gap-4 rounded-lg bg-white px-6 py-14 text-center shadow-xs">
            <p className="max-w-sm text-sm text-muted-foreground">
              Add your first contact, or import them from a spreadsheet.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {addButton}
              {canAdd && (
                <Button variant="outline" onClick={() => setIsImportOpen(true)}>
                  <Upload className="size-4" />
                  Import contacts
                </Button>
              )}
            </div>
          </section>
        ) : (
          <>
            {/* ---------- the set-aside contacts, from the line's link ---------- */}
            {tab === "excluded" && (
              <section aria-label="Set aside" className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <h2 className="text-sm font-semibold">
                    Set aside
                    {typeof contactLimit?.setAside === "number" &&
                      ` · ${formatCount(contactLimit.setAside)}`}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab("auto")}
                    className="inline-flex cursor-pointer items-center gap-1 text-sm font-medium text-primary hover:underline focus-visible:underline focus-visible:outline-none"
                  >
                    <ArrowLeft className="size-3.5" />
                    Back to contacts
                  </button>
                </div>
                <p className="text-xs text-muted-foreground">
                  {SET_ASIDE_EXPLAINER}
                </p>
              </section>
            )}

            {/* ---------- search, filters, sort, tags ---------- */}
            <section className="space-y-3 rounded-lg bg-white p-3 shadow-xs sm:p-4">
              <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search name, number or tag"
                    aria-label="Search contacts"
                    className="h-10 pl-9"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <div
                    role="group"
                    aria-label="Channel"
                    className="flex w-full rounded-md bg-muted p-1 sm:w-auto"
                  >
                    {CHANNELS.map((option) => {
                      const Icon = option.icon;
                      const count = channelCounts[option.value];
                      return (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={channel === option.value}
                          onClick={() => setChannel(option.value)}
                          className={cn(
                            "flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-sm px-2 py-1 text-xs font-medium whitespace-nowrap text-muted-foreground transition sm:flex-none sm:px-2.5",
                            channel === option.value &&
                              "bg-white text-foreground shadow-xs"
                          )}
                        >
                          <Icon className="hidden size-3.5 sm:block" />
                          {option.label}
                          {typeof count === "number" && (
                            <span className="text-[11px] text-muted-foreground">
                              {formatCount(count)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <FilterPanel
                    open={isFilterOpen}
                    onOpenChange={setIsFilterOpen}
                    count={isLoading ? undefined : totalMatching}
                    noun={{ one: "contact", many: "contacts" }}
                    onClearAll={clearPanel}
                    canClear={panelCount > 0}
                    trigger={
                      <Button
                        variant="outline"
                        className="h-9 bg-white"
                        aria-label={
                          panelCount ? `Filter, ${panelCount} on` : "Filter"
                        }
                      >
                        <SlidersHorizontal className="size-4" />
                        Filter
                        {panelCount > 0 && (
                          <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">
                            {panelCount}
                          </span>
                        )}
                      </Button>
                    }
                  >
                    <FilterFields
                      rules={rules}
                      onChange={setRules}
                      tags={tags}
                      ads={filterSources.ads}
                      broadcasts={filterSources.broadcasts}
                    >
                      {showSendingList && (
                        <FilterSection
                          title="Sending list"
                          summary={
                            BROADCAST_FILTERS.find(
                              (option) => option.value === broadcastFilter
                            )?.label || "All"
                          }
                          isSet={broadcastFilter !== "all"}
                        >
                          <div
                            role="radiogroup"
                            aria-label="Sending list"
                            className="flex flex-wrap gap-1.5"
                          >
                            {BROADCAST_FILTERS.map((option) => (
                              <button
                                key={option.value}
                                type="button"
                                role="radio"
                                aria-checked={broadcastFilter === option.value}
                                onClick={() => setBroadcastFilter(option.value)}
                                className={cn(
                                  "h-8 cursor-pointer rounded-full border px-3 text-xs transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                                  broadcastFilter === option.value
                                    ? "border-primary bg-primary/10 font-medium text-primary"
                                    : "bg-white hover:border-foreground/30"
                                )}
                              >
                                {option.label}
                              </button>
                            ))}
                          </div>
                        </FilterSection>
                      )}
                    </FilterFields>
                  </FilterPanel>
                  <Select
                    value={sort}
                    onValueChange={(value) => setSort(value as ContactSort)}
                  >
                    <SelectTrigger
                      aria-label="Sort"
                      className="h-9 w-auto bg-white"
                    >
                      <span className="text-muted-foreground">Sort:</span>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent align="end">
                      {SORTS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <TagStrip
                tags={tags}
                selected={rules.tags}
                isLoading={isTagsLoading}
                canManage={canManageTags}
                onToggle={toggleTag}
                onEdit={(tag) => setTagDialog({ open: true, tag })}
                onDelete={(tag) => {
                  setDeleteTagError("");
                  setDeleteTagTarget(tag);
                }}
                onAdd={
                  canManageTags
                    ? () => setTagDialog({ open: true, tag: null })
                    : undefined
                }
              />
              {filtering && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {chips.map((chip) => (
                    <FilterChip
                      key={chip.key}
                      label={chip.label}
                      onRemove={() =>
                        setRules((current) => clearRule(current, chip.key))
                      }
                    />
                  ))}
                  {sendingListChip && (
                    <FilterChip
                      label={sendingListChip}
                      onRemove={() => setBroadcastFilter("all")}
                    />
                  )}
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="h-7 cursor-pointer px-1 text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                  >
                    Clear all
                  </button>
                  {canUseThese ? (
                    <DropdownMenu {...menuProps("these")}>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="outline"
                          size="sm"
                          className="ml-auto h-8 bg-white"
                        >
                          Use these {formatCount(totalMatching)}
                          <ChevronDown className="size-3.5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-52">
                        {canSend && (
                          <>
                            <DropdownMenuItem onSelect={sendBroadcastToThese}>
                              <Megaphone className="size-4" />
                              Send a broadcast
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onSelect={() => setIsDripPickerOpen(true)}
                            >
                              <Droplets className="size-4" />
                              Add to a drip
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                          </>
                        )}
                        <DropdownMenuItem
                          disabled={isExporting}
                          onSelect={(event) => {
                            event.preventDefault();
                            void runExport("these");
                          }}
                        >
                          {isExporting ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Download className="size-4" />
                          )}
                          {isExporting
                            ? "Preparing your file…"
                            : "Export as a file"}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : (
                    <p className="ml-auto text-xs text-muted-foreground">
                      {isLoading
                        ? "Counting…"
                        : `${formatCount(totalMatching)} matching`}
                    </p>
                  )}
                </div>
              )}
            </section>

            {/* ---------- the list ---------- */}
            <section className="overflow-hidden rounded-lg bg-white shadow-xs">
              {!isLoading && contacts.length === 0 ? (
                tab === "excluded" && !filtering ? (
                  <p className="px-6 py-14 text-center text-sm text-muted-foreground">
                    Nobody is set aside.
                  </p>
                ) : (
                  <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
                    <p className="font-medium">No contacts match</p>
                    <Button variant="outline" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  </div>
                )
              ) : (
                <>
                  <ContactsList
                    contacts={contacts}
                    selectedIds={selectedIds}
                    allSelected={allMatching}
                    isLoading={isLoading}
                    canSelect={canManageContacts}
                    onToggle={toggleOne}
                    onToggleAll={toggleAllShown}
                    onOpen={(contact) => setPanelId(contact._id)}
                    canEditNote={canManageContacts}
                    onSaveNote={saveRowNote}
                  />
                  <div ref={loadMoreRef} className="h-px" />
                  {isFetchingNextPage && (
                    <p className="flex items-center justify-center gap-2 border-t p-3 text-xs text-muted-foreground">
                      <Loader2 className="size-3.5 animate-spin" />
                      Loading more…
                    </p>
                  )}
                  {!hasNextPage && contacts.length > 0 && (
                    <p className="border-t p-3 text-center text-xs text-muted-foreground">
                      That&apos;s everyone.
                    </p>
                  )}
                </>
              )}
            </section>
          </>
        )}
      </div>

      {canManageContacts && (
        <BulkBar
          count={selectedCount}
          allMatching={allMatching}
          canSelectAllMatching={pageTicked && totalMatching > contacts.length}
          totalMatching={totalMatching}
          onSelectAllMatching={() => setAllMatching(true)}
          onAddTags={() => setBulkTagMode("add_tags")}
          onRemoveTags={() => setBulkTagMode("remove_tags")}
          onDelete={() => setDeleteTarget({ kind: "selected" })}
          onSetAside={
            tab === "auto" ? () => setSetAsideAction("set_aside") : undefined
          }
          onBringBack={
            tab === "excluded"
              ? () => setSetAsideAction("bring_back")
              : undefined
          }
          onClear={clearSelection}
        />
      )}

      <BulkTagDialog
        mode={bulkTagMode}
        count={selectedCount}
        tags={tags}
        isSaving={isBulkRunning}
        onOpenChange={(open) => !open && setBulkTagMode(null)}
        onConfirm={(names) =>
          bulkTagMode && runBulk(bulkPayload(bulkTagMode, names))
        }
        onCreateTag={onCreateTag}
        isCreatingTag={isCreatingTag}
      />

      <AddToDripDialog
        open={isDripPickerOpen}
        onOpenChange={setIsDripPickerOpen}
        count={totalMatching}
        onPick={(drip) => {
          setIsDripPickerOpen(false);
          setDripTarget(drip);
        }}
      />
      {dripTarget && (
        <DripAudienceDialog
          drip={dripTarget}
          mode="add"
          open={Boolean(dripTarget)}
          onOpenChange={(open) => !open && setDripTarget(null)}
          initialAudience={{
            mode: "filter",
            filter: rulesToAudienceFilter(rules)
          }}
        />
      )}

      <ContactPanel
        contact={panelContact}
        open={Boolean(panelContact)}
        onOpenChange={(open) => !open && setPanelId(null)}
        tags={tags}
        canManage={canManageContacts}
        onEdit={(contact) => {
          setEditTarget(contact);
          setIsEditOpen(true);
        }}
        onDelete={(contact) => setDeleteTarget({ kind: "one", contact })}
        onCreateTag={onCreateTag}
        isCreatingTag={isCreatingTag}
      />

      <SubscriberModal
        open={isEditOpen}
        subscriber={editTarget}
        isSaving={isSavingContact}
        availableTags={tags}
        onOpenChange={setIsEditOpen}
        onSave={saveContact}
        onCreateTag={onCreateTag}
        isCreatingTag={isCreatingTag}
      />

      <ImportSubscribersModal
        open={isImportOpen}
        onOpenChange={setIsImportOpen}
        onImported={refreshContacts}
      />

      <Dialog open={isImportHelpOpen} onOpenChange={setIsImportHelpOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Importing contacts</DialogTitle>
            <DialogDescription>
              Use a spreadsheet (.csv, .xls or .xlsx) with one row per contact.
            </DialogDescription>
          </DialogHeader>
          <ul className="list-disc space-y-1.5 pl-5 text-sm">
            <li>
              A <b>Phone</b> column is needed. Include the country code, or pick
              the country while importing.
            </li>
            <li>
              <b>First name</b>, <b>Last name</b> and <b>Tags</b> are optional.
              Separate tags with commas.
            </li>
            <li>
              Contacts already saved keep their tags; the file adds to them.
            </li>
            <li>Anyone who opted out stays opted out.</li>
          </ul>
          <DialogFooter>
            <Button variant="outline" onClick={downloadSample}>
              <Download className="size-4" />
              Download a sample file
            </Button>
            {canAdd && (
              <Button
                onClick={() => {
                  setIsImportHelpOpen(false);
                  setIsImportOpen(true);
                }}
              >
                <Upload className="size-4" />
                Import contacts
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <TagFormDialog
        open={tagDialog.open}
        tag={tagDialog.tag}
        isSaving={isSavingTag}
        onOpenChange={(open) =>
          !open && setTagDialog({ open: false, tag: null })
        }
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
            <AlertDialogTitle>
              Delete &quot;{deleteTagTarget?.name}&quot;?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {typeof deleteTagTarget?.contactCount === "number" &&
              deleteTagTarget.contactCount > 0
                ? `It comes off ${formatCount(deleteTagTarget.contactCount)} contact${deleteTagTarget.contactCount === 1 ? "" : "s"}.`
                : "No contacts have it."}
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
                // Stays open to show a refusal.
                event.preventDefault();
                if (deleteTagTarget) removeTag(deleteTagTarget);
              }}
            >
              {isDeletingTag && <Loader2 className="size-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <MakeRoomDialog open={isMakeRoomOpen} onOpenChange={setIsMakeRoomOpen} />

      <AlertDialog
        open={Boolean(setAsideAction)}
        onOpenChange={(open) => !open && setSetAsideAction(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {setAsideAction === "bring_back" ? "Bring back" : "Set aside"}{" "}
              {formatCount(selectedCount)} contact
              {selectedCount === 1 ? "" : "s"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {setAsideAction === "bring_back"
                ? "They join your sending list again, count toward your plan and get broadcasts and drips. Contacts set aside less than 15 days ago can't come back yet."
                : SET_ASIDE_EXPLAINER}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={isBulkRunning}
              onClick={(event) => {
                event.preventDefault();
                if (setAsideAction) runBulk(bulkPayload(setAsideAction));
              }}
            >
              {isBulkRunning && <Loader2 className="size-4 animate-spin" />}
              {setAsideAction === "bring_back" ? "Bring back" : "Set aside"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {deleteTarget?.kind === "one"
                ? `Delete ${contactTitle(deleteTarget.contact) || "this contact"}?`
                : `Delete ${formatCount(selectedCount)} contact${selectedCount === 1 ? "" : "s"}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>{DELETE_NOTE}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={isBulkRunning}
              onClick={(event) => {
                event.preventDefault();
                confirmDelete();
              }}
            >
              {isBulkRunning && <Loader2 className="size-4 animate-spin" />}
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
