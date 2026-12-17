import {
  FileText,
  ImageIcon,
  MessageSquareReply,
  Paperclip,
  Send,
  X
} from "lucide-react";
import { teammateChatText } from "@/lib/inbox";
import {
  ChangeEvent,
  DragEvent,
  FormEvent,
  KeyboardEvent,
  Ref,
  useEffect,
  useImperativeHandle,
  useRef,
  useState
} from "react";
import { AxiosError } from "axios";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { toast } from "sonner";

import { sendConversationReply } from "@/client-api/functions/chat";
import { listQuickReplies } from "@/client-api/functions/quickReplies";
import type {
  ChatMessage,
  SendConversationReplyPayload
} from "@/client-api/types/chat.type";
import type { MediaAsset } from "@/client-api/types/media.type";
import type { QuickReply } from "@/client-api/types/quickReplies.type";
import { SendFormButton } from "@/components/inbox/SendFormButton";
import MediaPickerDialog from "@/components/media/MediaPickerDialog";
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
import { Textarea } from "@/components/ui/textarea";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { messageText } from "@/lib/inboxMessages";
import { INSTAGRAM_WINDOW_CLOSED_TEXT } from "@/lib/instagram";
import {
  ThreadData,
  addThreadMessage,
  makePendingReply,
  removeThreadMessage,
  settlePendingReply
} from "@/lib/pendingReplies";
import {
  findSlashQuery,
  firstLine,
  insertQuickReply,
  matchQuickReplies
} from "@/lib/quickReplies";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";
import { draftKey, useReplyDraftStore } from "@/stores/replyDraftStore";
import { useOrganizationStore } from "@/stores/organizationStore";

export interface ReplyComposerHandle {
  focus: () => void;
}

/** The server asks before the same text goes to many chats quickly. */
export const REPEATED_MESSAGE_CODE = "REPEATED_MESSAGE";

type ReplyDraft = {
  text: string;
  attachment: File | null;
  media: MediaAsset | null;
  replyTarget: ChatMessage | null;
};

