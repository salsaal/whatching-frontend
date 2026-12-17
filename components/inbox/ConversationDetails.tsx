import { Clock3, Pencil, UserRound, X } from "lucide-react";
import { useLiveReplyWindow } from "@/hooks/useLiveReplyWindow";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import { toast } from "sonner";

import { updateConversationContact } from "@/client-api/functions/chat";
import {
  getSubscriberById,
  updateSubscriber
} from "@/client-api/functions/subscribers";
import type {
  Conversation,
  ConversationContextResponse
} from "@/client-api/types/chat.type";
import { ContactSummary } from "@/components/contacts/ContactSummary";
import { ChatContactTags } from "@/components/inbox/ChatContactTags";
import { ContactAvatar } from "@/components/inbox/ContactAvatar";
import SubscriberModal from "@/components/subscribers/SubscriberModal";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import {
  describeHandoffReason,
  formatClockTime,
  formatUntil,
  subscriberName,
  subscriberSubtitle
} from "@/lib/inbox";
import { cn } from "@/lib/utils";

/**
 * The reply window as a chip: "Window open · until 4:20 pm", or "Window
 * closed · 30 Nov" with the exact time on hover.
 */
export const replyWindowChip = (window?: Conversation["replyWindow"]) => {
  const when = window ? formatUntil(window.expiresAt) : "";
  if (window?.isOpen) {
    return {
      isOpen: true,
      text: when ? `Window open · until ${when}` : "Window open",
      title: "You can reply freely until then."
    };
  }
  // The day it closed ("30 Nov"), or the time when that was today.
  const day = when.split(", ")[0];
  return {
    isOpen: false,
    text: day ? `Window closed · ${day}` : "Window closed",
    title: when ? `Closed since ${when}` : undefined
  };
};

/**
 * The chat's details: who it is, the reply window, then the same contact
 * sections as Contacts (Note, Tags, Broadcasts and drips). Who's replying,
 * status and assigning are in the chat header. Shown beside the chat on
 * wide screens and in a panel on smaller ones.
 */
export function ConversationDetails({
  conversation,
  context,
  onClose
}: {
  conversation: Conversation;
  context?: ConversationContextResponse["data"];
  /** Beside the chat: the ✕ that folds the panel away. */
  onClose?: () => void;
}) {
  const { can } = useCurrentMembership();
  const queryClient = useQueryClient();
  const subscriberId =
    context?.subscriber?._id || conversation.subscriberId?._id || "";
  const isInstagramConversation = conversation.channel === "instagram";
  const note = context?.subscriber?.note ?? conversation.subscriberId?.note;
  // The whole contact (whether broadcasts reach them, offers), as Contacts
  // shows it; WhatsApp chats, for people who can see contacts.
  const canSeeContact = can("contacts:view") && !isInstagramConversation;
  const { data: contactData } = useQuery({
    queryKey: ["subscriber", subscriberId],
    queryFn: () => getSubscriberById(subscriberId),
    enabled: Boolean(subscriberId) && can("contacts:view")
  });
  const fullContact = contactData?.data.subscriber || null;
  // The pencil by the name: the same Edit contact window as Contacts.
  const canEditName = can("contacts:manage") && Boolean(fullContact);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const { mutate: saveName, isPending: isSavingName } = useMutation({
    mutationFn: (name: { firstName: string; lastName: string }) =>
      updateSubscriber({ subscriberId, payload: name }),
    meta: { showToast: false },
    onSuccess: async () => {
      toast.success("Contact name updated.");
      setIsEditOpen(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["conversation-context"] }),
        queryClient.invalidateQueries({ queryKey: ["conversations"] }),
        queryClient.invalidateQueries({ queryKey: ["subscriber"] }),
        queryClient.invalidateQueries({ queryKey: ["subscribers"] })
      ]);
    },
    onError: (error: AxiosError<{ message?: string }>) =>
      toast.error(
        error.response?.data?.message || "Contact could not be updated."
      )
  });
  // Anyone who can reply in the chat can keep its contact's note.
  const { mutateAsync: saveNote, isPending: isSavingNote } = useMutation({
    mutationFn: (text: string) =>
      updateConversationContact({
        conversationId: conversation._id,
        payload: { note: text || null }
      }),
    meta: { showToast: false },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["conversation-context"] }),
        queryClient.invalidateQueries({ queryKey: ["conversations"] }),
        queryClient.invalidateQueries({ queryKey: ["subscriber"] })
      ]);
    },
    onError: (error: AxiosError<{ message?: string }>) => {
      toast.error(
        error.response?.data?.message ||
          "The note couldn't be saved. Please try again."
      );
    }
  });
  const liveWindow = useLiveReplyWindow(conversation.replyWindow);
  const windowChip = replyWindowChip(liveWindow);
  const handoffAt = conversation.takeoverState?.handoffRequestedAt;
  const isWaiting =
    conversation.status === "pending" ||
    (conversation.mode === "ai_fallback" && Boolean(handoffAt));

  return (
    <div className="space-y-5">
      <header className="space-y-2.5">
        <div className="flex items-center gap-3">
          <ContactAvatar conversation={conversation} className="size-10" />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-0.5">
              <h2 className="truncate text-[15px] leading-5 font-semibold">
                {subscriberName(conversation)}
              </h2>
              {canEditName && (
                <button
                  type="button"
                  aria-label="Edit contact"
                  onClick={() => setIsEditOpen(true)}
                  className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <Pencil className="size-3.5" />
                </button>
              )}
            </div>
            {subscriberSubtitle(conversation) && (
              <p className="truncate text-[13px] text-muted-foreground">
                {subscriberSubtitle(conversation)}
              </p>
            )}
          </div>
          {onClose && (
            <button
              type="button"
              aria-label="Close details"
              onClick={onClose}
              className="flex size-8 shrink-0 cursor-pointer items-center justify-center self-start rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-[18px]" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <span
            title={windowChip.title}
            className={cn(
              "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium",
              windowChip.isOpen
                ? "bg-accent text-accent-foreground"
                : "bg-muted text-foreground/75"
            )}
          >
            <Clock3 aria-hidden className="size-3" />
            {windowChip.text}
          </span>
          {isWaiting && (
            <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-amber-100 px-2.5 text-xs font-medium text-amber-900">
              <UserRound aria-hidden className="size-3" />
              {describeHandoffReason(conversation.takeoverState?.handoffReason)}
              {handoffAt ? ` · ${formatClockTime(handoffAt)}` : ""}
            </span>
          )}
        </div>
      </header>

      <ContactSummary
        note={note}
        canEditNote={can("conversations:reply")}
        onSaveNote={saveNote}
        isSavingNote={isSavingNote}
        tags={
          <ChatContactTags
            key={conversation._id}
            conversationId={conversation._id}
            tags={context?.subscriber?.tags || []}
            canEdit={can("conversations:reply")}
          />
        }
        contact={canSeeContact ? fullContact : null}
        canManage={can("contacts:manage")}
        canSeeDrips={can("broadcasts:manage")}
      />

      {canEditName && (
        <SubscriberModal
          open={isEditOpen}
          subscriber={fullContact}
          isSaving={isSavingName}
          onOpenChange={setIsEditOpen}
          onSave={(payload) =>
            saveName({
              firstName: payload.firstName || "",
              lastName: payload.lastName || ""
            })
          }
        />
      )}
    </div>
  );
}
