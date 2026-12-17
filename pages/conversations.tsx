"use client";

import {
  ArrowLeft,
  Bot,
  Check,
  ChevronDown,
  ContactRound,
  Loader2,
  MessageSquareText,
  MoreHorizontal,
  Search,
  Send,
  SlidersHorizontal,
  Trash2,
  UserRound
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { AxiosError } from "axios";
import {
  InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient
} from "@tanstack/react-query";
import { Socket } from "socket.io-client";
import Link from "next/link";
import { useLiveReplyWindow } from "@/hooks/useLiveReplyWindow";
import { useRouter } from "next/router";
import { toast } from "sonner";

import {
  assignConversation,
  deleteConversation,
  getConversationContext,
  getConversationMessages,
  getConversations,
  markConversationRead,
  resumeConversationBot,
  updateConversationStatus
} from "@/client-api/functions/chat";
import { getTeam } from "@/client-api/functions/organizations";
import { getSubscriberById } from "@/client-api/functions/subscribers";
import {
  ChatMessage,
  Conversation,
  ConversationChannel,
  ConversationListResponse,
  ConversationMessagesResponse,
  ConversationMode,
  ConversationStatus
} from "@/client-api/types/chat.type";
import { useRealtimeSocket } from "@/components/app/RealtimeProvider";
import { useChatReadMarker } from "@/hooks/useChatReadMarker";
import { useAuthStore } from "@/stores/authStore";
import { useInboxUnreadStore } from "@/stores/inboxUnreadStore";
import { draftKey, useReplyDraftStore } from "@/stores/replyDraftStore";
import {
  ALL_WHATSAPP_NUMBERS,
  WhatsAppNumberSwitcher,
  useWhatsAppNumberContext
} from "@/components/whatsapp/WhatsAppNumberSwitcher";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { ContactAvatar } from "@/components/inbox/ContactAvatar";
import { useWorkspacePaused } from "@/lib/workspacePause";
import { QueryErrorState } from "@/components/shared/QueryErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import AppLayout from "@/layouts/AppLayout";
import {
  STATUS_DESCRIPTIONS,
  collectReactions,
  formatPhoneNumber,
  formatUntil,
  isReactionMessage,
  subscriberName,
  subscriberSubtitle,
  teammateHandlingChat,
  whatsappContactName
} from "@/lib/inbox";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";
import { MobileMenuButton } from "@/layouts/AppMenuContext";
import { PermissionGate } from "@/components/common/NoAccess";
import { ConversationDetails } from "@/components/inbox/ConversationDetails";
import { ConversationListItem } from "@/components/inbox/ConversationListItem";
import {
  botPausedUntil,
  channelOptions,
  formatDateTime,
  modeOptions,
  replyingLabel,
  statusClass,
  statusLabel,
  statusOptions
} from "@/components/inbox/conversationLabels";
import { MediaLightbox } from "@/components/inbox/MediaLightbox";
import { MessageThread } from "@/components/inbox/MessageThread";
import {
  ReplyComposer,
  ReplyComposerHandle
} from "@/components/inbox/ReplyComposer";
import {
  SendTemplateDialog,
  SendTemplateDialogHandle
} from "@/components/inbox/SendTemplateDialog";
import { useChatScroll } from "@/hooks/useChatScroll";
import { useKeepOpenChat } from "@/hooks/useKeepOpenChat";
import { useMinWidth } from "@/hooks/useMinWidth";
import {
  ThreadData,
  addThreadMessage,
  dropMatchingPendingReply,
  mergeLatestPage
} from "@/lib/pendingReplies";
import {
  INBOX_LIST_KEY,
  INBOX_LIST_PAGE_SIZE,
  INBOX_LIST_REFRESH_MS,
  ConversationPageParam,
  InboxListData,
  REMOVED_CHAT_TEXT,
  isGoneChatError,
  isGoneChatSocketMessage,
  isStaleListError,
  flattenConversationPages,
  nextConversationPage,
  updateConversationRows,
  withoutConversations
} from "@/lib/inboxList";
import {
  MessageMediaPreview,
  ReplyContext,
  getMessageMetaId,
  getReplyContext
} from "@/lib/inboxMessages";

const MD_BREAKPOINT = 768;

/** Remembers whether the chat details panel is open. */
const DETAILS_OPEN_KEY = "whatching:inbox-details-open";

/** The list searches this long after typing stops. */
const SEARCH_DEBOUNCE_MS = 300;

function ConversationsPageContent() {
  const queryClient = useQueryClient();
  const messageScrollRef = useRef<HTMLDivElement | null>(null);
  const olderMessagesRequestRef = useRef(false);
  const olderScrollSnapshotRef = useRef<{
    conversationId: string;
    height: number;
    top: number;
  } | null>(null);
  const selectedIdRef = useRef("");
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const requestMarkReadRef = useRef<(conversationId: string) => void>(
    () => undefined
  );
  const joinedConversationRef = useRef("");
  const replyContextCacheRef = useRef<Record<string, ReplyContext>>({});
  const realtimeTimersRef = useRef<
    Record<string, ReturnType<typeof setTimeout>>
  >({});
  const activeOrganization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const { numbers, selectedPhoneNumberId } = useWhatsAppNumberContext();
  const sharedSocket = useRealtimeSocket();
  const markChatReadInBadge = useInboxUnreadStore((state) => state.markRead);
  // Unsent text left in other chats, for "Draft:" in the list.
  const drafts = useReplyDraftStore((state) => state.drafts);
  const currentUserId = useAuthStore((state) => state.user?._id);
  // What's typed in the search box, and what the list searches for a
  // moment after typing stops (one request, not one per key).
  const [search, setSearch] = useState("");
  const [listSearch, setListSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(
      () => setListSearch(search.trim()),
      SEARCH_DEBOUNCE_MS
    );
    return () => clearTimeout(timer);
  }, [search]);
  // Deep link from elsewhere (e.g. a broadcast recipient): ?search=<phone>
  // prefills the search, and the first match opens.
  const searchRouter = useRouter();
  const linkedSearch =
    typeof searchRouter.query.search === "string"
      ? searchRouter.query.search
      : "";
  // From Contacts: ?contact= shows that contact's chats (newest first, any
  // number or status); ?startWith= opens "Start conversation" for them.
  const linkedContactId =
    typeof searchRouter.query.contact === "string"
      ? searchRouter.query.contact
      : "";
  const startWithContactId =
    typeof searchRouter.query.startWith === "string"
      ? searchRouter.query.startWith
      : "";
  // From the bell on Overview: ?conversation=<id> opens that chat.
  const linkedConversationId =
    typeof searchRouter.query.conversation === "string"
      ? searchRouter.query.conversation
      : "";
  useEffect(() => {
    if (!linkedSearch) return;
    // Searched at once, and the first match opens.
    setSearch(linkedSearch);
    setListSearch(linkedSearch.trim());
    setSelectedId("");
    setIsSelectionDeliberate(false);
  }, [linkedSearch]);
  const [status, setStatus] = useState<ConversationStatus | "all">("all");
  const [channel, setChannel] = useState<ConversationChannel | "all">("all");
  const [mode, setMode] = useState<ConversationMode | "all">("all");
  const [assignedTo, setAssignedTo] = useState("all");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [pendingEscalation, setPendingEscalation] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [replyTarget, setReplyTarget] = useState<ChatMessage | null>(null);
  const [previewMedia, setPreviewMedia] = useState<MessageMediaPreview | null>(
    null
  );
  // Whether the details panel is open on wide screens, remembered.
  const [detailsOpen, setDetailsOpenState] = useState(false);
  useEffect(() => {
    try {
      setDetailsOpenState(
        window.localStorage.getItem(DETAILS_OPEN_KEY) === "1"
      );
    } catch {
      // Storage blocked: start closed.
    }
  }, []);
  const setDetailsOpen = (open: boolean) => {
    setDetailsOpenState(open);
    try {
      window.localStorage.setItem(DETAILS_OPEN_KEY, open ? "1" : "0");
    } catch {
      // Storage blocked: it just isn't remembered.
    }
  };
  const [isMobileDetailsOpen, setIsMobileDetailsOpen] = useState(false);
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);
  // Whether the person picked the open chat themselves (clicked its row or
  // used the chat), rather than it being auto-selected after a filter
  // change. Only a chat they picked is marked read.
  const [isSelectionDeliberate, setIsSelectionDeliberate] = useState(false);
  const isDesktop = useMinWidth(MD_BREAKPOINT);
  const [listSummary, setListSummary] = useState<
    ConversationListResponse["data"]["summary"] | null
  >(null);
  const [isDeleteConversationOpen, setIsDeleteConversationOpen] =
    useState(false);
  const templateDialogRef = useRef<SendTemplateDialogHandle | null>(null);
  const composerRef = useRef<ReplyComposerHandle | null>(null);

  // From Contacts with no chat yet: open "Start conversation" for them.
  const startWithHandledRef = useRef("");
  useEffect(() => {
    if (
      !startWithContactId ||
      startWithHandledRef.current === startWithContactId
    )
      return;
    startWithHandledRef.current = startWithContactId;
    void getSubscriberById(startWithContactId)
      .then((response) => {
        const contact = response.data.subscriber;
        templateDialogRef.current?.open({
          mode: "contact",
          contact: {
            id: contact._id,
            search: contact.phoneNumber || contact.firstName || ""
          },
          fresh: true
        });
      })
      .catch(() => toast.error("That contact couldn't be found."))
      .finally(() =>
        searchRouter.replace("/conversations", undefined, { shallow: true })
      );
  }, [searchRouter, startWithContactId]);
  // Changing a filter closes the open chat; a search doesn't.
  const filterKey = useMemo(
    () =>
      JSON.stringify({
        channel,
        status,
        mode,
        subscriberId: linkedContactId || undefined,
        phoneNumberId:
          !linkedContactId &&
          channel !== "instagram" &&
          selectedPhoneNumberId !== ALL_WHATSAPP_NUMBERS
            ? selectedPhoneNumberId
            : undefined,
        assignedTo: assignedTo === "all" ? undefined : assignedTo,
        unreadOnly,
        pendingEscalation
      }),
    [
      channel,
      status,
      mode,
      assignedTo,
      unreadOnly,
      pendingEscalation,
      selectedPhoneNumberId,
      linkedContactId
    ]
  );

  const listParams = useMemo(
    () => ({
      limit: INBOX_LIST_PAGE_SIZE,
      search: listSearch,
      channel,
      status,
      mode,
      subscriberId: linkedContactId || undefined,
      phoneNumberId:
        !linkedContactId &&
        channel !== "instagram" &&
        selectedPhoneNumberId !== ALL_WHATSAPP_NUMBERS
          ? selectedPhoneNumberId
          : undefined,
      assignedTo: assignedTo === "all" ? undefined : assignedTo,
      unreadOnly,
      pendingEscalation
    }),
    [
      listSearch,
      channel,
      status,
      mode,
      assignedTo,
      unreadOnly,
      pendingEscalation,
      selectedPhoneNumberId,
      linkedContactId
    ]
  );

  // Each inbox action has its own grant; a view-only agent can read but not
  // reply, assign, change status, or delete. All false while loading.
  const { can, isOwner, role } = useCurrentMembership();
  // As the top banner reads it, for the empty inbox's words.
  const integration = useOrganizationStore((state) => state.integration);
  const isWhatsAppConnected =
    ((can("integrations:view") ? integration?.state : undefined) ||
      activeOrganization?.metaConfig?.status) === "ready";
  const hasReplyAccess = can("conversations:reply");
  // Paused by a Whatching admin: replies and templates would only get a 403.
  const isPaused = useWorkspacePaused();
  const canAssign = can("conversations:assign");
  const canManageStatus = can("conversations:manage_status");
  const canDeleteConversation = canManageStatus;

  // From Contacts: who the chats are with, even when there are none yet.
  const { data: linkedContactData } = useQuery({
    queryKey: ["subscriber", linkedContactId],
    queryFn: () => getSubscriberById(linkedContactId),
    enabled: Boolean(activeOrganization?._id && linkedContactId)
  });
  const linkedContact = linkedContactId
    ? linkedContactData?.data.subscriber || null
    : null;

  const { data: teamData } = useQuery({
    queryKey: ["team", activeOrganization?._id],
    queryFn: getTeam,
    enabled: Boolean(activeOrganization?._id) && can("team:view")
  });

  // Pages load as the list scrolls, and stay on screen while the next one
  // loads. A refresh reloads every loaded page, so the top stays current.
  const listQueryKey = useMemo(
    () => [
      "conversations",
      activeOrganization?._id,
      INBOX_LIST_KEY,
      listParams
    ],
    [activeOrganization?._id, listParams]
  );
  const {
    data: conversationPages,
    isFetching: isConversationsFetching,
    isFetchingNextPage: isFetchingMoreConversations,
    isLoading: isConversationsLoading,
    isError: isConversationsError,
    hasNextPage: hasMoreConversations,
    fetchNextPage: fetchMoreConversations,
    error: conversationsError,
    errorUpdatedAt: conversationsErrorAt,
    isFetchNextPageError: isMoreConversationsError,
    isRefetchError: isConversationsRefetchError
  } = useInfiniteQuery({
    queryKey: listQueryKey,
    queryFn: ({ pageParam }) =>
      getConversations({ ...listParams, ...pageParam }),
    initialPageParam: {} as ConversationPageParam,
    getNextPageParam: nextConversationPage,
    enabled: Boolean(activeOrganization?._id),
    staleTime: 30_000
  });
  const loadedConversations = useMemo(
    () => flattenConversationPages(conversationPages),
    [conversationPages]
  );
  /** Changes loaded rows in place (null drops one), before the server says so. */
  const updateListRows = useCallback(
    (update: (conversation: Conversation) => Conversation | null) =>
      queryClient.setQueriesData<InboxListData>(
        {
          queryKey: ["conversations", activeOrganization?._id, INBOX_LIST_KEY]
        },
        (current) => updateConversationRows(current, update)
      ),
    [activeOrganization?._id, queryClient]
  );

  useEffect(() => {
    setSelectedId("");
    setIsSelectionDeliberate(false);
  }, [filterKey]);

  // Chats closed on the server (their contact was deleted), from the live
  // event or found missing on opening: out of every list and the badge,
  // and an open one closes with a quiet note instead of red errors.
  const closeGoneChats = useCallback(
    (conversationIds: string[]) => {
      const orgId = activeOrganization?._id;
      const ids = new Set(conversationIds.filter(Boolean));
      if (!orgId || !ids.size) return;
      // Out of the lists first, so the next chat that opens on its own
      // isn't the gone one again.
      queryClient.setQueriesData({ queryKey: ["conversations"] }, (data) =>
        withoutConversations(data, ids)
      );
      ids.forEach((id) => {
        useInboxUnreadStore.getState().markRead(orgId, id);
        queryClient.removeQueries({
          queryKey: ["conversation-messages", orgId, id]
        });
        queryClient.removeQueries({
          queryKey: ["conversation-context", orgId, id]
        });
      });
      if (ids.has(selectedIdRef.current)) {
        selectedIdRef.current = "";
        setSelectedId("");
        setIsSelectionDeliberate(false);
        toast(REMOVED_CHAT_TEXT);
      }
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
    },
    [activeOrganization?._id, queryClient]
  );

  // A later page's cursor the server no longer accepts ("This list is out
  // of date"): start the list again from the top, once per error.
  const resetErrorAtRef = useRef(0);
  useEffect(() => {
    const isLaterPage =
      isMoreConversationsError ||
      (isConversationsRefetchError &&
        (conversationPages?.pages.length || 0) > 1);
    if (!isLaterPage || !isStaleListError(conversationsError)) return;
    if (resetErrorAtRef.current === conversationsErrorAt) return;
    resetErrorAtRef.current = conversationsErrorAt;
    void queryClient.resetQueries({ queryKey: listQueryKey, exact: true });
  }, [
    conversationPages?.pages.length,
    conversationsError,
    conversationsErrorAt,
    isConversationsRefetchError,
    isMoreConversationsError,
    listQueryKey,
    queryClient
  ]);

  // Counts come with the first page; keep the last ones while the next
  // filter loads so the badges don't flicker.
  const firstPageSummary = conversationPages?.pages[0]?.data.summary;
  useEffect(() => {
    if (firstPageSummary) setListSummary(firstPageSummary);
  }, [firstPageSummary]);

  const { data: contextData } = useQuery({
    queryKey: ["conversation-context", activeOrganization?._id, selectedId],
    queryFn: () => getConversationContext(selectedId),
    enabled: Boolean(activeOrganization?._id && selectedId)
  });

  // The API filters by channel, so every loaded row belongs to this tab.
  // The open chat stays even once it stops matching a filter (Unread once
  // it's read), so it doesn't vanish while it's being read.
  const conversations = useKeepOpenChat(
    loadedConversations,
    selectedId,
    contextData?.data.conversation,
    JSON.stringify(listParams)
  );
  // From Contacts: the contact's WhatsApp chats, one per number.
  const contactWhatsAppChats = linkedContactId
    ? conversations.filter(
        (conversation) => conversation.channel === "whatsapp"
      )
    : [];
  const selectedConversation =
    conversations.find((conversation) => conversation._id === selectedId) ||
    null;
  const linkedContactName = conversations[0]
    ? subscriberName(conversations[0])
    : linkedContact
      ? whatsappContactName(linkedContact)
      : "this contact";
  // A WhatsApp contact can be sent a template to start a chat.
  const canStartWithLinkedContact =
    Boolean(
      linkedContact &&
        (linkedContact.phoneNumber ||
          linkedContact.waId ||
          linkedContact.whatsappUsername)
    ) && can("templates:send");

  const selectConversation = (conversationId: string) => {
    setSelectedId(conversationId);
    setIsSelectionDeliberate(Boolean(conversationId));
  };

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  // Opened once per link; picking another chat afterwards is kept.
  const linkedConversationHandledRef = useRef("");
  useEffect(() => {
    if (
      !linkedConversationId ||
      linkedConversationHandledRef.current === linkedConversationId
    )
      return;
    linkedConversationHandledRef.current = linkedConversationId;
    setSelectedId(linkedConversationId);
    setIsSelectionDeliberate(true);
  }, [linkedConversationId]);

  // With nothing open (first visit, or a filter just changed), wide
  // screens open the first chat. An open chat stays open, even when a
  // search leaves it out of the list.
  useEffect(() => {
    if (selectedId) return;
    // Phones show the list or a chat, never both, so nothing opens on its
    // own there -- except a ?search= deep link, which asks for that chat.
    if (
      !isDesktop &&
      !(linkedSearch && listSearch === linkedSearch.trim()) &&
      !linkedContactId
    )
      return;
    if (!conversations[0]) return;
    setSelectedId(conversations[0]._id);
    setIsSelectionDeliberate(false);
  }, [
    conversations,
    isDesktop,
    linkedContactId,
    linkedSearch,
    listSearch,
    selectedId
  ]);

  // The next page starts loading a screen before the end of the list. While
  // a refresh runs it waits; the observer is made again after it, and fires
  // at once if the end is still near.
  useEffect(() => {
    const sentinel = listEndRef.current;
    const root = listScrollRef.current;
    // After a failed page it waits for "Try again" instead of retrying on
    // its own.
    if (
      !sentinel ||
      !root ||
      !hasMoreConversations ||
      isConversationsFetching ||
      isMoreConversationsError
    )
      return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void fetchMoreConversations();
      },
      { root, rootMargin: "0px 0px 100% 0px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    fetchMoreConversations,
    hasMoreConversations,
    isConversationsFetching,
    isMoreConversationsError
  ]);

  const {
    data: messagesData,
    isLoading: isMessagesLoading,
    isError: isMessagesError,
    error: messagesError,
    isFetchingNextPage: isFetchingOlderMessages,
    hasNextPage: hasOlderMessages,
    fetchNextPage: fetchOlderMessages
  } = useInfiniteQuery({
    queryKey: ["conversation-messages", activeOrganization?._id, selectedId],
    queryFn: ({ pageParam }) =>
      getConversationMessages({
        conversationId: selectedId,
        before: pageParam,
        limit: 30
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) =>
      lastPage.pagination.hasMore ? lastPage.pagination.nextCursor : undefined,
    enabled: Boolean(activeOrganization?._id && selectedId),
    // Kept current by the live updates and by refreshLatestMessages (when a
    // chat opens, after a send, on reconnect), which fetch only the newest
    // page. Going stale would load every page again, all at once.
    staleTime: Infinity
  });

  // A chat that's gone by the time it opens (its contact was deleted on
  // another device, or the live event was missed).
  useEffect(() => {
    if (selectedId && isMessagesError && isGoneChatError(messagesError)) {
      closeGoneChats([selectedId]);
    }
  }, [closeGoneChats, isMessagesError, messagesError, selectedId]);

  // The newest messages again, merged into the chat as loaded: one request,
  // and only changed messages redraw. A cached chat shows at once.
  const refreshLatestMessages = useCallback(
    async (orgId: string, conversationId: string) => {
      const key = ["conversation-messages", orgId, conversationId];
      // Not loaded yet: its own first load is on the way.
      if (!queryClient.getQueryData<ThreadData>(key)) return;
      try {
        const fresh = await getConversationMessages({
          conversationId,
          before: null,
          limit: 30
        });
        const merged = mergeLatestPage(
          queryClient.getQueryData<ThreadData>(key),
          fresh
        );
        if (merged) queryClient.setQueryData<ThreadData>(key, merged);
        else await queryClient.invalidateQueries({ queryKey: key });
      } catch (error) {
        // Gone (its contact was deleted): close it. Otherwise the next
        // update tries again.
        if (isGoneChatError(error)) closeGoneChats([conversationId]);
      }
    },
    [closeGoneChats, queryClient]
  );

  const invalidateConversations = async () => {
    const orgId = activeOrganization?._id;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["conversations"] }),
      orgId && selectedIdRef.current
        ? refreshLatestMessages(orgId, selectedIdRef.current)
        : null,
      queryClient.invalidateQueries({ queryKey: ["conversation-context"] })
    ]);
  };

  const loadOlderMessages = useCallback(async () => {
    const container = messageScrollRef.current;
    if (
      !container ||
      !hasOlderMessages ||
      isFetchingOlderMessages ||
      olderMessagesRequestRef.current
    ) {
      return;
    }

    olderMessagesRequestRef.current = true;
    // Where they are now; the older messages go in above, and the layout
    // effect below puts them back here before the screen is drawn.
    olderScrollSnapshotRef.current = {
      conversationId: selectedId,
      height: container.scrollHeight,
      top: container.scrollTop
    };

    try {
      await fetchOlderMessages();
    } finally {
      requestAnimationFrame(() => {
        olderMessagesRequestRef.current = false;
      });
    }
  }, [
    fetchOlderMessages,
    hasOlderMessages,
    isFetchingOlderMessages,
    selectedId
  ]);

  useEffect(() => {
    const orgId = activeOrganization?._id;
    const socket = sharedSocket;
    if (!orgId || !socket) return;
    socketRef.current = socket;

    // The list refreshes at most once a second, however many chats are busy
    // (a broadcast updates hundreds at once); rows already loaded change in
    // place from each update, so previews and badges don't wait for it.
    const scheduleListRefresh = () => {
      if (realtimeTimersRef.current.list) return;
      realtimeTimersRef.current.list = setTimeout(() => {
        delete realtimeTimersRef.current.list;
        queryClient.invalidateQueries({ queryKey: ["conversations"] });
      }, INBOX_LIST_REFRESH_MS);
    };
    // The open chat's messages and details, a moment after its last update.
    const pendingChatRefresh: Record<
      string,
      { messages: boolean; context: boolean }
    > = {};
    const scheduleRealtimeRefresh = (
      conversationId?: string,
      options: { messages?: boolean; context?: boolean } = {}
    ) => {
      scheduleListRefresh();
      if (!conversationId || conversationId !== selectedIdRef.current) return;
      const pending = (pendingChatRefresh[conversationId] ||= {
        messages: false,
        context: false
      });
      pending.messages ||= options.messages !== false;
      pending.context ||= Boolean(options.context);
      const key = `chat:${conversationId}`;
      if (realtimeTimersRef.current[key]) {
        clearTimeout(realtimeTimersRef.current[key]);
      }
      realtimeTimersRef.current[key] = setTimeout(() => {
        delete realtimeTimersRef.current[key];
        const { messages, context } = pending;
        delete pendingChatRefresh[conversationId];
        if (conversationId !== selectedIdRef.current) return;
        if (messages) void refreshLatestMessages(orgId, conversationId);
        if (context) {
          queryClient.invalidateQueries({
            queryKey: ["conversation-context", orgId, conversationId]
          });
        }
      }, 300);
    };

    // The app-wide connection joins the workspace itself; the open chat is
    // joined here, again after every reconnect. A reconnect may have missed
    // events, so everything on screen is refreshed then.
    let hasConnected = socket.connected;
    const handleConnect = () => {
      if (selectedIdRef.current) {
        socket.emit("conversation:join", {
          orgId,
          conversationId: selectedIdRef.current
        });
        joinedConversationRef.current = selectedIdRef.current;
      }
      if (hasConnected) {
        scheduleRealtimeRefresh(selectedIdRef.current || undefined, {
          context: true
        });
      }
      hasConnected = true;
    };
    const refreshConversation =
      (options: { messages?: boolean; context?: boolean }) =>
      (payload: { conversation?: Conversation; conversationId?: string }) => {
        if (payload.conversation?._id) {
          const conversation = payload.conversation;
          updateListRows((row) =>
            row._id === conversation._id ? conversation : row
          );
        }
        scheduleRealtimeRefresh(
          payload.conversationId || payload.conversation?._id,
          options
        );
      };

    const handleMessageCreated = (payload: {
      conversationId?: string;
      message?: ChatMessage;
    }) => {
      const incomingMessage = payload.message;
      if (payload.conversationId && incomingMessage) {
        // Our own reply may already show as pending; this copy replaces it.
        queryClient.setQueryData<ThreadData>(
          ["conversation-messages", orgId, payload.conversationId],
          (current) =>
            addThreadMessage(
              dropMatchingPendingReply(current, incomingMessage),
              incomingMessage
            )
        );
        // A customer message in the open chat: it's being read right now.
        if (
          payload.conversationId === selectedIdRef.current &&
          incomingMessage.direction === "inbound"
        ) {
          requestMarkReadRef.current(payload.conversationId);
        }
      }
      scheduleRealtimeRefresh(payload.conversationId, { messages: false });
    };

    const handleMessageUpdated = (payload: {
      conversationId?: string;
      message?: ChatMessage;
    }) => {
      if (payload.conversationId && payload.message) {
        const updatedMessage = payload.message;
        queryClient.setQueryData<InfiniteData<ConversationMessagesResponse>>(
          ["conversation-messages", orgId, payload.conversationId],
          (current) => {
            if (!current) return current;
            return {
              ...current,
              pages: current.pages.map((page) => ({
                ...page,
                data: {
                  ...page.data,
                  messages: page.data.messages.map((message) =>
                    message._id === updatedMessage._id
                      ? updatedMessage
                      : message
                  )
                }
              }))
            };
          }
        );
      }
      scheduleRealtimeRefresh(payload.conversationId, { messages: false });
    };

    const handleSocketError = (payload: { message?: string }) => {
      // Opening a chat the server already closed: it's gone, not an error.
      if (isGoneChatSocketMessage(payload.message)) {
        if (selectedIdRef.current) closeGoneChats([selectedIdRef.current]);
        return;
      }
      if (payload.message) toast.error(payload.message);
    };
    const handleConversationRemoved = (payload: {
      conversationIds?: string[];
    }) => closeGoneChats(payload.conversationIds || []);

    // The connection is shared with the rest of the app, so on the way out
    // only this page's listeners (and its open chat) are removed.
    const handlers: Array<[string, Parameters<Socket["on"]>[1]]> = [
      ["connect", handleConnect],
      [
        "conversation.updated",
        refreshConversation({ messages: false, context: true })
      ],
      [
        "conversation.read",
        refreshConversation({ messages: false, context: true })
      ],
      ["conversation.escalated", refreshConversation({ context: true })],
      ["conversation.agent_takeover", refreshConversation({ context: true })],
      ["conversation.bot_resumed", refreshConversation({ context: true })],
      ["message.created", handleMessageCreated],
      ["message.updated", handleMessageUpdated],
      ["socket.error", handleSocketError],
      ["conversation.removed", handleConversationRemoved]
    ];
    handlers.forEach(([event, handler]) => socket.on(event, handler));

    return () => {
      Object.values(realtimeTimersRef.current).forEach(clearTimeout);
      realtimeTimersRef.current = {};
      handlers.forEach(([event, handler]) => socket.off(event, handler));
      if (joinedConversationRef.current) {
        socket.emit("conversation:leave", {
          orgId,
          conversationId: joinedConversationRef.current
        });
        joinedConversationRef.current = "";
      }
      socketRef.current = null;
    };
  }, [
    activeOrganization?._id,
    closeGoneChats,
    queryClient,
    refreshLatestMessages,
    sharedSocket,
    updateListRows
  ]);

  useEffect(() => {
    const orgId = activeOrganization?._id;
    const socket = socketRef.current;
    if (!orgId || !socket) return;
    if (joinedConversationRef.current) {
      socket.emit("conversation:leave", {
        orgId,
        conversationId: joinedConversationRef.current
      });
      joinedConversationRef.current = "";
    }
    if (selectedId) {
      socket.emit("conversation:join", { orgId, conversationId: selectedId });
      joinedConversationRef.current = selectedId;
      // A chat opened before shows at once; its newest messages load in.
      void refreshLatestMessages(orgId, selectedId);
    }
  }, [
    activeOrganization?._id,
    refreshLatestMessages,
    selectedId,
    sharedSocket
  ]);

  const { mutate: markRead } = useMutation({
    mutationFn: markConversationRead,
    // Runs in the background; a failed one is tried again on the next
    // message or visit, so no error toast.
    meta: { showToast: false },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
      queryClient.invalidateQueries({ queryKey: ["conversation-context"] });
    }
  });

  // Marking read: once when a chat they picked opens, and again for each
  // new customer message while it's open -- but only while they can see
  // it (see useChatReadMarker). The row and the nav badge clear at once.
  const markReadNow = useCallback(
    (conversationId: string) => {
      updateListRows((conversation) =>
        conversation._id === conversationId && conversation.unreadCount > 0
          ? { ...conversation, unreadCount: 0 }
          : conversation
      );
      if (activeOrganization?._id) {
        markChatReadInBadge(activeOrganization._id, conversationId);
      }
      markRead(conversationId);
    },
    [activeOrganization?._id, markChatReadInBadge, markRead, updateListRows]
  );

  const requestMarkRead = useChatReadMarker({
    selectedId,
    isSelectionDeliberate,
    onMarkRead: markReadNow
  });

  useEffect(() => {
    requestMarkReadRef.current = requestMarkRead;
  }, [requestMarkRead]);

  // Opening a chat they picked (or a refresh showing it has new messages).
  useEffect(() => {
    if (
      isSelectionDeliberate &&
      selectedConversation &&
      selectedConversation.unreadCount > 0
    ) {
      requestMarkRead(selectedConversation._id);
    }
  }, [isSelectionDeliberate, requestMarkRead, selectedConversation]);

  const { mutate: assignMutate, isPending: isAssigning } = useMutation({
    mutationFn: assignConversation,
    meta: { showToast: false },
    onSuccess: async () => {
      toast.success("Assignment changed.");
      await invalidateConversations();
    },
    onError: (error: AxiosError<{ message?: string }>) => {
      toast.error(
        error.response?.data?.message ||
          "The chat could not be assigned. Try again."
      );
    }
  });

  const { mutate: updateStatusMutate, isPending: isUpdatingStatus } =
    useMutation({
      mutationFn: updateConversationStatus,
      meta: { showToast: false },
      onSuccess: async () => {
        toast.success("Status changed.");
        await invalidateConversations();
      },
      onError: (error: AxiosError<{ message?: string }>) => {
        toast.error(
          error.response?.data?.message ||
            "The status could not be changed. Try again."
        );
      }
    });

  const { mutate: resumeBotMutate, isPending: isResumingBot } = useMutation({
    mutationFn: resumeConversationBot,
    meta: { showToast: false },
    onSuccess: async () => {
      toast.success("The bot is replying in this chat again.");
      await invalidateConversations();
    },
    onError: (error: AxiosError<{ message?: string }>) => {
      toast.error(
        error.response?.data?.message || "The bot could not be resumed."
      );
    }
  });

  const {
    mutate: deleteConversationMutate,
    isPending: isDeletingConversation
  } = useMutation({
    mutationFn: deleteConversation,
    meta: { showToast: false },
    onSuccess: async (_data, conversationId) => {
      toast.success("Conversation deleted.");
      setIsDeleteConversationOpen(false);
      // Drop it from every cached list first. Clearing the selection while
      // it's still in the list lets the auto-select effect pick the deleted
      // chat right back up and fetch it -- straight into a 404.
      queryClient.setQueriesData<ConversationListResponse>(
        { queryKey: ["conversations"] },
        (current) =>
          current?.data?.conversations
            ? {
                ...current,
                data: {
                  ...current.data,
                  conversations: current.data.conversations.filter(
                    (conversation) => conversation._id !== conversationId
                  )
                }
              }
            : current
      );
      updateListRows((conversation) =>
        conversation._id === conversationId ? null : conversation
      );
      if (selectedIdRef.current === conversationId) {
        setSelectedId("");
      }
      await invalidateConversations();
    },
    onError: (error: AxiosError<{ message?: string }>) => {
      toast.error(
        error.response?.data?.message || "Conversation could not be deleted."
      );
    }
  });

  const team = teamData?.data.team || [];
  const assigneeOptions = team.filter((member) => member.status === "active");
  const messages = useMemo(() => {
    const uniqueMessages = new Map<string, ChatMessage>();
    messagesData?.pages
      .slice()
      .reverse()
      .flatMap((page) => page.data.messages || [])
      .forEach((message) => uniqueMessages.set(message._id, message));
    return Array.from(uniqueMessages.values());
  }, [messagesData?.pages]);
  const latestMessageId = messages[messages.length - 1]?._id || "";
  const oldestMessageId = messages[0]?._id || "";
  // Older messages went in above: keep the same message under their eyes,
  // before the screen is drawn (no jump, no flash).
  useLayoutEffect(() => {
    const snapshot = olderScrollSnapshotRef.current;
    const container = messageScrollRef.current;
    if (!snapshot || !container) return;
    olderScrollSnapshotRef.current = null;
    if (snapshot.conversationId !== selectedId) return;
    container.scrollTop =
      container.scrollHeight - snapshot.height + snapshot.top;
  }, [oldestMessageId, selectedId]);
  const chatScroll = useChatScroll({
    scrollRef: messageScrollRef,
    conversationId: selectedId,
    latestMessageId
  });
  const messagesById = useMemo(() => {
    const byId = new Map<string, ChatMessage>();
    const byMetaId = new Map<string, ChatMessage>();
    messages.forEach((message) => {
      byId.set(message._id, message);
      const metaId = getMessageMetaId(message);
      if (metaId) byMetaId.set(metaId, message);
    });
    return { byId, byMetaId };
  }, [messages]);
  // Reactions show on the message they react to; only a reaction to a
  // message that isn't loaded keeps its own line in the thread.
  const reactions = useMemo(() => collectReactions(messages), [messages]);
  const threadMessages = useMemo(
    () =>
      messages.filter((message) => {
        if (!isReactionMessage(message)) return true;
        const target = message.payload.reaction?.reactedToMetaMessageId;
        return !target || !messagesById.byMetaId.has(target);
      }),
    [messages, messagesById]
  );
  useEffect(() => {
    messages.forEach((message) => {
      const replyContext = getReplyContext(message);
      if (replyContext)
        replyContextCacheRef.current[message._id] = replyContext;
    });
  }, [messages]);
  const contextConversation =
    contextData?.data.conversation || selectedConversation;
  const conversationSenderPhoneNumberId =
    contextConversation?.whatsappSender?.phoneNumberId;
  // The chat's number is also used in the WhatsApp Business app.
  const chatIsAppNumber =
    contextConversation?.channel === "whatsapp" &&
    Boolean(
      numbers.find(
        (number) => number.phoneNumberId === conversationSenderPhoneNumberId
      )?.coexistenceEnabled
    );
  // A reply from the phone pauses the bot for an hour.
  const phoneReplyPausedUntil =
    contextConversation &&
    contextConversation.mode === "agent_manual" &&
    contextConversation.takeoverState?.manualTakeoverSource ===
      "whatsapp_business_app"
      ? botPausedUntil(contextConversation)
      : null;
  // Closes on screen when expiresAt passes, not only on the next reload.
  const replyWindow = useLiveReplyWindow(contextConversation?.replyWindow);
  const isReplyWindowClosed = Boolean(replyWindow && !replyWindow.isOpen);
  // Agents can't reply on a teammate's chat; say so before they type.
  const handlingTeammate = teammateHandlingChat({
    role,
    currentUserId,
    assignedTo: contextConversation?.assignedTo
  });
  const canReply = Boolean(
    hasReplyAccess &&
      replyWindow?.isOpen &&
      selectedId &&
      !isPaused &&
      !handlingTeammate
  );
  const isInstagramConversation = contextConversation?.channel === "instagram";
  const canSendTemplate =
    contextConversation?.channel === "whatsapp" && can("templates:send");

  // Stable, so the chat's messages don't all redraw with each render.
  const selectReplyTarget = useCallback((message: ChatMessage) => {
    setReplyTarget(message);
    composerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (
      !selectedId ||
      isMessagesLoading ||
      isFetchingOlderMessages ||
      !hasOlderMessages ||
      !messages.length
    ) {
      return;
    }

    const frame = requestAnimationFrame(() => {
      const container = messageScrollRef.current;
      if (!container) return;

      const hasScrollableHistory =
        container.scrollHeight > container.clientHeight + 24;
      if (!hasScrollableHistory) {
        void loadOlderMessages();
      }
    });

    return () => cancelAnimationFrame(frame);
  }, [
    hasOlderMessages,
    isFetchingOlderMessages,
    isMessagesLoading,
    loadOlderMessages,
    messages.length,
    selectedId
  ]);

  useEffect(() => {
    setReplyTarget(null);
  }, [selectedId]);

  // Shared between the desktop hover-collapse aside (xl and up) and the
  // mobile/tablet Dialog fallback below it -- same content, two surfaces.
  const renderConversationDetails = (onClose?: () => void) => {
    if (!contextConversation) return null;
    return (
      <ConversationDetails
        conversation={contextConversation}
        context={contextData?.data}
        onClose={onClose}
      />
    );
  };

  // Which number a chat is on matters only when several are listed.
  const showsSenderNumber =
    numbers.length > 1 && selectedPhoneNumberId === ALL_WHATSAPP_NUMBERS;

  const activeFilterCount = [
    status !== "all",
    mode !== "all",
    assignedTo !== "all",
    unreadOnly,
    pendingEscalation
  ].filter(Boolean).length;

  const renderCountBadge = (count: number | undefined, active: boolean) =>
    count ? (
      <span
        className={cn(
          "rounded-full px-1.5 text-[10px] font-semibold",
          active ? "bg-white/25" : "bg-primary/10 text-primary"
        )}
      >
        {count}
      </span>
    ) : null;

  // The toolbar on wide screens and the "Filters" sheet on phones.
  const renderFilterControls = ({ stacked = false } = {}) => (
    <>
      <Select
        value={status}
        onValueChange={(value) => {
          setStatus(value as ConversationStatus | "all");
        }}
      >
        <SelectTrigger className={cn("h-10", stacked ? "w-full" : "w-[150px]")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {statusOptions.map((option) => (
            <SelectItem
              key={option.value}
              value={option.value}
              title={
                option.value === "all"
                  ? undefined
                  : STATUS_DESCRIPTIONS[option.value]
              }
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={mode}
        onValueChange={(value) => {
          setMode(value as ConversationMode | "all");
        }}
      >
        <SelectTrigger className={cn("h-10", stacked ? "w-full" : "w-[160px]")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {modeOptions.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={assignedTo}
        onValueChange={(value) => {
          setAssignedTo(value);
        }}
      >
        <SelectTrigger className={cn("h-10", stacked ? "w-full" : "w-[170px]")}>
          <SelectValue placeholder="Assignee" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All agents</SelectItem>
          {assigneeOptions.map((member) => (
            <SelectItem key={member.userId._id} value={member.userId._id}>
              {member.userId.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <div className={cn("flex gap-2", stacked && "grid grid-cols-2")}>
        <Button
          type="button"
          size={stacked ? "default" : "sm"}
          variant={unreadOnly ? "default" : "outline"}
          onClick={() => {
            setUnreadOnly((value) => !value);
          }}
        >
          Unread
          {renderCountBadge(listSummary?.unread, unreadOnly)}
        </Button>
        <Button
          type="button"
          size={stacked ? "default" : "sm"}
          variant={pendingEscalation ? "default" : "outline"}
          title={STATUS_DESCRIPTIONS.pending}
          onClick={() => {
            setPendingEscalation((value) => !value);
          }}
        >
          Waiting for a person
          {renderCountBadge(listSummary?.escalations, pendingEscalation)}
        </Button>
      </div>
    </>
  );

  return (
    <AppLayout hideHeader fullBleed>
      <div className="flex h-dvh min-h-0 flex-col overflow-hidden p-3">
        {/* On phones an open chat takes the whole screen, so the header and
            filters step aside until the back arrow is used. */}
        <section
          className={cn(
            "mb-3 flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-lg bg-white p-3 shadow-xs",
            selectedId && "max-md:hidden"
          )}
        >
          <div className="flex min-w-0 items-center gap-2">
            <MobileMenuButton className="-ml-1" />
            <div className="min-w-0">
              <p className="font-heading text-lg font-semibold">
                Conversations
              </p>
              <p className="text-xs text-muted-foreground">
                All your WhatsApp and Instagram conversations in one place.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Starting a chat sends a template, so it needs Templates → Send. */}
            {can("templates:send") && (
              <Button
                type="button"
                disabled={isPaused}
                onClick={() =>
                  templateDialogRef.current?.open({
                    mode: "contact",
                    fresh: true
                  })
                }
              >
                <ContactRound className="size-4" />
                Start conversation
              </Button>
            )}
            {channel !== "instagram" && (
              <div className="hidden md:block">
                <WhatsAppNumberSwitcher showManage />
              </div>
            )}
          </div>
        </section>
        <section
          className={cn(
            "mb-3 flex shrink-0 flex-wrap items-center gap-2 rounded-lg bg-white p-2 shadow-xs",
            selectedId && "max-md:hidden"
          )}
        >
          <div className="grid min-w-0 flex-1 grid-cols-3 gap-1 rounded-xl bg-muted p-1 md:min-w-[220px] md:flex-none">
            {channelOptions.map((option) => {
              const Icon = option.icon;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    setChannel(option.value);
                  }}
                  className={cn(
                    "flex cursor-pointer items-center justify-center gap-1 rounded-lg px-2 py-2 text-xs font-medium text-muted-foreground transition",
                    channel === option.value &&
                      "bg-white text-foreground shadow-xs"
                  )}
                >
                  <Icon className="size-3.5" />
                  {option.label}
                </button>
              );
            })}
          </div>

          <div className="hidden md:contents">{renderFilterControls()}</div>

          <Button
            type="button"
            variant="outline"
            className="h-10 md:hidden"
            onClick={() => setIsMobileFiltersOpen(true)}
          >
            <SlidersHorizontal className="size-4" />
            Filters
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-primary px-1.5 text-[10px] text-primary-foreground">
                {activeFilterCount}
              </span>
            )}
          </Button>
        </section>

        <section className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] overflow-hidden rounded-xl bg-white shadow-xs md:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)_auto]">
          <aside
            className={cn(
              "flex min-h-0 flex-col border-r",
              selectedId && "max-md:hidden"
            )}
          >
            <div className="border-b p-3">
              <div className="flex items-center gap-2 rounded-lg border bg-muted/30 px-3">
                <Search className="size-4 text-muted-foreground" />
                <Input
                  className="border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
                  value={search}
                  placeholder="Search name, number or @handle"
                  onChange={(event) => {
                    setSearch(event.target.value);
                  }}
                />
              </div>
            </div>

            {linkedContactId && (
              <div className="flex items-center justify-between gap-2 border-b bg-primary/5 px-3 py-2 text-xs">
                <span className="min-w-0 truncate">
                  Chats with <b>{linkedContactName}</b>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    searchRouter.replace("/conversations", undefined, {
                      shallow: true
                    })
                  }
                  className="shrink-0 cursor-pointer font-medium text-primary hover:underline"
                >
                  Show all chats
                </button>
              </div>
            )}
            <div ref={listScrollRef} className="min-h-0 flex-1 overflow-y-auto">
              {isConversationsError && !conversationPages ? (
                <div className="p-3">
                  <QueryErrorState message="Conversations could not be loaded for this workspace." />
                </div>
              ) : isConversationsLoading ? (
                <div className="space-y-3 p-3">
                  {Array.from({ length: 6 }).map((_, index) => (
                    <Skeleton key={index} className="h-24 rounded-lg" />
                  ))}
                </div>
              ) : conversations.length ? (
                conversations.map((conversation) => (
                  <ConversationListItem
                    key={conversation._id}
                    conversation={conversation}
                    selected={conversation._id === selectedId}
                    senderLabel={
                      showsSenderNumber
                        ? numbers.find(
                            (number) =>
                              number.phoneNumberId ===
                              conversation.whatsappSender?.phoneNumberId
                          )?.displayPhoneNumber ||
                          conversation.whatsappSender?.phoneNumberId
                        : undefined
                    }
                    draft={
                      conversation._id === selectedId
                        ? undefined
                        : drafts[
                            draftKey(
                              currentUserId,
                              activeOrganization?._id,
                              conversation._id
                            )
                          ]
                    }
                    onSelect={() => selectConversation(conversation._id)}
                  />
                ))
              ) : linkedContactId ? (
                <div className="space-y-3 p-6 text-center text-sm text-muted-foreground">
                  <p>No chats with {linkedContactName} yet.</p>
                  {canStartWithLinkedContact && linkedContact && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={isPaused}
                      onClick={() =>
                        templateDialogRef.current?.open({
                          mode: "contact",
                          contact: {
                            id: linkedContact._id,
                            search:
                              linkedContact.phoneNumber ||
                              linkedContact.firstName ||
                              ""
                          },
                          fresh: true
                        })
                      }
                    >
                      <Send className="size-4" />
                      Send a template
                    </Button>
                  )}
                </div>
              ) : activeFilterCount === 0 && !search.trim() ? (
                // No chats at all yet: say what brings them in.
                <div className="space-y-3 p-6 text-center text-sm text-muted-foreground">
                  <p className="font-medium text-foreground">No chats yet.</p>
                  <p>
                    {isWhatsAppConnected
                      ? "New messages show up here."
                      : "Connect WhatsApp to start getting messages."}
                  </p>
                  {!isWhatsAppConnected && isOwner && (
                    <Button asChild size="sm">
                      <Link href="/overview?connectMeta=1">Connect</Link>
                    </Button>
                  )}
                </div>
              ) : (
                <div className="p-6 text-center text-sm text-muted-foreground">
                  No conversations match these filters.
                </div>
              )}
              <div ref={listEndRef} className="h-px" />
              {isFetchingMoreConversations && (
                <div
                  className="space-y-2 border-t p-3"
                  aria-label="Loading more conversations"
                >
                  <Skeleton className="h-14 rounded-lg" />
                  <Skeleton className="h-14 rounded-lg" />
                </div>
              )}
              {isMoreConversationsError &&
                !isFetchingMoreConversations &&
                !isStaleListError(conversationsError) && (
                  <div className="flex items-center justify-center gap-2 border-t p-3 text-xs text-muted-foreground">
                    More chats couldn&apos;t be loaded.
                    <button
                      type="button"
                      className="cursor-pointer font-medium text-primary hover:underline"
                      onClick={() => void fetchMoreConversations()}
                    >
                      Try again
                    </button>
                  </div>
                )}
            </div>
          </aside>

          <main
            className={cn(
              "flex min-h-0 flex-col bg-[radial-gradient(circle_at_1px_1px,rgba(15,23,42,0.08)_1px,transparent_0)] [background-size:22px_22px]",
              !selectedId && "max-md:hidden"
            )}
            // Using the chat counts as picking it, so an auto-selected chat
            // is marked read once the person actually looks at it.
            onPointerDown={() => {
              if (selectedId) setIsSelectionDeliberate(true);
            }}
            onFocusCapture={() => {
              if (selectedId) setIsSelectionDeliberate(true);
            }}
          >
            {contextConversation ? (
              <>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-white/95 p-3 md:p-4">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="-ml-1 shrink-0 md:hidden"
                      aria-label="Back to conversations"
                      onClick={() => selectConversation("")}
                    >
                      <ArrowLeft className="size-5" />
                    </Button>
                    <ContactAvatar
                      conversation={contextConversation}
                      className="size-10"
                    />
                    <div className="min-w-0">
                      <p className="truncate font-semibold">
                        {subscriberName(contextConversation)}
                      </p>
                      {subscriberSubtitle(contextConversation) && (
                        <p className="truncate text-xs text-muted-foreground">
                          {subscriberSubtitle(contextConversation)}
                        </p>
                      )}
                    </div>
                  </div>
                  {linkedContactId && contactWhatsAppChats.length > 1 && (
                    <Select
                      value={selectedId}
                      onValueChange={(value) => selectConversation(value)}
                    >
                      <SelectTrigger
                        aria-label="Which number"
                        className="h-8 w-auto gap-1 text-xs"
                      >
                        <span className="text-muted-foreground">On:</span>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {contactWhatsAppChats.map((chat) => (
                          <SelectItem key={chat._id} value={chat._id}>
                            {formatPhoneNumber(
                              chat.whatsappSender?.displayPhoneNumber
                            ) ||
                              chat.whatsappSender?.verifiedName ||
                              "WhatsApp"}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          disabled={!canManageStatus || isUpdatingStatus}
                          className={cn(
                            "inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-medium disabled:cursor-default",
                            statusClass[contextConversation.status]
                          )}
                          title={
                            canManageStatus
                              ? STATUS_DESCRIPTIONS[contextConversation.status]
                              : "You need Conversations → Manage conversation status access"
                          }
                        >
                          {isUpdatingStatus && (
                            <Loader2 className="size-3 animate-spin" />
                          )}
                          {statusLabel[contextConversation.status]}
                          {canManageStatus && (
                            <ChevronDown className="size-3" />
                          )}
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-72">
                        {(["open", "pending", "resolved"] as const).map(
                          (value) => (
                            <DropdownMenuItem
                              key={value}
                              className="flex-col items-start gap-0.5"
                              onSelect={() => {
                                if (value === contextConversation.status)
                                  return;
                                updateStatusMutate({
                                  conversationId: contextConversation._id,
                                  status: value
                                });
                              }}
                            >
                              <span className="inline-flex items-center gap-1.5 font-medium">
                                {statusLabel[value]}
                                {value === contextConversation.status && (
                                  <Check className="size-3.5" />
                                )}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {STATUS_DESCRIPTIONS[value]}
                              </span>
                            </DropdownMenuItem>
                          )
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          disabled={!canAssign || isAssigning}
                          className="inline-flex h-7 max-w-44 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted disabled:cursor-default disabled:hover:bg-transparent"
                          title={
                            canAssign
                              ? "Who's looking after this chat"
                              : "You need Conversations → Assign conversations access"
                          }
                        >
                          {isAssigning ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <UserRound className="size-3.5 shrink-0" />
                          )}
                          <span className="truncate">
                            {contextConversation.assignedTo?.name ||
                              "Unassigned"}
                          </span>
                          {canAssign && (
                            <ChevronDown className="size-3 shrink-0" />
                          )}
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-56">
                        {[
                          { id: "", name: "Unassigned" },
                          ...assigneeOptions.map((member) => ({
                            id: member.userId._id,
                            name: member.userId.name
                          }))
                        ].map((option) => {
                          const current =
                            (contextConversation.assignedTo?._id || "") ===
                            option.id;
                          return (
                            <DropdownMenuItem
                              key={option.id || "unassigned"}
                              onSelect={() => {
                                if (current) return;
                                assignMutate({
                                  conversationId: contextConversation._id,
                                  assignedToUserId: option.id || null
                                });
                              }}
                            >
                              <span className="flex-1 truncate">
                                {option.name}
                              </span>
                              {current && <Check className="size-3.5" />}
                            </DropdownMenuItem>
                          );
                        })}
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      {contextConversation.mode === "agent_manual" ||
                      contextConversation.status === "pending" ? (
                        <ContactRound className="size-3.5" />
                      ) : (
                        <Bot className="size-3.5" />
                      )}
                      {replyingLabel(contextConversation)}
                      {botPausedUntil(contextConversation) &&
                        ` · Bot paused until ${formatUntil(
                          botPausedUntil(contextConversation)
                        )}`}
                    </span>
                    {canManageStatus &&
                      (contextConversation.mode === "agent_manual" ||
                        contextConversation.status === "pending") && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isResumingBot}
                          onClick={() =>
                            resumeBotMutate(contextConversation._id)
                          }
                        >
                          {isResumingBot ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <Bot className="size-3.5" />
                          )}
                          Resume bot
                        </Button>
                      )}
                    {contextConversation.subscriberId?.spamMutedUntil &&
                      new Date(
                        contextConversation.subscriberId.spamMutedUntil
                      ).getTime() > Date.now() && (
                        <Badge
                          variant="outline"
                          className="text-amber-700"
                          title={
                            contextConversation.subscriberId.spamMutedReason ||
                            "Automated replies muted for this contact"
                          }
                        >
                          Muted until{" "}
                          {formatDateTime(
                            contextConversation.subscriberId.spamMutedUntil
                          )}
                        </Badge>
                      )}
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      className="xl:hidden"
                      tooltip="Chat details"
                      onClick={() => setIsMobileDetailsOpen(true)}
                    >
                      <ContactRound className="size-4" />
                    </Button>
                    {canDeleteConversation && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label="More actions"
                          >
                            <MoreHorizontal className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            variant="destructive"
                            onSelect={() => setIsDeleteConversationOpen(true)}
                          >
                            <Trash2 className="size-4" />
                            Delete conversation
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </div>

                <MessageThread
                  scrollRef={messageScrollRef}
                  contentRef={chatScroll.contentRef}
                  onScroll={(event) => {
                    chatScroll.onScroll();
                    if (event.currentTarget.scrollTop <= 48) {
                      void loadOlderMessages();
                    }
                  }}
                  hasNewBelow={chatScroll.hasNewBelow}
                  onShowNewMessages={() => chatScroll.scrollToBottom("smooth")}
                  contextConversation={contextConversation}
                  messages={messages}
                  threadMessages={threadMessages}
                  messagesById={messagesById}
                  reactions={reactions}
                  replyContextCache={replyContextCacheRef.current}
                  isMessagesLoading={isMessagesLoading}
                  isMessagesError={
                    isMessagesError && !isGoneChatError(messagesError)
                  }
                  isFetchingOlderMessages={isFetchingOlderMessages}
                  hasOlderMessages={Boolean(hasOlderMessages)}
                  chatIsAppNumber={chatIsAppNumber}
                  phoneReplyPausedUntil={phoneReplyPausedUntil}
                  isResumingBot={isResumingBot}
                  onResumeBot={canManageStatus ? resumeBotMutate : undefined}
                  onPreview={setPreviewMedia}
                  onReplyTo={selectReplyTarget}
                />

                <ReplyComposer
                  ref={composerRef}
                  conversationId={selectedId}
                  conversationName={subscriberName(contextConversation)}
                  replyTarget={replyTarget}
                  onReplyTargetChange={setReplyTarget}
                  hasReplyAccess={hasReplyAccess}
                  handlingTeammate={handlingTeammate}
                  canReply={canReply}
                  isPaused={isPaused}
                  isReplyWindowClosed={isReplyWindowClosed}
                  isInstagramConversation={isInstagramConversation}
                  canSendTemplate={canSendTemplate}
                  onOpenTemplate={() =>
                    templateDialogRef.current?.open({ mode: "conversation" })
                  }
                  whatsappAccountId={
                    contextConversation?.whatsappSender?.wabaId || null
                  }
                  // Their own message shows at the end, wherever they were.
                  onSending={() => chatScroll.scrollToBottom()}
                  onSent={invalidateConversations}
                />
              </>
            ) : (
              <div className="flex h-full flex-col items-center justify-center p-8 text-center text-muted-foreground">
                <MessageSquareText className="mb-3 size-10 text-primary" />
                Select a conversation to read and reply.
              </div>
            )}
          </main>

          {/* Its own grid column, so opening it pushes the chat aside
              instead of covering it. */}
          <aside
            className={cn(
              "relative hidden min-h-0 overflow-hidden border-l bg-white transition-[width] duration-200 xl:flex",
              detailsOpen ? "w-[340px]" : "w-14"
            )}
          >
            <div
              className={cn(
                "absolute inset-0 flex flex-col items-center gap-3 pt-5 text-muted-foreground transition-opacity",
                detailsOpen && "pointer-events-none opacity-0"
              )}
            >
              <button
                type="button"
                className="flex size-9 cursor-pointer items-center justify-center rounded-md text-primary hover:bg-primary/10"
                onClick={() => setDetailsOpen(true)}
                aria-label="Open chat details"
              >
                <ContactRound className="size-5" />
              </button>
              <span className="text-[10px] font-medium uppercase tracking-widest [writing-mode:vertical-rl]">
                Details
              </span>
            </div>
            {contextConversation ? (
              <div
                className={cn(
                  "min-h-0 w-[340px] flex-1 overflow-y-auto bg-background p-4 transition-opacity duration-150",
                  detailsOpen ? "opacity-100" : "pointer-events-none opacity-0"
                )}
              >
                {renderConversationDetails(() => setDetailsOpen(false))}
              </div>
            ) : null}
          </aside>
        </section>
      </div>
      <Dialog open={isMobileFiltersOpen} onOpenChange={setIsMobileFiltersOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Filters</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            {channel !== "instagram" && (
              <WhatsAppNumberSwitcher className="w-full" />
            )}
            {renderFilterControls({ stacked: true })}
          </div>
          <DialogFooter>
            <Button
              type="button"
              className="w-full"
              onClick={() => setIsMobileFiltersOpen(false)}
            >
              Show conversations
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Below xl the details open as a side panel, full screen on phones,
          like a contact on Contacts. */}
      <Sheet open={isMobileDetailsOpen} onOpenChange={setIsMobileDetailsOpen}>
        <SheetContent aria-describedby={undefined}>
          <div className="border-b px-5 pt-5 pr-12 pb-3">
            <SheetTitle className="font-heading text-lg font-semibold">
              Chat details
            </SheetTitle>
          </div>
          <div className="flex-1 overflow-y-auto bg-background p-4">
            {renderConversationDetails()}
          </div>
        </SheetContent>
      </Sheet>
      <AlertDialog
        open={isDeleteConversationOpen}
        onOpenChange={setIsDeleteConversationOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete conversation?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes{" "}
              {contextConversation
                ? subscriberName(contextConversation)
                : "this conversation"}{" "}
              from your inbox. This can&apos;t be undone from here.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={isDeletingConversation}
              onClick={() =>
                contextConversation &&
                deleteConversationMutate(contextConversation._id)
              }
            >
              {isDeletingConversation ? (
                <Loader2 className="size-4 animate-spin" />
              ) : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <SendTemplateDialog
        ref={templateDialogRef}
        contextConversation={contextConversation}
        contextSubscriber={contextData?.data.subscriber}
        isPaused={isPaused}
        onSent={invalidateConversations}
      />
      {previewMedia && (
        <MediaLightbox
          preview={previewMedia}
          onClose={() => setPreviewMedia(null)}
        />
      )}
    </AppLayout>
  );
}

export default function ConversationsPage() {
  return (
    <PermissionGate permission="conversations:view" feature="Conversations">
      <ConversationsPageContent />
    </PermissionGate>
  );
}
