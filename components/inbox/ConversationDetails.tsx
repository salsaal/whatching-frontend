import { Clock3, Pencil, UserRound } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import SubscriberModal from "@/components/subscribers/SubscriberModal";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import {
  describeHandoffReason,
  formatClockTime,
  formatUntil,
  subscriberName,
  subscriberSubtitle
} from "@/lib/inbox";

/** "Reply window open until 4:20 pm" / "…closed since 3 Dec, 4:20 pm". */
export const replyWindowText = (window?: Conversation["replyWindow"]) => {
  if (!window) return "Reply window closed";
  const when = formatUntil(window.expiresAt);
  if (window.isOpen) {
    return when ? `Reply window open until ${when}` : "Reply window open";
  }
  return when ? `Reply window closed since ${when}` : "Reply window closed";
};

/**
 * The chat's details: who it is, the reply window, then the same contact
 * sections as Contacts (Note, Tags, Broadcasts and drips). Who's replying,
 * status and assigning are in the chat header. Shown beside the chat on
 * wide screens and in a panel on smaller ones.
 */
export function ConversationDetails({
  conversation,
  context
}: {
  conversation: Conversation;
  context?: ConversationContextResponse["data"];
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
  const handoffAt = conversation.takeoverState?.handoffRequestedAt;
  const isWaiting =
    conversation.status === "pending" ||
    (conversation.mode === "ai_fallback" && Boolean(handoffAt));

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <ContactAvatar conversation={conversation} className="size-12" />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1">
            <h2 className="truncate font-heading text-base font-semibold">
              {subscriberName(conversation)}
            </h2>
            {canEditName && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-7 shrink-0 text-muted-foreground"
                aria-label="Edit contact"
                tooltip="Edit contact"
                onClick={() => setIsEditOpen(true)}
              >
                <Pencil className="size-3.5" />
              </Button>
            )}
          </div>
          {subscriberSubtitle(conversation) && (
            <p className="truncate text-sm text-muted-foreground">
              {subscriberSubtitle(conversation)}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-1 text-sm text-muted-foreground">
        <p className="flex items-center gap-2">
          <Clock3 className="size-3.5 shrink-0" aria-hidden />
          {replyWindowText(conversation.replyWindow)}
        </p>
        {isWaiting && (
          <p className="flex items-center gap-2 text-amber-800">
            <UserRound className="size-3.5 shrink-0" aria-hidden />
            {describeHandoffReason(conversation.takeoverState?.handoffReason)}
            {handoffAt ? ` · ${formatClockTime(handoffAt)}` : ""}
          </p>
        )}
      </div>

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
