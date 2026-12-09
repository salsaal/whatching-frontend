import {
  Bot,
  FileText,
  Headphones,
  ImageIcon,
  Loader2,
  MapPin,
  Video
} from "lucide-react";
import type { ElementType } from "react";

import type {
  ChatBootstrapResponse,
  Conversation,
  ConversationContextResponse,
  ConversationStatus
} from "@/client-api/types/chat.type";
import type { TeamMember } from "@/client-api/types/organizations.type";
import { ContactDrips } from "@/components/drips/ContactDrips";
import { ContactAvatar } from "@/components/inbox/ContactAvatar";
import {
  botPausedUntil,
  formatDateTime,
  replyingLabel,
  statusOptions,
  takeoverSourceLabel
} from "@/components/inbox/conversationLabels";
import { OffersStoppedControl } from "@/components/subscribers/OffersStoppedControl";
import { Badge } from "@/components/ui/badge";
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
import { Separator } from "@/components/ui/separator";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import {
  STATUS_DESCRIPTIONS,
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

/**
 * The chat's details: the contact, who it's assigned to, its status, the
 * reply window and what was shared. Shown beside the chat on wide screens
 * and in a dialog on smaller ones.
 */
export function ConversationDetails({
  conversation,
  context,
  bootstrap,
  contactName,
  assigneeOptions,
  canAssign,
  isAssigning,
  onAssign,
  canManageStatus,
  isUpdatingStatus,
  onStatusChange
}: {
  conversation: Conversation;
  context?: ConversationContextResponse["data"];
  bootstrap?: ChatBootstrapResponse["data"];
  contactName: ContactNameFields;
  assigneeOptions: TeamMember[];
  canAssign: boolean;
  isAssigning: boolean;
  onAssign: (change: {
    conversationId: string;
    assignedToUserId: string | null;
  }) => void;
  canManageStatus: boolean;
  isUpdatingStatus: boolean;
  onStatusChange: (change: {
    conversationId: string;
    status: ConversationStatus;
  }) => void;
}) {
  const { can } = useCurrentMembership();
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

      <div className="space-y-2">
        <p className="text-sm font-semibold">Contact name</p>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label className="text-xs text-muted-foreground">First name</Label>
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
            <Label className="text-xs text-muted-foreground">Last name</Label>
            <Input
              className="mt-1"
              value={contactName.last}
              placeholder="Last name"
              onChange={(event) => contactName.onLastChange(event.target.value)}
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

      <Separator className="my-4" />

      <div className="space-y-3">
        <div>
          <p className="mb-1 text-xs font-medium text-muted-foreground">
            Assigned agent
          </p>
          <Select
            value={conversation.assignedTo?._id || "unassigned"}
            disabled={isAssigning || !canAssign}
            onValueChange={(value) =>
              onAssign({
                conversationId: conversation._id,
                assignedToUserId: value === "unassigned" ? null : value
              })
            }
          >
            <SelectTrigger
              className="w-full"
              title={
                canAssign
                  ? undefined
                  : "You need Conversations → Assign conversations access"
              }
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="unassigned">Unassigned</SelectItem>
              {assigneeOptions.map((member) => (
                <SelectItem key={member.userId._id} value={member.userId._id}>
                  {member.userId.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <p className="mb-1 text-xs font-medium text-muted-foreground">
            Status
          </p>
          <Select
            value={conversation.status}
            disabled={isUpdatingStatus || !canManageStatus}
            onValueChange={(value) =>
              onStatusChange({
                conversationId: conversation._id,
                status: value as ConversationStatus
              })
            }
          >
            <SelectTrigger
              className="w-full"
              title={
                canManageStatus
                  ? undefined
                  : "You need Conversations → Manage conversation status access"
              }
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {statusOptions
                .filter((option) => option.value !== "all")
                .map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          <p className="mt-1 text-xs text-muted-foreground">
            {STATUS_DESCRIPTIONS[conversation.status]}
          </p>
        </div>
      </div>

      <Separator className="my-4" />

      <div className="grid gap-3 text-sm">
        <div className="rounded-lg bg-muted/40 p-3">
          <p className="text-xs text-muted-foreground">Reply window</p>
          <p className="mt-1 font-medium">
            {replyWindow?.isOpen ? "Open" : "Closed"}
          </p>
          <p className="text-xs text-muted-foreground">
            Expires {formatDateTime(replyWindow?.expiresAt)}
          </p>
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
        <p className="mb-2 text-sm font-semibold">Subscriber</p>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between gap-3">
            <span className="text-muted-foreground">Opted in</span>
            <span>{context?.subscriber?.isOptedIn ? "Yes" : "No"}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-muted-foreground">Last inbound</span>
            <span>{formatDateTime(context?.subscriber?.lastInboundAt)}</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {(context?.subscriber?.tags || []).map((tag) => (
              <Badge key={tag} variant="secondary">
                {tag}
              </Badge>
            ))}
          </div>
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

      <Separator className="my-4" />

      <div className="rounded-lg bg-primary/5 p-3 text-sm">
        <div className="flex items-center gap-2 font-medium text-primary">
          <Bot className="size-4" />
          Bot readiness
        </div>
        <p className="mt-1 text-muted-foreground">
          Meta: {bootstrap?.messaging.metaStatus || "pending"} · Default flow:{" "}
          {bootstrap?.bot.defaultFlowReady ? "ready" : "missing"}
        </p>
      </div>
    </>
  );
}
