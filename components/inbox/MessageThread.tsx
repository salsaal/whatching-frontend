import { ArrowDown, Loader2, Smartphone } from "lucide-react";
import { Fragment, Ref, UIEvent, useMemo } from "react";

import type { ChatMessage, Conversation } from "@/client-api/types/chat.type";
import { MessageBubble } from "@/components/inbox/MessageBubble";
import { QueryErrorState } from "@/components/shared/QueryErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import {
  dayKey,
  formatDayDivider,
  formatUntil,
  messageTimestamp
} from "@/lib/inbox";
import {
  MessageMediaPreview,
  ReplyContext,
  getMessageMetaId,
  getReplyContext,
  senderLabelsForThread
} from "@/lib/inboxMessages";
import { useAuthStore } from "@/stores/authStore";

function ThreadSkeleton() {
  return (
    <div className="space-y-4 p-4">
      <Skeleton className="h-14 w-2/3 rounded-2xl" />
      <Skeleton className="ml-auto h-16 w-1/2 rounded-2xl" />
      <Skeleton className="h-20 w-3/4 rounded-2xl" />
    </div>
  );
}

/** The open chat's messages, oldest at the top. */
export function MessageThread({
  scrollRef,
  contentRef,
  onScroll,
  hasNewBelow = false,
  onShowNewMessages,
  contextConversation,
  messages,
  threadMessages,
  messagesById,
  reactions,
  replyContextCache,
  isMessagesLoading,
  isMessagesError,
  isFetchingOlderMessages,
  hasOlderMessages,
  chatIsAppNumber,
  phoneReplyPausedUntil,
  isResumingBot,
  onResumeBot,
  onPreview,
  onReplyTo
}: {
  scrollRef: Ref<HTMLDivElement>;
  /** The messages themselves, watched for late growth (photos loading). */
  contentRef?: Ref<HTMLDivElement>;
  onScroll: (event: UIEvent<HTMLDivElement>) => void;
  /** A message came in below while they read older ones. */
  hasNewBelow?: boolean;
  onShowNewMessages?: () => void;
  contextConversation: Conversation;
  messages: ChatMessage[];
  /** `messages` without reactions shown on their message. */
  threadMessages: ChatMessage[];
  messagesById: {
    byId: Map<string, ChatMessage>;
    byMetaId: Map<string, ChatMessage>;
  };
  reactions: Map<string, string>;
  replyContextCache: Record<string, ReplyContext>;
  isMessagesLoading: boolean;
  isMessagesError: boolean;
  isFetchingOlderMessages: boolean;
  hasOlderMessages: boolean;
  chatIsAppNumber: boolean;
  phoneReplyPausedUntil: string | null;
  isResumingBot: boolean;
  // Left out for people who can't change a chat's status.
  onResumeBot?: (conversationId: string) => void;
  onPreview: (preview: MessageMediaPreview) => void;
  onReplyTo: (message: ChatMessage) => void;
}) {
  const currentUserId = useAuthStore((state) => state.user?._id);
  const senderLabels = useMemo(
    () => senderLabelsForThread(threadMessages, currentUserId),
    [currentUserId, threadMessages]
  );
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        // Our own code keeps the reader in place when older messages load;
        // the browser's own adjusting would move them twice.
        className="min-h-0 flex-1 overflow-y-auto p-3 [overflow-anchor:none] md:p-4"
        onScroll={onScroll}
      >
        {isMessagesLoading ? (
          <ThreadSkeleton />
        ) : isMessagesError ? (
          <QueryErrorState message="Messages could not be loaded for this conversation." />
        ) : messages.length ? (
          <div ref={contentRef} className="space-y-3">
            {!hasOlderMessages && messages.length > 0 && (
              <p className="py-2 text-center text-xs text-muted-foreground">
                {chatIsAppNumber
                  ? "Earlier messages stay in the WhatsApp Business app."
                  : "This is the start of the chat."}
              </p>
            )}
            {threadMessages.map((message, index) => {
              const replyContext =
                getReplyContext(message) ||
                replyContextCache[message._id] ||
                null;
              const startsNewDay =
                index === 0 ||
                dayKey(messageTimestamp(message)) !==
                  dayKey(messageTimestamp(threadMessages[index - 1]));
              const metaId = getMessageMetaId(message);
              return (
                <Fragment key={message._id}>
                  {startsNewDay && (
                    <div className="flex justify-center py-1">
                      <span className="rounded-md bg-white px-2.5 py-1 text-[11px] font-medium text-muted-foreground shadow-xs">
                        {formatDayDivider(messageTimestamp(message))}
                      </span>
                    </div>
                  )}
                  <MessageBubble
                    message={message}
                    channel={contextConversation?.channel}
                    reaction={metaId ? reactions.get(metaId) : undefined}
                    isAppNumber={chatIsAppNumber}
                    onPreview={onPreview}
                    onReplyTo={onReplyTo}
                    replyContext={replyContext}
                    senderLabel={senderLabels.get(message._id)}
                    replyPreview={
                      (replyContext?.messageId
                        ? messagesById.byId.get(replyContext.messageId)
                        : null) ||
                      (replyContext?.metaMessageId
                        ? messagesById.byMetaId.get(replyContext.metaMessageId)
                        : null) ||
                      null
                    }
                  />
                </Fragment>
              );
            })}
            {phoneReplyPausedUntil && contextConversation && (
              <div className="flex justify-center">
                <div className="flex max-w-md flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-2xl bg-muted px-3 py-1.5 text-center text-xs text-muted-foreground">
                  <Smartphone className="size-3.5" aria-hidden />
                  <span>
                    You replied from your phone. The bot is paused until{" "}
                    {formatUntil(phoneReplyPausedUntil)}.
                  </span>
                  {onResumeBot && (
                    <button
                      type="button"
                      disabled={isResumingBot}
                      onClick={() => onResumeBot(contextConversation._id)}
                      className="cursor-pointer font-medium text-primary hover:underline disabled:opacity-60"
                    >
                      Turn the bot back on
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            No messages in this conversation yet.
          </div>
        )}
      </div>
      {/* Over the messages, not in among them, so nothing moves. */}
      {isFetchingOlderMessages && (
        <div className="pointer-events-none absolute top-2 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs text-muted-foreground shadow-md">
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
          Loading earlier messages…
        </div>
      )}
      {hasNewBelow && onShowNewMessages && (
        <button
          type="button"
          onClick={onShowNewMessages}
          className="absolute bottom-3 left-1/2 inline-flex -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground shadow-md transition hover:bg-primary/90"
        >
          <ArrowDown className="size-3.5" aria-hidden />
          New messages
        </button>
      )}
    </div>
  );
}