/** The reply box under the chat: text, files, quick replies and templates. */
export function ReplyComposer({
  ref,
  conversationId,
  conversationName,
  replyTarget,
  onReplyTargetChange,
  hasReplyAccess,
  canReply,
  handlingTeammate,
  isPaused,
  isReplyWindowClosed,
  isInstagramConversation,
  canSendTemplate,
  onOpenTemplate,
  whatsappAccountId,
  onSending,
  onSent
}: {
  ref?: Ref<ReplyComposerHandle>;
  conversationId: string;
  conversationName: string;
  replyTarget: ChatMessage | null;
  onReplyTargetChange: (message: ChatMessage | null) => void;
  hasReplyAccess: boolean;
  canReply: boolean;
  /** An agent on a teammate's chat: who has it. */
  handlingTeammate?: string | null;
  isPaused: boolean;
  isReplyWindowClosed: boolean;
  isInstagramConversation: boolean;
  canSendTemplate: boolean;
  onOpenTemplate: () => void;
  /** The chat's WhatsApp account, for forms ready on it. */
  whatsappAccountId?: string | null;
  /** A reply is on its way (it already shows in the chat). */
  onSending?: () => void;
  onSent: () => Promise<unknown>;
}) {
  const activeOrganization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const { isOwnerOrAdmin } = useCurrentMembership();
  const currentUser = useAuthStore((state) => state.user);
  const selectedId = conversationId;
  const queryClient = useQueryClient();
  const conversationIdRef = useRef(conversationId);
  useEffect(() => {
    conversationIdRef.current = conversationId;
  }, [conversationId]);
  const pendingCountRef = useRef(0);
  const updateThread = (
    forConversationId: string,
    update: (data: ThreadData | undefined) => ThreadData | undefined
  ) =>
    queryClient.setQueryData<ThreadData>(
      ["conversation-messages", activeOrganization?._id, forConversationId],
      update
    );
  const replyInputRef = useRef<HTMLTextAreaElement | null>(null);
  const [slash, setSlash] = useState<{ start: number; query: string } | null>(
    null
  );
  const [slashIndex, setSlashIndex] = useState(0);
  const [dismissedSlashStart, setDismissedSlashStart] = useState<number | null>(
    null
  );
  // This chat's own unsent text, kept when switching chats.
  const draftKeyFor = (forConversationId: string) =>
    draftKey(currentUser?._id, activeOrganization?._id, forConversationId);
  const replyText = useReplyDraftStore(
    (state) => state.drafts[draftKeyFor(conversationId)] || ""
  );
  const setDraft = useReplyDraftStore((state) => state.setDraft);
  const setReplyText = (text: string) =>
    setDraft(draftKeyFor(conversationId), text);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [attachmentPreviewUrl, setAttachmentPreviewUrl] = useState("");
  const [selectedMedia, setSelectedMedia] = useState<MediaAsset | null>(null);
  const [isMediaPickerOpen, setIsMediaPickerOpen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const setReplyTarget = onReplyTargetChange;
  // "You've sent this same message to 9 chats…": the reply waits for
  // Send anyway; its text is back in the box meanwhile.
  const [repeatWarning, setRepeatWarning] = useState<{
    conversationId: string;
    payload: SendConversationReplyPayload;
    draft: ReplyDraft;
    message: string;
  } | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      focus: () => requestAnimationFrame(() => replyInputRef.current?.focus())
    }),
    []
  );

  // The reply shows in the chat at once (with a clock) and the box clears;
  // the server's copy takes its place. If it fails, it comes out of the
  // chat and what they wrote goes back in the box.
  const { mutate: sendReply } = useMutation({
    mutationFn: ({
      conversationId: forConversationId,
      payload
    }: {
      conversationId: string;
      payload: SendConversationReplyPayload;
      pendingId: string;
      draft: ReplyDraft;
    }) => sendConversationReply({ conversationId: forConversationId, payload }),
    meta: { showToast: false },
    onSuccess: async (response, { conversationId: sentTo, pendingId }) => {
      updateThread(sentTo, (data) =>
        settlePendingReply(data, pendingId, response?.data?.message)
      );
      await onSent();
    },
    onError: (
      error: AxiosError<{ message?: string; code?: string }>,
      { conversationId: sentTo, pendingId, draft, payload }
    ) => {
      updateThread(sentTo, (data) => removeThreadMessage(data, pendingId));
      // The text goes back to its own chat, unless something new is there.
      setDraft(draftKeyFor(sentTo), (current) => current || draft.text);
      if (sentTo === conversationIdRef.current) {
        setAttachment((current) => current || draft.attachment);
        setSelectedMedia((current) => current || draft.media);
        if (draft.replyTarget) setReplyTarget(draft.replyTarget);
      }
      const answer = error.response?.data;
      if (
        error.response?.status === 409 &&
        answer?.code === REPEATED_MESSAGE_CODE
      ) {
        setRepeatWarning({
          conversationId: sentTo,
          payload,
          draft,
          message:
            answer.message ||
            "You've sent this same message to many chats in the last few minutes. Use a broadcast instead, or send it anyway."
        });
        return;
      }
      toast.error(
        error.response?.data?.message ||
          "Reply could not be sent. Check your connection and try again."
      );
      // A 409 means the chat changed (the window closed, someone else
      // took it): reload it so the screen shows why.
      if (error.response?.status === 409) void onSent();
    }
  });

  const { data: quickRepliesData } = useQuery({
    queryKey: ["quick-replies", activeOrganization?._id],
    queryFn: () => listQuickReplies(),
    enabled: Boolean(activeOrganization?._id) && hasReplyAccess,
    staleTime: 60_000
  });
  const quickReplies = quickRepliesData?.data.quickReplies;
  const slashMatches =
    slash && quickReplies ? matchQuickReplies(quickReplies, slash.query) : [];
  // With nothing saved yet, a bare "/" says where to add them; a "/word"
  // that matches nothing is left alone (it may just be text).
  const isSlashOpen =
    Boolean(slash) &&
    canReply &&
    Boolean(quickReplies) &&
    (slashMatches.length > 0 ||
      (quickReplies?.length === 0 && slash?.query === ""));
  const canSendMediaReply = canReply;

  // The reply shows in its chat with a clock, then goes.
  const queueReply = (
    to: string,
    payload: SendConversationReplyPayload,
    draft: ReplyDraft
  ) => {
    pendingCountRef.current += 1;
    const pending = makePendingReply({
      id: `${Date.now()}-${pendingCountRef.current}`,
      conversationId: to,
      text: payload.text || "",
      fileName: draft.attachment?.name || draft.media?.name,
      replyToMessageId: payload.replyToMessageId,
      sender: currentUser?._id
        ? {
            _id: currentUser._id,
            name: currentUser.name || "",
            email: currentUser.email || ""
          }
        : null
    });
    onSending?.();
    updateThread(to, (data) => addThreadMessage(data, pending));
    sendReply({ conversationId: to, payload, pendingId: pending._id, draft });
  };

  const submitReply = () => {
    if (!selectedId) return;
    if (!replyText.trim() && !attachment && !selectedMedia) {
      toast.error("Type a reply, attach a file, or choose media.");
      return;
    }
    const text = replyText.trim();
    const draft = {
      text: replyText,
      attachment,
      media: selectedMedia,
      replyTarget
    };
    const payload = {
      text,
      caption: attachment || selectedMedia ? text : undefined,
      mediaId: selectedMedia?._id,
      attachment,
      replyToMessageId: replyTarget?._id
    };
    setReplyText("");
    setReplyTarget(null);
    setAttachment(null);
    setSelectedMedia(null);
    setSlash(null);
    queueReply(selectedId, payload, draft);
  };

  // Send anyway: the same reply again, saying it's meant. What went back
  // in the box goes with it (unless they've typed something else since).
  const sendAnyway = () => {
    if (!repeatWarning) return;
    const { conversationId: to, payload, draft } = repeatWarning;
    setRepeatWarning(null);
    setDraft(draftKeyFor(to), (current) =>
      current === draft.text ? "" : current
    );
    if (to === conversationIdRef.current && draft.replyTarget) {
      setReplyTarget(null);
    }
    queueReply(to, { ...payload, confirmRepeat: true }, draft);
  };

  const handleReply = (event: FormEvent) => {
    event.preventDefault();
    submitReply();
  };

  const handleAttachment = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] || null;
    setAttachment(file);
    if (file) setSelectedMedia(null);
    if (file) requestAnimationFrame(() => replyInputRef.current?.focus());
  };

  const attachFile = (file?: File | null) => {
    if (!file) return;
    setAttachment(file);
    setSelectedMedia(null);
    requestAnimationFrame(() => replyInputRef.current?.focus());
  };

  const handleDrop = (event: DragEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsDraggingFile(false);
    if (!canSendMediaReply) return;
    attachFile(event.dataTransfer.files?.[0]);
  };

  // Typing "/" opens the team's quick replies; choosing one puts its text in
  // the box to edit. Nothing is sent until the agent presses Send.
  const updateSlash = (text: string, caret: number | null) => {
    const next = findSlashQuery(text, caret ?? text.length);
    if (!next) {
      setDismissedSlashStart(null);
      setSlash(null);
      return;
    }
    if (next.start === dismissedSlashStart) {
      setSlash(null);
      return;
    }
    if (next.query !== slash?.query) setSlashIndex(0);
    setSlash(next);
  };

  const chooseQuickReply = (reply: QuickReply) => {
    const input = replyInputRef.current;
    if (!slash) return;
    const caret = input?.selectionStart ?? replyText.length;
    const next = insertQuickReply(replyText, slash, caret, reply.text);
    setReplyText(next.text);
    setSlash(null);
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(next.caret, next.caret);
    });
  };

  const handleReplyKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (isSlashOpen) {
      if (event.key === "Escape") {
        event.preventDefault();
        setDismissedSlashStart(slash?.start ?? null);
        setSlash(null);
        return;
      }
      if (slashMatches.length) {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          const step = event.key === "ArrowDown" ? 1 : -1;
          setSlashIndex(
            (index) =>
              (index + step + slashMatches.length) % slashMatches.length
          );
          return;
        }
        if ((event.key === "Enter" && !event.shiftKey) || event.key === "Tab") {
          event.preventDefault();
          chooseQuickReply(slashMatches[slashIndex] || slashMatches[0]);
          return;
        }
      }
    }
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    submitReply();
  };

  useEffect(() => {
    setAttachment(null);
    setSelectedMedia(null);
    setSlash(null);
  }, [selectedId]);

  useEffect(() => {
    if (!attachment || !attachment.type.startsWith("image/")) {
      setAttachmentPreviewUrl("");
      return;
    }

    const url = URL.createObjectURL(attachment);
    setAttachmentPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [attachment]);

  return (
    <>
      <form
        onSubmit={handleReply}
        onDragEnter={(event) => {
          event.preventDefault();
          if (canSendMediaReply) setIsDraggingFile(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) {
            setIsDraggingFile(false);
          }
        }}
        onDrop={handleDrop}
        className={cn(
          "relative border-t bg-white/95 p-3 transition",
          isDraggingFile && "bg-primary/5 ring-2 ring-inset ring-primary/30"
        )}
      >
        {isDraggingFile && (
          <div className="pointer-events-none absolute inset-2 z-10 flex items-center justify-center rounded-xl border border-dashed border-primary bg-white/80 text-sm font-medium text-primary">
            Drop file to attach
          </div>
        )}
        {isSlashOpen && (
          <div className="absolute inset-x-3 bottom-full z-20 mb-2 overflow-hidden rounded-lg border bg-white shadow-lg">
            <p className="border-b px-3 py-1.5 text-xs font-medium text-muted-foreground">
              Quick replies
            </p>
            {slashMatches.length ? (
              <>
                <ul
                  id="quick-reply-list"
                  role="listbox"
                  aria-label="Quick replies"
                  className="max-h-64 overflow-y-auto py-1"
                >
                  {slashMatches.map((reply, index) => (
                    <li
                      key={reply.id}
                      role="option"
                      aria-selected={index === slashIndex}
                    >
                      <button
                        type="button"
                        className={cn(
                          "flex w-full cursor-pointer items-baseline gap-2 px-3 py-2 text-left text-sm",
                          index === slashIndex && "bg-primary/5"
                        )}
                        // Keeps the cursor in the reply box.
                        onMouseDown={(event) => event.preventDefault()}
                        onMouseEnter={() => setSlashIndex(index)}
                        onClick={() => chooseQuickReply(reply)}
                      >
                        <span className="shrink-0 font-medium text-primary">
                          /{reply.shortcut}
                        </span>
                        <span className="min-w-0 flex-1 truncate">
                          <span className="font-medium">{reply.title}</span>
                          <span className="text-muted-foreground">
                            {" "}
                            · {firstLine(reply.text)}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="border-t px-3 py-1.5 text-[11px] text-muted-foreground max-sm:hidden">
                  ↑ ↓ to choose · Enter to add it to your reply · Esc to close
                </p>
              </>
            ) : (
              <p className="px-3 py-2.5 text-sm text-muted-foreground">
                No quick replies yet.{" "}
                {isOwnerOrAdmin ? (
                  <Link
                    href="/settings/quick-replies"
                    className="font-medium text-primary hover:underline"
                    onMouseDown={(event) => event.preventDefault()}
                  >
                    Add your first one
                  </Link>
                ) : (
                  "Ask your workspace owner or an admin to add some."
                )}
              </p>
            )}
          </div>
        )}
        {handlingTeammate && (
          <div className="mb-3 rounded-lg bg-muted p-3 text-sm text-muted-foreground">
            {teammateChatText(handlingTeammate)}
          </div>
        )}
        {isReplyWindowClosed && !handlingTeammate && (
          <div className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            {isInstagramConversation
              ? INSTAGRAM_WINDOW_CLOSED_TEXT
              : "The 24-hour customer service window is closed. Send an approved template to re-open chat."}
          </div>
        )}
        {(attachment || selectedMedia) && (
          <div className="mb-2 flex items-center justify-between gap-3 rounded-lg bg-muted px-3 py-2 text-sm">
            <div className="flex min-w-0 items-center gap-3">
              {attachmentPreviewUrl ? (
                <img
                  src={attachmentPreviewUrl}
                  alt={attachment?.name || "Attachment preview"}
                  className="size-12 rounded-md object-cover"
                />
              ) : selectedMedia?.fileType === "image" ? (
                <img
                  src={selectedMedia.cloudinaryUrl}
                  alt={selectedMedia.name}
                  className="size-12 rounded-md object-cover"
                />
              ) : (
                <div className="flex size-12 items-center justify-center rounded-md bg-white">
                  <FileText className="size-5 text-primary" />
                </div>
              )}
              <div className="min-w-0">
                <p
                  className="truncate font-medium"
                  title={attachment?.name || selectedMedia?.name}
                >
                  {attachment?.name || selectedMedia?.name}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {attachment?.type || selectedMedia?.fileType || "File"}
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Remove attachment"
              title="Remove attachment"
              onClick={() => {
                setAttachment(null);
                setSelectedMedia(null);
              }}
            >
              <X className="size-4" />
            </button>
          </div>
        )}
        {replyTarget && (
          <div className="mb-2 flex items-start justify-between gap-3 rounded-lg border-l-2 border-primary bg-primary/5 px-3 py-2 text-sm">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1 font-medium text-primary">
                <MessageSquareReply className="size-4" />
                Replying to {conversationName}
              </p>
              <p className="mt-1 line-clamp-2 text-muted-foreground">
                {messageText(replyTarget)}
              </p>
            </div>
            <button
              type="button"
              aria-label="Cancel reply"
              title="Cancel reply"
              className="cursor-pointer rounded-full p-1 text-muted-foreground hover:bg-white hover:text-foreground"
              onClick={() => setReplyTarget(null)}
            >
              <X className="size-4" />
            </button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <label
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-full border",
              !canSendMediaReply
                ? "pointer-events-none opacity-60"
                : "cursor-pointer hover:bg-muted"
            )}
            title="Attach a file from your device"
          >
            <Paperclip className="size-4" />
            <input
              type="file"
              className="hidden"
              disabled={!canSendMediaReply}
              onChange={handleAttachment}
            />
          </label>
          <Button
            type="button"
            variant="outline"
            className="size-10 shrink-0 rounded-full p-0"
            tooltip="Choose an attachment from the media library"
            disabled={!canSendMediaReply}
            onClick={() => setIsMediaPickerOpen(true)}
          >
            <ImageIcon className="size-4" />
          </Button>
          {canSendTemplate && (
            <Button
              type="button"
              variant={isReplyWindowClosed ? "default" : "outline"}
              className="h-10 shrink-0 rounded-full px-3"
              tooltip="Send an approved WhatsApp template"
              disabled={!selectedId || isPaused}
              onClick={onOpenTemplate}
            >
              <FileText className="size-4 sm:mr-2" />
              <span className={cn(!isReplyWindowClosed && "max-sm:sr-only")}>
                Template
              </span>
            </Button>
          )}
          {hasReplyAccess && !isInstagramConversation && selectedId && (
            <SendFormButton
              conversationId={selectedId}
              whatsappAccountId={whatsappAccountId}
              isReplyWindowClosed={isReplyWindowClosed}
              isPaused={isPaused}
              onSent={onSent}
            />
          )}
          <Textarea
            ref={replyInputRef}
            className="max-h-32 min-h-11 resize-none rounded-2xl"
            value={replyText}
            disabled={!canReply}
            placeholder={
              !hasReplyAccess
                ? "You need Conversations → View and reply access to reply."
                : handlingTeammate
                  ? "Only the person handling this chat can reply."
                  : isPaused
                    ? "Your workspace is paused, so replies can't be sent."
                    : isReplyWindowClosed
                      ? canSendTemplate
                        ? "You can only send a template until the customer replies."
                        : "You can reply once the customer messages again."
                      : attachment
                        ? "Add a caption..."
                        : quickReplies?.length
                          ? "Type a reply, or / for a quick reply"
                          : "Type a reply..."
            }
            aria-expanded={isSlashOpen}
            aria-controls={isSlashOpen ? "quick-reply-list" : undefined}
            onChange={(event) => {
              setReplyText(event.target.value);
              updateSlash(event.target.value, event.target.selectionStart);
            }}
            onSelect={(event) =>
              updateSlash(
                event.currentTarget.value,
                event.currentTarget.selectionStart
              )
            }
            onBlur={() => setSlash(null)}
            onKeyDown={handleReplyKeyDown}
          />
          <Button
            type="submit"
            size="icon"
            className="size-11 shrink-0 rounded-full p-0"
            tooltip="Send reply"
            disabled={!canReply}
          >
            <Send className="size-5 translate-x-px" />
          </Button>
        </div>
      </form>
      <AlertDialog
        open={Boolean(repeatWarning)}
        onOpenChange={(open) => {
          if (!open) setRepeatWarning(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send the same message again?</AlertDialogTitle>
            <AlertDialogDescription>
              {repeatWarning?.message}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={sendAnyway}>
              Send anyway
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <MediaPickerDialog
        open={isMediaPickerOpen}
        selectedMediaId={selectedMedia?._id}
        onOpenChange={setIsMediaPickerOpen}
        onSelect={(media) => {
          setSelectedMedia(media);
          setAttachment(null);
          setIsMediaPickerOpen(false);
          requestAnimationFrame(() => replyInputRef.current?.focus());
        }}
      />
    </>
  );
}
