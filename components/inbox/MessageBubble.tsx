import {
  CheckCheck,
  CircleAlert,
  Clock3,
  ContactRound,
  CreditCard,
  FileText,
  Globe,
  Headphones,
  ImageIcon,
  MapPin,
  MessageSquareText,
  MessageSquareReply,
  Smartphone,
  Video,
  X
} from "lucide-react";
import { type ElementType, memo } from "react";

import type { ChatMessage, Conversation } from "@/client-api/types/chat.type";
import {
  REMOVED_FILE_TEXT,
  RemovedFileKind,
  describeReaction,
  describeUnsupportedMessage,
  OLD_DELETION_TEXT,
  formatClockTime,
  getCarouselCards,
  getString,
  isOldDeletionNote,
  isReactionMessage,
  isUnsupportedMessageText,
  messageTimestamp,
  notSavedFileKind,
  notSavedFileText,
  removedFileKind,
  rewriteSystemNote
} from "@/lib/inbox";
import {
  MEDIA_MESSAGE_TYPES,
  MessageMediaPreview,
  ReplyContext,
  canReplyToMessage,
  getAttachmentName,
  getInteractiveActions,
  getMessageContacts,
  getMessageLocation,
  getMessageMedia,
  messageText,
  notDeliveredLine,
  toExternalUrl
} from "@/lib/inboxMessages";
import { CarouselCards, WhatsAppText } from "@/components/inbox/MessageParts";
import {
  TemplateMessageContent,
  templateSnapshotOf
} from "@/components/inbox/TemplateMessage";
import { FilledFormCard, SentFormFooter } from "@/components/inbox/FormMessage";
import { formButtonOf, formOfMessage } from "@/lib/forms";
import { PlansLink } from "@/components/billing/PlansLink";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { commentReplyOf } from "@/lib/instagram";
import { cn } from "@/lib/utils";

const REMOVED_FILE_ICONS: Record<RemovedFileKind, ElementType> = {
  photo: ImageIcon,
  video: Video,
  audio: Headphones,
  document: FileText
};

