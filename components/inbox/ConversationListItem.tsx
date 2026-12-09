import { Badge } from "@/components/ui/badge";
import type { Conversation } from "@/client-api/types/chat.type";
import { ContactAvatar } from "@/components/inbox/ContactAvatar";
import {
  formatDateTime,
  priorityClass,
  statusClass,
  statusLabel
} from "@/components/inbox/conversationLabels";
import {
  STATUS_DESCRIPTIONS,
  describeLastMessage,
  formatListTime,
  subscriberName
} from "@/lib/inbox";
import { cn } from "@/lib/utils";
import { formatUnreadBadge } from "@/stores/inboxUnreadStore";

export function ConversationListItem({
  conversation,
  selected,
  senderLabel,
  draft,
  onSelect
}: {
  conversation: Conversation;
  selected: boolean;
  senderLabel?: string;
  /** Unsent text left in this chat, shown instead of the last message. */
  draft?: string;
  onSelect: () => void;
}) {
  const name = subscriberName(conversation);
  const isUnread = conversation.unreadCount > 0;
  const spamMutedUntil = conversation.subscriberId?.spamMutedUntil;
  const isSpamMuted = Boolean(
    spamMutedUntil && new Date(spamMutedUntil).getTime() > Date.now()
  );
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex w-full cursor-pointer gap-2.5 border-b p-2.5 text-left transition hover:bg-muted/50",
        selected && "bg-primary/5"
      )}
    >
      <ContactAvatar
        conversation={conversation}
        className="size-9"
        withChannel
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p
            className={cn(
              "truncate text-sm",
              isUnread ? "font-bold" : "font-medium"
            )}
            title={name}
          >
            {name}
          </p>
          <span
            className={cn(
              "shrink-0 text-[11px]",
              isUnread ? "font-medium text-primary" : "text-muted-foreground"
            )}
          >
            {formatListTime(
              conversation.lastMessageAt || conversation.updatedAt
            )}
          </span>
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-2">
          <p className="line-clamp-1 min-w-0 text-xs text-muted-foreground">
            {draft ? (
              <>
                <span className="font-medium text-primary">Draft: </span>
                {draft}
              </>
            ) : (
              describeLastMessage(conversation.lastMessage)
            )}
          </p>
          {isUnread && (
            <span
              className="flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none font-semibold text-primary-foreground"
              aria-label={`${conversation.unreadCount} unread`}
            >
              {formatUnreadBadge(conversation.unreadCount)}
            </span>
          )}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1">
          {/* Open is the usual state; only the others get a chip. */}
          {conversation.status === "pending" && (
            <Badge
              className={cn(
                "px-1.5 py-0 text-[10px]",
                statusClass[conversation.status]
              )}
              title={STATUS_DESCRIPTIONS.pending}
            >
              {statusLabel.pending}
            </Badge>
          )}
          {conversation.status === "resolved" && (
            <Badge
              variant="outline"
              className="px-1.5 py-0 text-[10px] font-normal text-muted-foreground"
              title={STATUS_DESCRIPTIONS.resolved}
            >
              {statusLabel.resolved}
            </Badge>
          )}
          {conversation.priority !== "normal" && (
            <Badge
              variant="secondary"
              className={cn(
                "px-1.5 py-0 text-[10px] capitalize",
                priorityClass[conversation.priority]
              )}
            >
              {conversation.priority}
            </Badge>
          )}
          {conversation.channel === "whatsapp" && senderLabel && (
            <Badge
              variant="outline"
              className="max-w-28 truncate px-1.5 py-0 text-[10px]"
              title={senderLabel}
            >
              {senderLabel}
            </Badge>
          )}
          {isSpamMuted && spamMutedUntil && (
            <Badge
              variant="outline"
              className="px-1.5 py-0 text-[10px] text-amber-700"
              title={
                conversation.subscriberId?.spamMutedReason ||
                "Automated replies muted for this contact"
              }
            >
              Muted until {formatDateTime(spamMutedUntil)}
            </Badge>
          )}
        </div>
      </div>
    </button>
  );
}
