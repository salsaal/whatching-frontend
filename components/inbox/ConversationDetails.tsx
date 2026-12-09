import {
  FileText,
  Headphones,
  ImageIcon,
  Loader2,
  MapPin,
  Video
} from "lucide-react";
import type { ElementType } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import { toast } from "sonner";

import { updateConversationContact } from "@/client-api/functions/chat";

import type {
  Conversation,
  ConversationContextResponse
} from "@/client-api/types/chat.type";
import { ContactNoteBox } from "@/components/contacts/ContactNote";
import { ChatContactTags } from "@/components/inbox/ChatContactTags";
import { ContactDrips } from "@/components/drips/ContactDrips";
import { ContactAvatar } from "@/components/inbox/ContactAvatar";
import {
  botPausedUntil,
  formatDateTime,
  replyingLabel,
  takeoverSourceLabel
} from "@/components/inbox/conversationLabels";
import { OffersStoppedControl } from "@/components/subscribers/OffersStoppedControl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import {
  describeHandoffReason,
  formatUntil,
  subscriberName,
  subscriberSubtitle
} from "@/lib/inbox";

// The media kinds worth listing under "Shared in this chat".
const sharedMediaKinds: Array<{
  type: string;
  label: string;
  icon: ElementType;
}> = [
  { type: "image", label: "Images", icon: ImageIcon },
  { type: "video", label: "Videos", icon: Video },
  { type: "document", label: "Documents", icon: FileText },
  { type: "audio", label: "Audio", icon: Headphones },
  { type: "location", label: "Locations", icon: MapPin }
];

export interface ContactNameFields {
  first: string;
  last: string;
  onFirstChange: (value: string) => void;
  onLastChange: (value: string) => void;
  onSave: () => void;
  isSaving: boolean;
}

/** "Open until 4:20 pm" or "Closed since 3 Dec, 4:20 pm". */
export const replyWindowText = (window?: Conversation["replyWindow"]) => {
  if (!window) return "Closed";
  const when = formatUntil(window.expiresAt);
  if (window.isOpen) return when ? `Open until ${when}` : "Open";
  return when ? `Closed since ${when}` : "Closed";
};

/**
 * The chat's details: the contact, the reply window, who's replying and
 * what was shared. Shown beside the chat on wide screens and in a dialog
 * on smaller ones. Status and assigning are in the chat header.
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
  const note = context?.subscriber?.note ?? conversation.subscriberId?.note;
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
  const replyWindow = conversation.replyWindow;
  const isInstagramConversation = conversation.channel === "instagram";
  const mediaCounts = new Map(
    (context?.mediaSummary || []).map((item) => [item._id, item.count])
  );
  const sharedMedia = sharedMediaKinds
    .map((kind) => ({ ...kind, count: mediaCounts.get(kind.type) || 0 }))
    .filter((kind) => kind.count > 0);

  return (
    <>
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

      <Separator className="my-4" />

      <section aria-label="Note" className="space-y-2">
        <p className="text-sm font-semibold">Note</p>
        <ContactNoteBox
          note={note}
          canEdit={can("conversations:reply")}
          onSave={saveNote}
          isSaving={isSavingNote}
        />
      </section>

      {can("contacts:manage") && (
        <>
          <Separator className="my-4" />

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

      <Separator className="my-4" />

      <div className="grid gap-3 text-sm">
        <div className="rounded-lg bg-muted/40 p-3">
          <p className="text-xs text-muted-foreground">Reply window</p>
          <p className="mt-1 font-medium">{replyWindowText(replyWindow)}</p>
        </div>
        <div className="rounded-lg bg-muted/40 p-3">
          <p className="text-xs text-muted-foreground">Who is replying</p>
          <p className="mt-1 font-medium">{replyingLabel(conversation)}</p>
          {botPausedUntil(conversation) && (
            <p className="text-xs text-muted-foreground">
              Bot paused until {formatUntil(botPausedUntil(conversation))}
            </p>
          )}
          {conversation.mode === "agent_manual" &&
            conversation.takeoverState?.manualTakeoverSource && (
              <p className="text-xs text-muted-foreground">
                Took over from{" "}
                {takeoverSourceLabel[
                  conversation.takeoverState.manualTakeoverSource
                ] || "the inbox"}
              </p>
            )}
        </div>
        {(conversation.status === "pending" ||
          (conversation.mode === "ai_fallback" &&
            conversation.takeoverState?.handoffRequestedAt)) && (
          <div className="rounded-lg bg-amber-50 p-3">
            <p className="text-xs text-amber-800">Handoff</p>
            <p className="mt-1 font-medium">
              {describeHandoffReason(conversation.takeoverState?.handoffReason)}
            </p>
            {conversation.takeoverState?.handoffRequestedAt && (
              <p className="text-xs text-muted-foreground">
                Requested{" "}
                {formatDateTime(conversation.takeoverState.handoffRequestedAt)}
              </p>
            )}
          </div>
        )}
      </div>

      <Separator className="my-4" />

      <div>
        <p className="mb-2 text-sm font-semibold">Contact</p>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between gap-3">
            <span className="text-muted-foreground">Opted in</span>
            <span>{context?.subscriber?.isOptedIn ? "Yes" : "No"}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-muted-foreground">
              Last message from them
            </span>
            <span>{formatDateTime(context?.subscriber?.lastInboundAt)}</span>
          </div>
          <ChatContactTags
            key={conversation._id}
            conversationId={conversation._id}
            tags={context?.subscriber?.tags || []}
            canEdit={can("conversations:reply")}
          />
          {context?.subscriber?._id &&
            !isInstagramConversation &&
            can("contacts:manage") && (
              <OffersStoppedControl
                key={context.subscriber._id}
                subscriberId={context.subscriber._id}
              />
            )}
        </div>
      </div>

      {context?.subscriber?._id &&
        !isInstagramConversation &&
        can("broadcasts:manage") && (
          <ContactDrips
            key={context.subscriber._id}
            subscriberId={context.subscriber._id}
          />
        )}

      <Separator className="my-4" />

      <div>
        <p className="mb-2 text-sm font-semibold">Shared in this chat</p>
        <div className="grid gap-2">
          {sharedMedia.length ? (
            sharedMedia.map(({ type, label, icon: Icon, count }) => (
              <div
                key={type}
                className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2 text-sm"
              >
                <span className="inline-flex items-center gap-2">
                  <Icon className="size-4" />
                  {label}
                </span>
                <Badge variant="outline">{count}</Badge>
              </div>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">
              Nothing has been shared in this chat yet.
            </p>
          )}
        </div>
      </div>
    </>
  );
}