/** In place of a photo, video, voice note or file removed after 15 days. */
function RemovedFileNote({
  kind,
  filename
}: {
  kind: RemovedFileKind;
  filename?: string | null;
}) {
  const Icon = REMOVED_FILE_ICONS[kind];
  return (
    <div className="mb-2 flex items-start gap-2 rounded-lg bg-black/5 p-2 opacity-80">
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">
        <p className="text-xs">{REMOVED_FILE_TEXT}</p>
        {filename && (
          <p className="truncate text-xs opacity-75" title={filename}>
            {filename}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * In place of a file that wasn't saved because the workspace had no plan
 * when it came in (owner, 10 Dec). Owners and admins get "Choose a plan"
 * as a link to the plans page; the rest of the team, the sentence alone.
 */
function NotSavedFileNote({
  kind,
  filename
}: {
  kind: RemovedFileKind;
  filename?: string | null;
}) {
  const { isOwnerOrAdmin } = useCurrentMembership();
  const Icon = REMOVED_FILE_ICONS[kind];
  return (
    <div className="mb-2 flex items-start gap-2 rounded-lg bg-black/5 p-2 opacity-80">
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">
        <p className="text-xs">
          {notSavedFileText(kind)}{" "}
          {isOwnerOrAdmin ? (
            <PlansLink className="font-medium underline underline-offset-2">
              Choose a plan
            </PlansLink>
          ) : (
            "Choose a plan"
          )}{" "}
          to keep files.
        </p>
        {filename && (
          <p className="truncate text-xs opacity-75" title={filename}>
            {filename}
          </p>
        )}
      </div>
    </div>
  );
}

const renderOutboundStatusIcon = (status: ChatMessage["status"]) => {
  if (status === "queued") {
    return <Clock3 className="size-3" aria-label="Queued" />;
  }

  if (status === "failed") {
    return <X className="size-3 text-red-300" aria-label="Failed" />;
  }

  if (status === "delivered" || status === "read") {
    return (
      <CheckCheck
        className={cn("size-3", status === "read" && "text-sky-200")}
        aria-label={status === "read" ? "Read" : "Delivered"}
      />
    );
  }

  return <CheckCheck className="size-3" aria-label="Sent" />;
};
export const AUTO_REPLY_LABEL = "Automatic reply";
export const AUTO_REPLY_HINT =
  "Sent automatically by their WhatsApp. The bot didn't answer it.";

type MessageBubbleProps = Parameters<typeof MessageBubbleView>[0];

const sameReplyContext = (a?: ReplyContext | null, b?: ReplyContext | null) =>
  a === b ||
  (Boolean(a) &&
    Boolean(b) &&
    a?.messageId === b?.messageId &&
    a?.metaMessageId === b?.metaMessageId &&
    a?.previewText === b?.previewText);

/**
 * A row redraws only when its own message (or what's shown with it)
 * changes, not every time the inbox around it does: a status tick or a new
 * chat in the list used to redraw every message in the open chat.
 */
export const sameBubble = (
  prev: MessageBubbleProps,
  next: MessageBubbleProps
) =>
  prev.message === next.message &&
  prev.channel === next.channel &&
  prev.reaction === next.reaction &&
  prev.isAppNumber === next.isAppNumber &&
  prev.senderLabel === next.senderLabel &&
  prev.replyPreview === next.replyPreview &&
  prev.onPreview === next.onPreview &&
  prev.onReplyTo === next.onReplyTo &&
  sameReplyContext(prev.replyContext, next.replyContext);

function MessageBubbleView({
  message,
  channel,
  reaction,
  onPreview,
  onReplyTo,
  replyContext,
  replyPreview,
  senderLabel,
  isAppNumber = false
}: {
  message: ChatMessage;
  channel?: Conversation["channel"];
  /** The chat's number is also used in the WhatsApp Business app. */
  isAppNumber?: boolean;
  /** The customer's emoji reaction on this message, if any. */
  reaction?: string;
  onPreview: (preview: MessageMediaPreview) => void;
  onReplyTo: (message: ChatMessage) => void;
  replyContext?: ReplyContext | null;
  replyPreview?: ChatMessage | null;
  /** Who sent it, shown above (the first of a run from the same sender). */
  senderLabel?: string | null;
}) {
  const isOutbound = message.direction === "outbound";
  const isSystem =
    message.direction === "system" || message.senderRole === "system";
  const fromPhone =
    isOutbound && Boolean(message.payload?.sentFromWhatsAppBusinessApp);
  // A comment reply's private message (backend bd9fbb7).
  const commentReply = isOutbound ? commentReplyOf(message.payload) : null;
  const isEdited = Boolean(message.payload?.edited);
  const isDeleted = Boolean(message.payload?.revoked);
  const stickerUrl =
    message.displayType === "sticker"
      ? message.attachment?.mediaUrl || getString(message.payload?.mediaUrl)
      : "";
  // A sent template draws from what the customer saw (header, body,
  // footer, buttons); its payload's media and text aren't read again.
  const templateSnapshot = templateSnapshotOf(message);
  const attachmentName = getAttachmentName(message);
  const mediaPreviews = templateSnapshot ? [] : getMessageMedia(message);
  const imageVideoPreviews = mediaPreviews.filter((item) =>
    ["image", "video"].includes(item.type)
  );
  const documentPreviews = mediaPreviews.filter(
    (item) => item.type === "document"
  );
  const audioPreviews = mediaPreviews.filter((item) => item.type === "audio");
  const contacts = templateSnapshot ? [] : getMessageContacts(message);
  const location = templateSnapshot ? null : getMessageLocation(message);
  const interactiveActions = templateSnapshot
    ? []
    : getInteractiveActions(message);
  const carouselCards = templateSnapshot
    ? []
    : getCarouselCards(message.payload);
  // A WhatsApp form sent in the chat, or one the customer filled in.
  const chatForm = formOfMessage(message);
  const filledForm = !isOutbound && chatForm?.answers ? chatForm : null;
  const sentForm =
    isOutbound && chatForm && !chatForm.answers ? chatForm : null;
  const removedKind = removedFileKind(message);
  const notSavedKind = notSavedFileKind(message);
  // Media messages carry a label like "📷 Photo" as their text; the media
  // (or the removed or not-saved note) already says that, so only the
  // caption shows.
  const bodyText =
    (MEDIA_MESSAGE_TYPES.has(message.type) && mediaPreviews.length) ||
    removedKind ||
    notSavedKind
      ? getString(message.payload?.caption)
      : messageText(message);
  // Meta's details say what it was; older ones only carry the stored label.
  const isUnsupported =
    !isOutbound &&
    (message.displayType || message.type) === "unknown" &&
    (Boolean(message.payload?.unsupported) ||
      isUnsupportedMessageText(bodyText));
  if (isSystem) {
    return (
      <div className="flex justify-center">
        <div className="max-w-md rounded-full bg-muted px-3 py-1 text-center text-xs text-muted-foreground">
          {rewriteSystemNote(messageText(message))}
        </div>
      </div>
    );
  }

  // A reaction whose message isn't loaded (loaded ones show on the message).
  if (isReactionMessage(message)) {
    return (
      <div className="flex justify-center">
        <div className="max-w-md rounded-full bg-muted px-3 py-1 text-center text-xs text-muted-foreground">
          {describeReaction(message)}
          <span className="ml-1.5 opacity-70">
            {formatClockTime(messageTimestamp(message))}
          </span>
        </div>
      </div>
    );
  }

  // A deletion from before 8 Dec, kept as its own row (it can't be tied
  // back to the message it removed): a small line, not a bubble.
  if (isOldDeletionNote(message)) {
    return (
      <div className="flex justify-center">
        <div className="max-w-md rounded-full bg-muted px-3 py-1 text-center text-xs text-muted-foreground">
          {OLD_DELETION_TEXT}
          <span className="ml-1.5 opacity-70">
            {formatClockTime(messageTimestamp(message))}
          </span>
        </div>
      </div>
    );
  }

  // Deleted by the customer or in the phone app: the content is gone.
  if (isDeleted) {
    return (
      <div className={cn("flex", isOutbound ? "justify-end" : "justify-start")}>
        <div
          className={cn(
            "max-w-[78%] rounded-2xl px-3 py-2 text-sm shadow-xs",
            isOutbound
              ? "rounded-br-sm bg-primary/70 text-primary-foreground"
              : "rounded-bl-sm bg-white text-muted-foreground"
          )}
        >
          <p className="italic">This message was deleted</p>
          <div
            className={cn(
              "mt-1 flex items-center justify-end gap-1 text-[10px]",
              isOutbound
                ? "text-primary-foreground/75"
                : "text-muted-foreground"
            )}
          >
            {fromPhone && <Smartphone className="size-3" aria-hidden />}
            {formatClockTime(messageTimestamp(message))}
          </div>
        </div>
      </div>
    );
  }

  const reactionBadge = reaction ? (
    <span
      className={cn(
        "absolute -bottom-3 flex h-6 min-w-6 items-center justify-center rounded-full border bg-white px-1 text-sm leading-none shadow-xs",
        isOutbound ? "right-2" : "left-2"
      )}
      title={`The customer reacted ${reaction}`}
    >
      {reaction}
    </span>
  ) : null;

  // Stickers sit on the chat background, without a bubble, like WhatsApp.
  if (stickerUrl) {
    return (
      <div
        className={cn(
          "flex",
          isOutbound ? "justify-end" : "justify-start",
          reaction && "pb-3"
        )}
      >
        <div className="relative flex flex-col items-end gap-0.5">
          <button
            type="button"
            className="cursor-pointer"
            onClick={() =>
              onPreview({ type: "image", url: stickerUrl, name: "Sticker" })
            }
          >
            <img
              src={stickerUrl}
              alt={
                message.payload?.sticker?.animated
                  ? "Animated sticker"
                  : "Sticker"
              }
              loading="lazy"
              decoding="async"
              className="size-32 object-contain"
            />
          </button>
          <span className="rounded-full bg-white/80 px-1.5 text-[10px] text-muted-foreground">
            {formatClockTime(messageTimestamp(message))}
          </span>
          {reactionBadge}
        </div>
      </div>
    );
  }

  // Why it wasn't delivered, in the server's plain words.
  const isPaymentFailure =
    message.status === "failed" && message.errorCategory === "payment";
  const notDeliveredText = notDeliveredLine(message);

  const metaRow = (
    <div
      className={cn(
        "mt-1 flex items-center justify-end gap-1 text-[10px]",
        isOutbound ? "text-primary-foreground/75" : "text-muted-foreground"
      )}
    >
      {fromPhone && (
        <span className="mr-1 inline-flex items-center gap-0.5">
          <Smartphone className="size-3" aria-hidden />
          From your phone
        </span>
      )}
      {commentReply && (
        <span
          className="mr-1 inline-flex items-center gap-0.5"
          title={
            commentReply.ruleName
              ? `Sent by the comment reply “${commentReply.ruleName}”`
              : undefined
          }
        >
          <MessageSquareText className="size-3" aria-hidden />
          About their comment
        </span>
      )}
      {isEdited && <span className="mr-1">Edited</span>}
      {formatClockTime(messageTimestamp(message))}
      {isOutbound && renderOutboundStatusIcon(message.status)}
    </div>
  );

  const row = (
    <div
      className={cn(
        "group flex items-center gap-2",
        isOutbound ? "justify-end" : "justify-start",
        reaction && "pb-3"
      )}
      onDoubleClick={() => {
        if (canReplyToMessage(message)) onReplyTo(message);
      }}
    >
      {!isOutbound && canReplyToMessage(message) && (
        <button
          type="button"
          className="order-2 flex size-8 cursor-pointer items-center justify-center rounded-full border bg-white text-muted-foreground opacity-0 shadow-sm transition hover:text-primary group-hover:opacity-100"
          onClick={() => onReplyTo(message)}
          title="Reply"
        >
          <MessageSquareReply className="size-4" />
        </button>
      )}
      <div
        className={cn(
          "relative min-w-0 max-w-[78%] rounded-2xl px-3 py-2 text-sm shadow-xs",
          isOutbound
            ? "rounded-br-sm bg-primary text-primary-foreground"
            : "rounded-bl-sm bg-white"
        )}
      >
        {imageVideoPreviews.length > 0 && (
          <div
            className={cn(
              // A set width too, so the bubble doesn't widen as it loads.
              "mb-2 grid w-72 max-w-full gap-2",
              imageVideoPreviews.length > 1 && "grid-cols-2"
            )}
          >
            {imageVideoPreviews.map((preview) => (
              <button
                key={preview.url}
                type="button"
                onClick={() => onPreview(preview)}
                className="group relative cursor-pointer overflow-hidden rounded-lg bg-black/5 text-left"
              >
                {preview.type === "image" ? (
                  // A fixed size, so the chat doesn't move while it loads.
                  <img
                    src={preview.url}
                    alt={preview.name}
                    loading="lazy"
                    decoding="async"
                    className={cn(
                      "w-full object-cover transition group-hover:scale-[1.02]",
                      imageVideoPreviews.length > 1 ? "h-32" : "h-56"
                    )}
                  />
                ) : (
                  <video
                    src={preview.url}
                    className={cn(
                      "w-full object-cover",
                      imageVideoPreviews.length > 1 ? "h-32" : "h-56"
                    )}
                    preload="metadata"
                    muted
                    playsInline
                  />
                )}
              </button>
            ))}
          </div>
        )}
        {replyContext && (
          <div
            className={cn(
              "mb-2 rounded-lg border-l-2 px-2 py-1 text-xs",
              isOutbound
                ? "border-primary-foreground/40 bg-primary-foreground/10 text-primary-foreground/80"
                : "border-primary bg-muted text-muted-foreground"
            )}
          >
            <p className="font-medium">
              Reply to {replyPreview ? messageText(replyPreview) : "message"}
            </p>
            {replyPreview ? (
              <p className="mt-0.5 line-clamp-2 opacity-80">
                {getAttachmentName(replyPreview)}
              </p>
            ) : (
              <p className="mt-0.5 opacity-80">
                {replyContext.previewText ||
                  (replyContext.messageId
                    ? `Message ${replyContext.messageId.slice(-6)}`
                    : "WhatsApp message")}
              </p>
            )}
          </div>
        )}
        {removedKind && (
          <RemovedFileNote
            kind={removedKind}
            filename={message.attachment?.filename}
          />
        )}
        {notSavedKind && (
          <NotSavedFileNote
            kind={notSavedKind}
            filename={message.attachment?.filename}
          />
        )}
        {audioPreviews.map((preview) => (
          <div key={preview.url} className="mb-2 space-y-1">
            <audio
              controls
              preload="metadata"
              src={preview.url}
              aria-label={preview.name}
              className="h-10 w-64 max-w-full"
            />
            {preview.name !== "Voice message" && (
              <p className="truncate text-xs opacity-75" title={preview.name}>
                {preview.name}
              </p>
            )}
          </div>
        ))}
        {documentPreviews.map((preview) => (
          <a
            key={preview.url}
            href={preview.url}
            target="_blank"
            rel="noreferrer"
            className="mb-2 flex items-center gap-2 rounded-lg bg-black/5 p-2"
          >
            <FileText className="size-4" />
            <span className="truncate" title={preview.name || attachmentName}>
              {preview.name || attachmentName}
            </span>
          </a>
        ))}
        {location && (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${location.latitude},${location.longitude}`}
            target="_blank"
            rel="noreferrer"
            className="mb-2 flex items-start gap-3 rounded-lg bg-black/5 p-2"
          >
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/80">
              <MapPin className="size-4 text-primary" />
            </div>
            <div className="min-w-0">
              <p className="truncate font-medium" title={location.name}>
                {location.name || "Shared location"}
              </p>
              <p className="truncate text-xs opacity-75">
                {location.address ||
                  `${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}`}
              </p>
            </div>
          </a>
        )}
        {contacts.length > 0 && (
          <div className="mb-2 space-y-2">
            {contacts.map((contact) => (
              <div
                key={contact.key}
                className="flex items-center gap-3 rounded-lg bg-black/5 p-2"
              >
                <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/80">
                  <ContactRound className="size-4 text-primary" />
                </div>
                <div className="min-w-0">
                  <p className="truncate font-medium" title={contact.name}>
                    {contact.name}
                  </p>
                  {contact.phone && (
                    <p className="truncate text-xs opacity-75">
                      {contact.phone}
                    </p>
                  )}
                  {contact.email && (
                    <p className="truncate text-xs opacity-75">
                      {contact.email}
                    </p>
                  )}
                  {contact.website && (
                    <a
                      href={toExternalUrl(contact.website)}
                      target="_blank"
                      rel="noreferrer"
                      title={contact.website}
                      className={cn(
                        "mt-1 inline-flex max-w-full items-center gap-1 truncate text-xs font-medium underline-offset-2 hover:underline",
                        isOutbound ? "text-primary-foreground" : "text-primary"
                      )}
                    >
                      <Globe className="size-3 shrink-0" />
                      <span className="truncate">{contact.website}</span>
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        {templateSnapshot ? (
          <TemplateMessageContent
            template={templateSnapshot}
            isOutbound={isOutbound}
            onPreview={onPreview}
            footerSlot={metaRow}
          />
        ) : filledForm ? (
          <FilledFormCard form={filledForm} />
        ) : isUnsupported ? (
          <p className="text-muted-foreground italic">
            {describeUnsupportedMessage(
              message.payload?.unsupported,
              channel,
              isAppNumber
            )}
          </p>
        ) : (
          contacts.length === 0 &&
          !location &&
          bodyText && (
            <p className="whitespace-pre-wrap break-words">
              <WhatsAppText text={bodyText} />
            </p>
          )
        )}
        {sentForm && (
          <SentFormFooter
            form={sentForm}
            buttonText={formButtonOf(message)}
            isOutbound={isOutbound}
          />
        )}
        {carouselCards.length > 0 && (
          <CarouselCards
            cards={carouselCards}
            isOutbound={isOutbound}
            onPreview={onPreview}
          />
        )}
        {interactiveActions.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {interactiveActions.map((action) => (
              <span
                key={action}
                className={cn(
                  "rounded-full border px-2 py-1 text-xs",
                  isOutbound
                    ? "border-primary-foreground/30 text-primary-foreground"
                    : "bg-muted text-foreground"
                )}
              >
                {action}
              </span>
            ))}
          </div>
        )}
        {!templateSnapshot && metaRow}
        {notDeliveredText && (
          <div
            className={cn(
              "mt-2 flex items-start gap-2 rounded-lg p-2 text-xs",
              isOutbound
                ? "bg-primary-foreground/10"
                : "bg-destructive/10 text-destructive"
            )}
          >
            {isPaymentFailure ? (
              <CreditCard className="mt-0.5 size-3.5 shrink-0" />
            ) : (
              <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
            )}
            <span>
              {notDeliveredText}
              {message.paymentSetupUrl && (
                <>
                  {" "}
                  <a
                    href={message.paymentSetupUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium underline underline-offset-2"
                  >
                    Add payment method
                  </a>
                </>
              )}
            </span>
          </div>
        )}
        {reactionBadge}
      </div>
      {isOutbound && canReplyToMessage(message) && (
        <button
          type="button"
          className="order-first flex size-8 cursor-pointer items-center justify-center rounded-full border bg-white text-muted-foreground opacity-0 shadow-sm transition hover:text-primary group-hover:opacity-100"
          onClick={() => onReplyTo(message)}
          title="Reply"
        >
          <MessageSquareReply className="size-4" />
        </button>
      )}
    </div>
  );
  // Messages from a connected store say which order, or which cart
  // reminder, they are.
  const storeOrderNumber = message.payload?.storeOrder?.orderNumber;
  const storeCart = message.payload?.storeCart;
  const storeLabel = storeOrderNumber
    ? `Store · Order #${storeOrderNumber}`
    : storeCart
      ? `Store · Cart reminder${storeCart.step ? ` ${storeCart.step}` : ""}`
      : null;
  // Another business's automatic answer to our template.
  const isAutoReply = !isOutbound && Boolean(message.autoReply);
  const topLabel = isAutoReply ? AUTO_REPLY_LABEL : storeLabel || senderLabel;
  if (!topLabel) return row;
  return (
    <div className="flex flex-col gap-1">
      <p
        className={cn(
          "px-1 text-[11px] font-medium text-muted-foreground",
          isOutbound ? "self-end" : "self-start"
        )}
        title={isAutoReply ? AUTO_REPLY_HINT : undefined}
      >
        {topLabel}
      </p>
      {row}
    </div>
  );
}

export const MessageBubble = memo(MessageBubbleView, sameBubble);
