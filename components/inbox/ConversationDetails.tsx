import { Clock3, Loader2, UserRound } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import { toast } from "sonner";

import { updateConversationContact } from "@/client-api/functions/chat";
import { getSubscriberById } from "@/client-api/functions/subscribers";
import type {
  Conversation,
  ConversationContextResponse
} from "@/client-api/types/chat.type";
import { ContactSummary } from "@/components/contacts/ContactSummary";
import { ChatContactTags } from "@/components/inbox/ChatContactTags";
import { ContactAvatar } from "@/components/inbox/ContactAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import {
  describeHandoffReason,
  formatClockTime,
  formatUntil,
  subscriberName,
  subscriberSubtitle
} from "@/lib/inbox";

export interface ContactNameFields {
  first: string;
  last: string;
  onFirstChange: (value: string) => void;
  onLastChange: (value: string) => void;
  onSave: () => void;
  isSaving: boolean;
}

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
  context,
  contactName
}: {
  conversation: Conversation;
  context?: ConversationContextResponse["data"];
  contactName: ContactNameFields;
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
    enabled: Boolean(subscriberId) && canSeeContact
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
      <div className="flex flex-col items-center text-center">
        <ContactAvatar
          conversation={conversation}
          className="size-16"
          fallbackClassName="text-xl"
        />
        <h2 className="mt-3 font-heading text-xl font-semibold">
          {subscriberName(conversation)}
        </h2>
        {subscriberSubtitle(conversation) && (
          <p className="text-sm text-muted-foreground">
            {subscriberSubtitle(conversation)}
          </p>
        )}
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

      {can("contacts:manage") && (
        <>
          <div className="space-y-2">
            <p className="text-sm font-semibold">Contact name</p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs text-muted-foreground">
                  First name
                </Label>
                <Input
                  className="mt-1"
                  value={contactName.first}
                  placeholder="First name"
                  onChange={(event) =>
                    contactName.onFirstChange(event.target.value)
                  }
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">
                  Last name
                </Label>
                <Input
                  className="mt-1"
                  value={contactName.last}
                  placeholder="Last name"
                  onChange={(event) =>
                    contactName.onLastChange(event.target.value)
                  }
                />
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              className="w-full cursor-pointer"
              disabled={contactName.isSaving}
              onClick={contactName.onSave}
            >
              {contactName.isSaving && (
                <Loader2 className="mr-2 size-3.5 animate-spin" />
              )}
              Save contact
            </Button>
          </div>
        </>
      )}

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
        contact={canSeeContact ? contactData?.data.subscriber : null}
        canManage={can("contacts:manage")}
        canSeeDrips={can("broadcasts:manage")}
      />
    </div>
  );
}
