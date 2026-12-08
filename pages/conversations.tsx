"use client";

import {
  ArrowLeft,
  Bot,
  Check,
  CheckCheck,
  ChevronDown,
  Clock3,
  ContactRound,
  CreditCard,
  FileText,
  Globe,
  Headphones,
  ImageIcon,
  Inbox,
  Instagram,
  Loader2,
  MapPin,
  MessageCircle,
  MessageSquareReply,
  MoreHorizontal,
  Paperclip,
  Search,
  Send,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Video,
  X
} from "lucide-react";
import {
  ChangeEvent,
  DragEvent,
  ElementType,
  FormEvent,
  Fragment,
  KeyboardEvent,
  useCallback,
  useEffect,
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
import { useRouter } from "next/router";
import { toast } from "sonner";

import {
  assignConversation,
  deleteConversation,
  getChatBootstrap,
  getConversationContext,
  getConversationMessages,
  getConversations,
  markConversationRead,
  resumeConversationBot,
  sendConversationReply,
  sendTemplateMessage,
  updateConversationStatus
} from "@/client-api/functions/chat";
import { getTeam } from "@/client-api/functions/organizations";
import {
  NO_PUBLISHED_FLOW_MESSAGE,
  getBotCanvasTriggers,
  isNoPublishedFlowError
} from "@/client-api/functions/bot";
import {
  getAllSubscribers,
  getSubscriberById,
  updateSubscriber
} from "@/client-api/functions/subscribers";
import { getAllTemplates } from "@/client-api/functions/templates";
import { listQuickReplies } from "@/client-api/functions/quickReplies";
import type { QuickReply } from "@/client-api/types/quickReplies.type";
import { VariableMappingRows } from "@/components/broadcasts/VariableMappingRows";
import { TemplatePickerList } from "@/components/templates/TemplatePickerList";
import { WhatsAppPreview } from "@/components/whatsapp/WhatsAppPreview";
import {
  defaultMappingForSlot,
  getTemplateVariableSlots,
  isMappingComplete,
  resolveSlotValue,
  VariableMapping
} from "@/lib/templateVariables";
import { getMediaById } from "@/client-api/functions/media";
import {
  ChatMessage,
  Conversation,
  ConversationChannel,
  ConversationListResponse,
  ConversationMessagesResponse,
  ConversationMode,
  ConversationStatus,
  TemplateSendComponent
} from "@/client-api/types/chat.type";
import { FaWhatsapp } from "react-icons/fa";
import { MediaAsset } from "@/client-api/types/media.type";
import { Subscriber } from "@/client-api/types/subscribers.type";
import {
  MessageTemplate,
  TemplateComponent
} from "@/client-api/types/templates.type";
import MediaPickerDialog from "@/components/media/MediaPickerDialog";
import { MediaUploadButton } from "@/components/media/MediaUploadButton";
import { mediaKindOf } from "@/lib/mediaUpload";
import { useRealtimeSocket } from "@/components/app/RealtimeProvider";
import { useChatReadMarker } from "@/hooks/useChatReadMarker";
import {
  formatUnreadBadge,
  useInboxUnreadStore
} from "@/stores/inboxUnreadStore";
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
  DialogDescription,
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { ContactAvatar } from "@/components/inbox/ContactAvatar";
import { ContactDrips } from "@/components/drips/ContactDrips";
import { OffersStoppedControl } from "@/components/subscribers/OffersStoppedControl";
import { isStopPromotionsLabel } from "@/lib/drips";
import { commentReplyOf, INSTAGRAM_WINDOW_CLOSED_TEXT } from "@/lib/instagram";
import { useWorkspacePaused } from "@/lib/workspacePause";
import { QueryErrorState } from "@/components/shared/QueryErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import AppLayout from "@/layouts/AppLayout";
import {
  CarouselCard,
  FormattedText,
  REMOVED_FILE_TEXT,
  RemovedFileKind,
  STATUS_DESCRIPTIONS,
  collectReactions,
  dayKey,
  describeHandoffReason,
  describeLastMessage,
  describeReaction,
  describeUnsupportedMessage,
  formatClockTime,
  formatDayDivider,
  formatListTime,
  formatPhoneNumber,
  formatUntil,
  getCarouselCards,
  getString,
  insertMessageInOrder,
  isReactionMessage,
  isUnsupportedMessageText,
  messageTimestamp,
  parseWhatsAppFormatting,
  removedFileKind,
  rewriteSystemNote,
  subscriberHandle,
  subscriberName,
  subscriberSubtitle,
  whatsappContactLine,
  whatsappContactName
} from "@/lib/inbox";
import { formatWhen } from "@/lib/displayFormat";
import {
  findSlashQuery,
  firstLine,
  insertQuickReply,
  matchQuickReplies
} from "@/lib/quickReplies";
import { isTemplateForAccount } from "@/lib/templateNumbers";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";
import { MobileMenuButton } from "@/layouts/AppMenuContext";
import { PermissionGate } from "@/components/common/NoAccess";

const statusOptions: Array<{
  value: ConversationStatus | "all";
  label: string;
}> = [
  { value: "all", label: "All statuses" },
  { value: "open", label: "Open" },
  { value: "pending", label: "Pending" },
  { value: "resolved", label: "Resolved" }
];

const modeOptions: Array<{ value: ConversationMode | "all"; label: string }> = [
  { value: "all", label: "All modes" },
  { value: "interactive", label: "Bot flow" },
  { value: "ai_fallback", label: "AI fallback" },
  { value: "agent_manual", label: "Agent manual" }
];

const channelOptions: Array<{
  value: ConversationChannel | "all";
  label: string;
  icon: ElementType;
}> = [
  { value: "all", label: "All", icon: Inbox },
  { value: "whatsapp", label: "WhatsApp", icon: FaWhatsapp },
  { value: "instagram", label: "Instagram", icon: Instagram }
];

const CONTACT_SEARCH_PAGE_SIZE = 50;

const formatDateTime = (value?: string | null) => formatWhen(value);

// Who is answering the customer right now, in plain words.
const replyingLabel = (conversation: Conversation) => {
  // The bot stays quiet while a chat is Pending, whatever its mode.
  if (conversation.status === "pending") return "Waiting for a person";
  if (conversation.mode === "agent_manual") {
    const name = getString(
      conversation.takeoverState?.manualTakeoverBy?.name,
      conversation.manualTakeoverBy?.name
    );
    return name ? `${name} is replying` : "A person is replying";
  }
  if (conversation.mode === "ai_fallback") return "AI assistant";
  return "Bot";
};

// Only a pause that hasn't run out yet is worth mentioning.
const botPausedUntil = (conversation: Conversation) => {
  const until = conversation.botState?.automationPausedUntil;
  return until && new Date(until).getTime() > Date.now() ? until : null;
};

const statusLabel: Record<ConversationStatus, string> = {
  open: "Open",
  pending: "Pending",
  resolved: "Resolved"
};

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

const MEDIA_MESSAGE_TYPES = new Set(["image", "video", "audio", "document"]);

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

function FormattedMessageText({ nodes }: { nodes: FormattedText[] }) {
  return (
    <>
      {nodes.map((node, index) => {
        if (typeof node === "string") return node;
        const children = <FormattedMessageText nodes={node.children} />;
        if (node.type === "bold")
          return <strong key={index}>{children}</strong>;
        if (node.type === "italic") return <em key={index}>{children}</em>;
        if (node.type === "strike") return <s key={index}>{children}</s>;
        return (
          <code key={index} className="font-mono text-[0.92em]">
            {children}
          </code>
        );
      })}
    </>
  );
}

const WhatsAppText = ({ text }: { text: string }) => (
  <FormattedMessageText nodes={parseWhatsAppFormatting(text)} />
);

type MessageMediaPreview = {
  type: "image" | "video" | "document";
  url: string;
  name: string;
  caption?: string;
};

type TemplateVariable = {
  key: string;
  label: string;
};

type TemplateMediaHeaderComponent = TemplateComponent & {
  format: "IMAGE" | "VIDEO" | "DOCUMENT";
};

const getTemplateComponent = (
  template: MessageTemplate | null | undefined,
  type: TemplateComponent["type"]
) => template?.components.find((component) => component.type === type) || null;

const extractTemplateVariables = (
  template: MessageTemplate | null | undefined
): TemplateVariable[] => {
  const bodyText = getTemplateComponent(template, "BODY")?.text || "";
  const seen = new Set<string>();
  const variables: TemplateVariable[] = [];

  for (const match of bodyText.matchAll(/{{\s*([^}]+?)\s*}}/g)) {
    const key = match[1].trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    variables.push({ key, label: `{{${key}}}` });
  }

  return variables;
};

const getTemplateQuickReplyButtons = (template: MessageTemplate | null) => {
  const buttonComponent = getTemplateComponent(template, "BUTTONS");
  return (
    (buttonComponent?.buttons || [])
      .map((button, index) => ({ button, index }))
      // "Stop promotions" stops offers by itself; it never starts a flow.
      .filter(
        ({ button }) =>
          button.type === "QUICK_REPLY" && !isStopPromotionsLabel(button.text)
      )
  );
};

const getTemplateMediaHeader = (
  template: MessageTemplate | null
): TemplateMediaHeaderComponent | null => {
  const header = getTemplateComponent(template, "HEADER");
  if (
    header?.format === "IMAGE" ||
    header?.format === "VIDEO" ||
    header?.format === "DOCUMENT"
  ) {
    return header as TemplateMediaHeaderComponent;
  }
  return null;
};

const buildTemplateComponents = ({
  template,
  variables,
  buttonPayloads,
  headerMedia
}: {
  template: MessageTemplate;
  variables: Record<string, string>;
  buttonPayloads: Record<string, string>;
  headerMedia: MediaAsset | null;
}): TemplateSendComponent[] => {
  const components: TemplateSendComponent[] = [];
  const mediaHeader = getTemplateMediaHeader(template);

  if (mediaHeader && headerMedia?.cloudinaryUrl) {
    const mediaType = mediaHeader.format.toLowerCase();
    components.push({
      type: "header",
      parameters: [
        {
          type: mediaType,
          [mediaType]: { link: headerMedia.cloudinaryUrl }
        }
      ]
    });
  }

  const bodyVariables = extractTemplateVariables(template);
  if (bodyVariables.length) {
    components.push({
      type: "body",
      parameters: bodyVariables.map((variable) => ({
        type: "text",
        text: variables[variable.key]?.trim() || ""
      }))
    });
  }

  getTemplateQuickReplyButtons(template).forEach(({ index }) => {
    const payload = buttonPayloads[String(index)]?.trim();
    if (!payload) return;
    components.push({
      type: "button",
      sub_type: "quick_reply",
      index,
      parameters: [{ type: "payload", payload }]
    });
  });

  return components;
};

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const toExternalUrl = (value: string) =>
  /^https?:\/\//i.test(value) ? value : `https://${value}`;

const getMessageMetaId = (message: ChatMessage) =>
  getString(message.metaMessageId, message.payload?.metaMessageId);

const getReplyContext = (message: ChatMessage) => {
  const payloadContext = asRecord(message.payload?.replyContext);
  const messageContext = asRecord(message.replyContext);
  const messageId = getString(
    messageContext.messageId,
    payloadContext.messageId,
    payloadContext.message_id
  );
  const metaMessageId = getString(
    messageContext.metaMessageId,
    payloadContext.metaMessageId,
    payloadContext.message_id,
    payloadContext.id
  );
  const previewText = getString(
    messageContext.previewText,
    payloadContext.previewText,
    payloadContext.text,
    payloadContext.body
  );

  if (!messageId && !metaMessageId && !previewText) return null;
  return {
    messageId: messageId || null,
    metaMessageId: metaMessageId || null,
    previewText: previewText || null
  };
};

type ReplyContext = NonNullable<ReturnType<typeof getReplyContext>>;

const getMetaMediaUrl = (value: unknown) => {
  const media = asRecord(value);
  return getString(
    media.link,
    media.url,
    media.mediaUrl,
    media.cloudinaryUrl,
    media.proxyUrl,
    media.downloadUrl,
    media.signedUrl,
    media.permalink
  );
};

const getMetaMediaName = (value: unknown, fallback: string) => {
  const media = asRecord(value);
  return getString(media.filename, media.name, media.id, fallback);
};

const getMessageLocation = (message: ChatMessage) => {
  const payload = message.payload || {};
  const candidates = [
    payload.location,
    asRecord(payload.message).location,
    asRecord(payload.whatsapp).location,
    payload.locationMessage,
    payload
  ];

  for (const candidate of candidates) {
    const location = asRecord(candidate);
    const rawLatitude = location.latitude ?? location.lat;
    const rawLongitude = location.longitude ?? location.lng ?? location.lon;
    const latitude =
      typeof rawLatitude === "number" ? rawLatitude : Number(rawLatitude);
    const longitude =
      typeof rawLongitude === "number" ? rawLongitude : Number(rawLongitude);

    if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
      return {
        latitude,
        longitude,
        name: getString(location.name),
        address: getString(location.address)
      };
    }
  }

  return null;
};

const messageText = (message: ChatMessage) => {
  if (message.systemEvent?.message) return message.systemEvent.message;
  const payload = message.payload || {};
  const text = payload.text;
  const caption = payload.caption;
  if (typeof text === "string" && text.trim()) return text;
  if (typeof caption === "string" && caption.trim()) return caption;
  if (message.interactive?.replyTitle) return message.interactive.replyTitle;
  if (message.type === "template") {
    const templateName =
      typeof payload.templateName === "string"
        ? payload.templateName
        : message.templateId || "message";
    return `Template: ${templateName}`;
  }
  if (message.type === "interactive") {
    const interactive = payload.interactive as
      | {
          type?: string;
          body?: { text?: string };
          header?: { text?: string };
          footer?: { text?: string };
          action?: unknown;
        }
      | undefined;
    return (
      interactive?.body?.text ||
      interactive?.header?.text ||
      [
        message.interactive?.interactiveType || payload.interactiveType,
        message.interactive?.replyTitle || payload.interactiveReplyTitle,
        message.interactive?.replyId || payload.interactiveReplyId
      ]
        .filter((item) => typeof item === "string" && item.trim())
        .join(" · ") ||
      "Interactive message"
    );
  }
  if (typeof text === "object" && text) {
    const candidate = text as Record<string, unknown>;
    if (typeof candidate.body === "string") return candidate.body;
    if (typeof candidate.text === "string") return candidate.text;
  }
  if (message.attachment?.filename) return message.attachment.filename;
  if (message.type === "image") return "Image";
  if (message.type === "video") return "Video";
  if (message.type === "audio") return "Audio";
  if (message.type === "document")
    return message.attachment?.filename || "Document";
  if (message.type === "contacts") {
    const contacts = Array.isArray(payload.contacts)
      ? (payload.contacts as Array<Record<string, unknown>>)
      : payload.contact
        ? [payload.contact as Record<string, unknown>]
        : [];
    const first = contacts[0];
    const name =
      asRecord(first?.name).formatted_name || asRecord(first?.name).first_name;
    return name ? `Contact: ${String(name)}` : "Contact card";
  }
  if (getMessageLocation(message) || message.type === "location") {
    return "Shared a location";
  }
  return String(message.displayType || message.type || "Message");
};

const getMessageContacts = (message: ChatMessage) => {
  const payload = message.payload || {};
  const contacts = Array.isArray(payload.contacts)
    ? (payload.contacts as Array<Record<string, unknown>>)
    : payload.contact
      ? [payload.contact as Record<string, unknown>]
      : [];

  return contacts.map((contact, index) => {
    const name = asRecord(contact.name);
    const phones = Array.isArray(contact.phones)
      ? (contact.phones as Array<Record<string, unknown>>)
      : [];
    const emails = Array.isArray(contact.emails)
      ? (contact.emails as Array<Record<string, unknown>>)
      : [];
    const urls = Array.isArray(contact.urls)
      ? (contact.urls as Array<Record<string, unknown>>)
      : [];
    const org = asRecord(contact.org);
    return {
      key: `${String(name.formatted_name || name.first_name || "contact")}-${index}`,
      name: getString(
        name.formatted_name,
        name.first_name,
        name.last_name,
        "Contact"
      ),
      phone: getString(phones[0]?.phone, phones[0]?.wa_id),
      email: getString(emails[0]?.email),
      website: getString(urls[0]?.url, urls[0]?.href, org.website)
    };
  });
};

const getMessageMedia = (message: ChatMessage): MessageMediaPreview[] => {
  // A removed file's old links in the payload no longer load.
  if (message.attachment?.expired) return [];
  const payload = message.payload || {};
  const previews: MessageMediaPreview[] = [];
  const addPreview = (
    type: MessageMediaPreview["type"],
    source: unknown,
    fallbackName: string,
    fallbackCaption?: unknown
  ) => {
    const url = getMetaMediaUrl(source);
    if (!url) return;
    const sourceRecord = asRecord(source);
    previews.push({
      type,
      url,
      name: getMetaMediaName(source, fallbackName),
      caption: getString(sourceRecord.caption, fallbackCaption)
    });
  };

  if (message.attachment?.mediaUrl) {
    previews.push({
      type:
        message.type === "video"
          ? "video"
          : message.type === "document" || message.type === "audio"
            ? "document"
            : "image",
      url: message.attachment.mediaUrl,
      name: message.attachment.filename || `${message.type} attachment`,
      caption: getString(payload.caption)
    });
  }

  addPreview(message.type === "video" ? "video" : "image", payload, "Media");
  addPreview("image", payload.image, "Image", payload.caption);
  addPreview("video", payload.video, "Video", payload.caption);
  addPreview("document", payload.document, "Document", payload.caption);
  addPreview(
    "image",
    payload.instagramImage,
    "Instagram image",
    payload.caption
  );
  addPreview(
    "video",
    payload.instagramVideo,
    "Instagram video",
    payload.caption
  );
  addPreview("image", payload.media, "Media", payload.caption);
  addPreview("image", payload.mediaData, "Media", payload.caption);
  addPreview("image", payload.attachment, "Attachment", payload.caption);
  addPreview("image", payload.headerImage, "Image", payload.caption);

  const interactive = asRecord(payload.interactive);
  const header = asRecord(interactive.header);
  const headerType = getString(header.type);
  if (headerType === "image") addPreview("image", header.image, "Image");
  if (headerType === "video") addPreview("video", header.video, "Video");
  if (headerType === "document") {
    addPreview("document", header.document, "Document");
  }
  // Carousel card images are drawn inside their cards (see CarouselCards).

  const seen = new Set<string>();
  return previews.filter((preview) => {
    if (seen.has(preview.url)) return false;
    seen.add(preview.url);
    return true;
  });
};

const getAttachmentName = (message: ChatMessage) => {
  const firstMedia = getMessageMedia(message)[0];
  return (
    firstMedia?.name ||
    message.attachment?.filename ||
    getString(message.payload?.filename, message.payload?.originalFilename) ||
    `${message.type} attachment`
  );
};

const getInteractiveActions = (message: ChatMessage) => {
  const interactive = message.payload?.interactive as
    | {
        action?: {
          buttons?: Array<{
            reply?: { title?: string; id?: string };
            title?: string;
            type?: string;
          }>;
          sections?: Array<{
            title?: string;
            rows?: Array<{ title?: string; id?: string; description?: string }>;
          }>;
        };
      }
    | undefined;
  const buttons =
    interactive?.action?.buttons?.map(
      (button) => button.reply?.title || button.title || button.reply?.id
    ) || [];
  const rows =
    interactive?.action?.sections?.flatMap((section) =>
      (section.rows || []).map((row) => row.title || row.id)
    ) || [];
  return [...buttons, ...rows].filter(Boolean) as string[];
};

const statusClass: Record<string, string> = {
  open: "bg-blue-50 text-blue-700",
  pending: "bg-amber-50 text-amber-700",
  resolved: "bg-primary/10 text-primary"
};

const priorityClass: Record<string, string> = {
  high: "bg-destructive/10 text-destructive",
  normal: "bg-muted text-muted-foreground",
  low: "bg-slate-100 text-slate-600"
};

const takeoverSourceLabel: Record<string, string> = {
  dashboard: "Dashboard",
  whatsapp_business_app: "WhatsApp Business app",
  instagram_app: "Instagram app",
  automation_handoff: "Automation handoff"
};

const canReplyToMessage = (message: ChatMessage) =>
  message.direction !== "system" &&
  message.senderRole !== "system" &&
  message.status !== "failed" &&
  Boolean(getMessageMetaId(message));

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

function ConversationListItem({
  conversation,
  selected,
  senderLabel,
  onSelect
}: {
  conversation: Conversation;
  selected: boolean;
  senderLabel?: string;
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
            {describeLastMessage(conversation.lastMessage)}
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
          <Badge
            className={cn(
              "px-1.5 py-0 text-[10px] capitalize",
              statusClass[conversation.status]
            )}
            title={STATUS_DESCRIPTIONS[conversation.status]}
          >
            {conversation.status}
          </Badge>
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

function MessageBubble({
  message,
  channel,
  reaction,
  onPreview,
  onReplyTo,
  replyContext,
  replyPreview,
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
  const attachmentName = getAttachmentName(message);
  const mediaPreviews = getMessageMedia(message);
  const imageVideoPreviews = mediaPreviews.filter((item) =>
    ["image", "video"].includes(item.type)
  );
  const documentPreviews = mediaPreviews.filter(
    (item) => item.type === "document"
  );
  const contacts = getMessageContacts(message);
  const location = getMessageLocation(message);
  const interactiveActions = getInteractiveActions(message);
  const carouselCards = getCarouselCards(message.payload);
  const removedKind = removedFileKind(message);
  // Media messages carry a label like "📷 Photo" as their text; the media
  // (or the removed-file note) already says that, so only the caption shows.
  const bodyText =
    (MEDIA_MESSAGE_TYPES.has(message.type) && mediaPreviews.length) ||
    removedKind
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
              "mb-2 grid gap-2",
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
                  <img
                    src={preview.url}
                    alt={preview.name}
                    className="max-h-64 w-full object-cover transition group-hover:scale-[1.02]"
                  />
                ) : (
                  <video
                    src={preview.url}
                    className="max-h-64 w-full object-cover"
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
        {isUnsupported ? (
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
              <MessageCircle className="size-3" aria-hidden />
              About their comment
            </span>
          )}
          {isEdited && <span className="mr-1">Edited</span>}
          {formatClockTime(messageTimestamp(message))}
          {isOutbound && renderOutboundStatusIcon(message.status)}
        </div>
        {message.status === "failed" && message.errorCategory === "payment" && (
          <div
            className={cn(
              "mt-2 flex items-start gap-2 rounded-lg p-2 text-xs",
              isOutbound
                ? "bg-primary-foreground/10"
                : "bg-destructive/10 text-destructive"
            )}
          >
            <CreditCard className="mt-0.5 size-3.5 shrink-0" />
            <span>
              {message.errorMessage ||
                "This message failed because a payment method is needed."}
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
  if (!storeLabel) return row;
  return (
    <div className="flex flex-col gap-1">
      <p
        className={cn(
          "px-1 text-[11px] font-medium text-muted-foreground",
          isOutbound ? "self-end" : "self-start"
        )}
      >
        {storeLabel}
      </p>
      {row}
    </div>
  );
}

// Cards side by side in a row that scrolls sideways, like WhatsApp. Buttons
// are shown as chips; they aren't clickable from the inbox.
function CarouselCards({
  cards,
  isOutbound,
  onPreview
}: {
  cards: CarouselCard[];
  isOutbound: boolean;
  onPreview: (preview: MessageMediaPreview) => void;
}) {
  return (
    <div className="-mx-1 mt-2 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
      {cards.map((card, index) => (
        <div
          key={card.key}
          className="w-52 shrink-0 snap-start overflow-hidden rounded-xl bg-white text-foreground shadow-xs ring-1 ring-black/5"
        >
          {card.mediaUrl && card.mediaType && (
            <button
              type="button"
              className="block w-full cursor-pointer bg-black/5"
              onClick={() =>
                onPreview({
                  type: card.mediaType as "image" | "video",
                  url: card.mediaUrl,
                  name: card.title || `Card ${index + 1}`,
                  caption: card.body
                })
              }
            >
              {card.mediaType === "image" ? (
                <img
                  src={card.mediaUrl}
                  alt={card.title || `Card ${index + 1}`}
                  className="h-32 w-full object-cover"
                />
              ) : (
                <video
                  src={card.mediaUrl}
                  className="h-32 w-full object-cover"
                  muted
                  playsInline
                />
              )}
            </button>
          )}
          <div className="space-y-1 p-2">
            {card.title && (
              <p className="text-sm font-medium">
                <WhatsAppText text={card.title} />
              </p>
            )}
            {card.body && (
              <p className="whitespace-pre-wrap break-words text-xs text-muted-foreground">
                <WhatsAppText text={card.body} />
              </p>
            )}
          </div>
          {card.buttons.length > 0 && (
            <div className="flex flex-col gap-1 border-t p-2">
              {card.buttons.map((button, buttonIndex) => (
                <span
                  key={`${button}-${buttonIndex}`}
                  className={cn(
                    "truncate rounded-full px-2 py-1 text-center text-xs font-medium",
                    isOutbound
                      ? "bg-primary/10 text-primary"
                      : "bg-muted text-foreground"
                  )}
                >
                  {button}
                </span>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function ThreadSkeleton() {
  return (
    <div className="space-y-4 p-4">
      <Skeleton className="h-14 w-2/3 rounded-2xl" />
      <Skeleton className="ml-auto h-16 w-1/2 rounded-2xl" />
      <Skeleton className="h-20 w-3/4 rounded-2xl" />
    </div>
  );
}

const MD_BREAKPOINT = 768;

// Matches Tailwind's breakpoints. False until mounted, so the server render
// and the first client render agree.
function useMinWidth(minWidth: number) {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(`(min-width: ${minWidth}px)`);
    const update = () => setMatches(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [minWidth]);
  return matches;
}

function ConversationsPageContent() {
  const queryClient = useQueryClient();
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const messageScrollRef = useRef<HTMLDivElement | null>(null);
  const olderMessagesRequestRef = useRef(false);
  const replyInputRef = useRef<HTMLTextAreaElement | null>(null);
  const [slash, setSlash] = useState<{ start: number; query: string } | null>(
    null
  );
  const [slashIndex, setSlashIndex] = useState(0);
  const [dismissedSlashStart, setDismissedSlashStart] = useState<number | null>(
    null
  );
  const selectedIdRef = useRef("");
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const contactLoadMoreRef = useRef<HTMLDivElement | null>(null);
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
  const [search, setSearch] = useState("");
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
  useEffect(() => {
    if (linkedSearch) setSearch(linkedSearch);
  }, [linkedSearch]);
  const [status, setStatus] = useState<ConversationStatus | "all">("all");
  const [channel, setChannel] = useState<ConversationChannel | "all">("all");
  const [mode, setMode] = useState<ConversationMode | "all">("all");
  const [assignedTo, setAssignedTo] = useState("all");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [pendingEscalation, setPendingEscalation] = useState(false);
  const [page, setPage] = useState(1);
  const [loadedConversations, setLoadedConversations] = useState<
    Conversation[]
  >([]);
  const [selectedId, setSelectedId] = useState("");
  const [replyText, setReplyText] = useState("");
  const [replyTarget, setReplyTarget] = useState<ChatMessage | null>(null);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [attachmentPreviewUrl, setAttachmentPreviewUrl] = useState("");
  const [selectedMedia, setSelectedMedia] = useState<MediaAsset | null>(null);
  const [previewMedia, setPreviewMedia] = useState<MessageMediaPreview | null>(
    null
  );
  const [isMediaPickerOpen, setIsMediaPickerOpen] = useState(false);
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [templateMode, setTemplateMode] = useState<"conversation" | "contact">(
    "conversation"
  );
  const [selectedContactId, setSelectedContactId] = useState("");
  const [contactSearch, setContactSearch] = useState("");
  const [detailsOpen, setDetailsOpen] = useState(false);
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
  const [templateMediaPickerOpen, setTemplateMediaPickerOpen] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  // One mapping per template variable (body, header text, link and
  // copy-code buttons), resolved against the recipient when sending.
  const [templateMappings, setTemplateMappings] = useState<
    Record<string, VariableMapping>
  >({});
  const [templateButtonPayloads, setTemplateButtonPayloads] = useState<
    Record<string, string>
  >({});
  const [templateHeaderMedia, setTemplateHeaderMedia] =
    useState<MediaAsset | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [contactFirstName, setContactFirstName] = useState("");
  const [contactLastName, setContactLastName] = useState("");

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
        setTemplateMode("contact");
        // The picker searches; this makes sure the contact is in its list.
        setContactSearch(contact.phoneNumber || contact.firstName || "");
        setSelectedContactId(contact._id);
        setSelectedTemplateId("");
        setTemplateMappings({});
        setTemplateButtonPayloads({});
        setTemplateHeaderMedia(null);
        setIsTemplateModalOpen(true);
      })
      .catch(() => toast.error("That contact couldn't be found."))
      .finally(() =>
        searchRouter.replace("/conversations", undefined, { shallow: true })
      );
  }, [searchRouter, startWithContactId]);

  const filterKey = useMemo(
    () =>
      JSON.stringify({
        search,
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
      search,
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

  const queryParams = useMemo(
    () => ({
      page,
      limit: 20,
      search,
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
      page,
      search,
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

  const { data: bootstrap } = useQuery({
    queryKey: ["chat-bootstrap", activeOrganization?._id],
    queryFn: getChatBootstrap,
    enabled: Boolean(activeOrganization?._id),
    refetchOnMount: "always"
  });
  // Each inbox action has its own grant; a view-only agent can read but not
  // reply, assign, change status, or delete. All false while loading.
  const { can, isOwnerOrAdmin } = useCurrentMembership();
  const hasReplyAccess = can("conversations:reply");
  // Paused by a Whatching admin: replies and templates would only get a 403.
  const isPaused = useWorkspacePaused();
  const canAssign = can("conversations:assign");
  const canManageStatus = can("conversations:manage_status");
  const canDeleteConversation = canManageStatus;

  const { data: teamData } = useQuery({
    queryKey: ["team", activeOrganization?._id],
    queryFn: getTeam,
    enabled: Boolean(activeOrganization?._id) && can("team:view")
  });

  const { data: templatesData, isLoading: isTemplatesLoading } = useQuery({
    // Same org-scoped key as the Templates page, refetched on open so a
    // just-approved template shows up.
    queryKey: ["templates", activeOrganization?._id],
    queryFn: () => getAllTemplates(),
    enabled:
      Boolean(activeOrganization?._id && isTemplateModalOpen) &&
      can("templates:view"),
    refetchOnMount: "always"
  });
  const {
    data: contactsData,
    isLoading: isContactsLoading,
    isFetchingNextPage: isFetchingMoreContacts,
    hasNextPage: hasMoreContacts,
    fetchNextPage: fetchMoreContacts
  } = useInfiniteQuery({
    queryKey: [
      "conversation-start-contacts",
      activeOrganization?._id,
      contactSearch
    ],
    queryFn: ({ pageParam }) =>
      getAllSubscribers({
        channel: "whatsapp",
        page: pageParam,
        limit: CONTACT_SEARCH_PAGE_SIZE,
        q: contactSearch
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const currentPage = lastPage.pagination.page;
      return currentPage < lastPage.pagination.totalPages
        ? currentPage + 1
        : undefined;
    },
    enabled:
      Boolean(activeOrganization?._id && isTemplateModalOpen) &&
      can("contacts:view")
  });
  const {
    data: conversationsData,
    isFetching: isConversationsFetching,
    isLoading: isConversationsLoading,
    isError: isConversationsError
  } = useQuery({
    queryKey: ["conversations", activeOrganization?._id, queryParams],
    queryFn: () => getConversations(queryParams),
    enabled: Boolean(activeOrganization?._id),
    staleTime: 30_000
  });

  useEffect(() => {
    setPage(1);
    setSelectedId("");
    setIsSelectionDeliberate(false);
    setLoadedConversations([]);
  }, [filterKey]);

  useEffect(() => {
    // Counts are the same on every page; keep the last ones while the next
    // filter loads so the badges don't flicker.
    if (conversationsData?.data.summary) {
      setListSummary(conversationsData.data.summary);
    }
    const nextPageConversations = conversationsData?.data.conversations || [];
    setLoadedConversations((current) => {
      if (page === 1) return nextPageConversations;

      const byId = new Map(
        current.map((conversation) => [conversation._id, conversation])
      );
      nextPageConversations.forEach((conversation) => {
        byId.set(conversation._id, conversation);
      });
      return Array.from(byId.values());
    });
  }, [conversationsData, page]);

  // The API filters by channel, so every loaded row belongs to this tab.
  const conversations = loadedConversations;
  // From Contacts: the contact's WhatsApp chats, one per number.
  const contactWhatsAppChats = linkedContactId
    ? conversations.filter(
        (conversation) => conversation.channel === "whatsapp"
      )
    : [];
  const selectedConversation =
    conversations.find((conversation) => conversation._id === selectedId) ||
    null;

  const selectConversation = (conversationId: string) => {
    setSelectedId(conversationId);
    setIsSelectionDeliberate(Boolean(conversationId));
  };

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    if (conversations.some((conversation) => conversation._id === selectedId)) {
      return;
    }
    // Phones show the list or a chat, never both, so nothing opens on its
    // own there -- except a ?search= deep link, which asks for that chat.
    if (
      !isDesktop &&
      !(linkedSearch && search === linkedSearch) &&
      !linkedContactId
    )
      return;
    setSelectedId(conversations[0]?._id || "");
    setIsSelectionDeliberate(false);
  }, [
    conversations,
    isDesktop,
    linkedContactId,
    linkedSearch,
    search,
    selectedId
  ]);

  const currentConversationPage = conversationsData?.pagination.page || page;
  const totalConversationPages = conversationsData?.pagination.totalPages || 1;
  const hasMoreConversations = currentConversationPage < totalConversationPages;

  useEffect(() => {
    const sentinel = listEndRef.current;
    const root = listScrollRef.current;
    if (!sentinel || !root || !hasMoreConversations) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !isConversationsFetching) {
          setPage((value) => value + 1);
        }
      },
      { root, rootMargin: "160px 0px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreConversations, isConversationsFetching]);

  useEffect(() => {
    const sentinel = contactLoadMoreRef.current;
    if (!sentinel || !hasMoreContacts || templateMode !== "contact") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !isFetchingMoreContacts) {
          fetchMoreContacts();
        }
      },
      { rootMargin: "120px 0px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    fetchMoreContacts,
    hasMoreContacts,
    isFetchingMoreContacts,
    templateMode
  ]);

  const {
    data: messagesData,
    isLoading: isMessagesLoading,
    isError: isMessagesError,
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
    staleTime: 15_000
  });

  const { data: contextData } = useQuery({
    queryKey: ["conversation-context", activeOrganization?._id, selectedId],
    queryFn: () => getConversationContext(selectedId),
    enabled: Boolean(activeOrganization?._id && selectedId)
  });

  const invalidateConversations = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["conversations"] }),
      queryClient.invalidateQueries({ queryKey: ["conversation-messages"] }),
      queryClient.invalidateQueries({ queryKey: ["conversation-context"] }),
      queryClient.invalidateQueries({ queryKey: ["chat-bootstrap"] })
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
    const previousScrollHeight = container.scrollHeight;
    const previousScrollTop = container.scrollTop;

    try {
      await fetchOlderMessages();
      requestAnimationFrame(() => {
        const currentContainer = messageScrollRef.current;
        if (!currentContainer) return;
        currentContainer.scrollTop =
          currentContainer.scrollHeight -
          previousScrollHeight +
          previousScrollTop;
      });
    } finally {
      requestAnimationFrame(() => {
        olderMessagesRequestRef.current = false;
      });
    }
  }, [fetchOlderMessages, hasOlderMessages, isFetchingOlderMessages]);

  useEffect(() => {
    const orgId = activeOrganization?._id;
    const socket = sharedSocket;
    if (!orgId || !socket) return;
    socketRef.current = socket;

    const scheduleRealtimeRefresh = (
      conversationId?: string,
      options: { messages?: boolean; context?: boolean } = {}
    ) => {
      const key = conversationId || "list";
      if (realtimeTimersRef.current[key]) {
        clearTimeout(realtimeTimersRef.current[key]);
      }
      realtimeTimersRef.current[key] = setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ["conversations"] });
        queryClient.invalidateQueries({ queryKey: ["chat-bootstrap"] });
        if (conversationId && conversationId === selectedIdRef.current) {
          if (options.messages !== false) {
            queryClient.invalidateQueries({
              queryKey: ["conversation-messages", orgId, conversationId]
            });
          }
          if (options.context) {
            queryClient.invalidateQueries({
              queryKey: ["conversation-context", orgId, conversationId]
            });
          }
        }
        delete realtimeTimersRef.current[key];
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
      (payload: { conversation?: Conversation; conversationId?: string }) =>
        scheduleRealtimeRefresh(
          payload.conversationId || payload.conversation?._id,
          options
        );

    const handleMessageCreated = (payload: {
      conversationId?: string;
      message?: ChatMessage;
    }) => {
      const incomingMessage = payload.message;
      if (payload.conversationId && incomingMessage) {
        queryClient.setQueryData<InfiniteData<ConversationMessagesResponse>>(
          ["conversation-messages", orgId, payload.conversationId],
          (current) => {
            if (!current) return current;
            const latestPage = current.pages[0];
            if (!latestPage) return current;
            if (
              current.pages.some((page) =>
                page.data.messages.some(
                  (message) => message._id === incomingMessage._id
                )
              )
            ) {
              return current;
            }
            return {
              ...current,
              pages: [
                {
                  ...latestPage,
                  results: latestPage.results + 1,
                  data: {
                    ...latestPage.data,
                    messages: insertMessageInOrder(
                      latestPage.data.messages,
                      incomingMessage
                    )
                  }
                },
                ...current.pages.slice(1)
              ]
            };
          }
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
      if (payload.message) toast.error(payload.message);
    };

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
      ["socket.error", handleSocketError]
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
  }, [activeOrganization?._id, queryClient, sharedSocket]);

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
      queryClient.invalidateQueries({
        queryKey: ["conversation-messages", orgId, selectedId]
      });
    }
  }, [activeOrganization?._id, queryClient, selectedId, sharedSocket]);

  const { mutate: markRead } = useMutation({
    mutationFn: markConversationRead,
    // Runs in the background; a failed one is tried again on the next
    // message or visit, so no error toast.
    meta: { showToast: false },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
      queryClient.invalidateQueries({ queryKey: ["chat-bootstrap"] });
      queryClient.invalidateQueries({ queryKey: ["conversation-context"] });
    }
  });

  // Marking read: once when a chat they picked opens, and again for each
  // new customer message while it's open -- but only while they can see
  // it (see useChatReadMarker). The row and the nav badge clear at once.
  const markReadNow = useCallback(
    (conversationId: string) => {
      setLoadedConversations((current) =>
        current.map((conversation) =>
          conversation._id === conversationId && conversation.unreadCount > 0
            ? { ...conversation, unreadCount: 0 }
            : conversation
        )
      );
      if (activeOrganization?._id) {
        markChatReadInBadge(activeOrganization._id, conversationId);
      }
      markRead(conversationId);
    },
    [activeOrganization?._id, markChatReadInBadge, markRead]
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
      toast.success("Conversation assignment updated.");
      await invalidateConversations();
    },
    onError: (error: AxiosError<{ message?: string }>) => {
      toast.error(
        error.response?.data?.message || "Conversation could not be reassigned."
      );
    }
  });

  const { mutate: updateStatusMutate, isPending: isUpdatingStatus } =
    useMutation({
      mutationFn: updateConversationStatus,
      meta: { showToast: false },
      onSuccess: async () => {
        toast.success("Conversation status updated.");
        await invalidateConversations();
      },
      onError: (error: AxiosError<{ message?: string }>) => {
        toast.error(
          error.response?.data?.message ||
            "Conversation status could not be updated."
        );
      }
    });

  const { mutate: resumeBotMutate, isPending: isResumingBot } = useMutation({
    mutationFn: resumeConversationBot,
    meta: { showToast: false },
    onSuccess: async () => {
      toast.success("The bot is handling this conversation again.");
      await invalidateConversations();
    },
    onError: (error: AxiosError<{ message?: string }>) => {
      toast.error(
        error.response?.data?.message || "The bot could not be resumed."
      );
    }
  });

  const { mutate: updateContactMutate, isPending: isUpdatingContact } =
    useMutation({
      mutationFn: updateSubscriber,
      meta: { showToast: false },
      onSuccess: async () => {
        toast.success("Contact name updated.");
        await invalidateConversations();
      },
      onError: (error: AxiosError<{ message?: string }>) => {
        toast.error(
          error.response?.data?.message || "Contact could not be updated."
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

  const { mutate: sendReply, isPending: isSending } = useMutation({
    mutationFn: sendConversationReply,
    meta: { showToast: false },
    onSuccess: async () => {
      setReplyText("");
      setReplyTarget(null);
      setAttachment(null);
      setSelectedMedia(null);
      toast.success("Reply queued.");
      await invalidateConversations();
    },
    onError: (error: AxiosError<{ message?: string }>) => {
      toast.error(
        error.response?.data?.message ||
          "Reply could not be sent. Check your connection and try again."
      );
    }
  });

  const { mutate: sendTemplateMutate, isPending: isSendingTemplate } =
    useMutation({
      mutationFn: sendTemplateMessage,
      meta: { showToast: false },
      onSuccess: async () => {
        setIsTemplateModalOpen(false);
        setSelectedTemplateId("");
        setTemplateMappings({});
        setTemplateButtonPayloads({});
        setTemplateHeaderMedia(null);
        setSelectedContactId("");
        setTemplateMode("conversation");
        toast.success("Template queued for delivery.");
        await invalidateConversations();
      },
      onError: (error: AxiosError<{ message?: string }>) => {
        toast.error(
          error.response?.data?.message || "Template could not be sent."
        );
      }
    });

  const team = teamData?.data.team || [];
  const assigneeOptions = team.filter((member) => member.status === "active");
  const approvedTemplates = useMemo(
    () =>
      (templatesData?.data.templates || []).filter(
        (template) => template.status?.toUpperCase?.() === "APPROVED"
      ),
    [templatesData]
  );
  const whatsappContacts = useMemo(() => {
    const uniqueContacts = new Map<string, Subscriber>();
    contactsData?.pages
      .flatMap((page) => page.data.subscribers || [])
      .filter(
        (subscriber) =>
          subscriber.phoneNumber ||
          subscriber.waId ||
          subscriber.whatsappUsername
      )
      .forEach((subscriber) => uniqueContacts.set(subscriber._id, subscriber));
    return Array.from(uniqueContacts.values());
  }, [contactsData?.pages]);
  const selectedContact =
    whatsappContacts.find((contact) => contact._id === selectedContactId) ||
    null;
  const selectedTemplate =
    approvedTemplates.find((template) => template._id === selectedTemplateId) ||
    null;
  const selectedTemplateQuickReplies = useMemo(
    () => getTemplateQuickReplyButtons(selectedTemplate),
    [selectedTemplate]
  );
  const selectedTemplateMediaHeader = getTemplateMediaHeader(selectedTemplate);
  const linkedTemplateMediaId =
    selectedTemplate?.defaultMediaId ||
    selectedTemplateMediaHeader?.mediaId ||
    "";
  const {
    data: linkedTemplateMediaData,
    isLoading: isLinkedTemplateMediaLoading
  } = useQuery({
    queryKey: ["template-linked-media", linkedTemplateMediaId],
    queryFn: () => getMediaById(linkedTemplateMediaId),
    enabled:
      Boolean(
        isTemplateModalOpen &&
          selectedTemplateMediaHeader &&
          linkedTemplateMediaId
      ) && can("media:view"),
    staleTime: 60_000
  });
  const effectiveTemplateHeaderMedia =
    templateHeaderMedia || linkedTemplateMediaData?.data.media || null;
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
  const templateSenderPhoneNumberId =
    templateMode === "contact"
      ? selectedPhoneNumberId !== ALL_WHATSAPP_NUMBERS
        ? selectedPhoneNumberId
        : undefined
      : conversationSenderPhoneNumberId;
  // A number sends only its own WhatsApp account's templates.
  const templateSenderWabaId =
    numbers.find(
      (number) => number.phoneNumberId === templateSenderPhoneNumberId
    )?.wabaId ||
    (templateMode === "contact"
      ? undefined
      : contextConversation?.whatsappSender?.wabaId);
  const senderTemplates = useMemo(
    () =>
      approvedTemplates.filter((template) =>
        isTemplateForAccount(template, templateSenderWabaId)
      ),
    [approvedTemplates, templateSenderWabaId]
  );
  const { data: templateTriggersData, error: templateTriggersError } = useQuery(
    {
      queryKey: ["bot-canvas-triggers", templateSenderPhoneNumberId],
      queryFn: () =>
        getBotCanvasTriggers(templateSenderPhoneNumberId as string),
      enabled:
        Boolean(
          isTemplateModalOpen &&
            templateSenderPhoneNumberId &&
            selectedTemplateQuickReplies.length
        ) && can("broadcasts:manage"),
      refetchOnMount: "always"
    }
  );
  const templateTriggerKeys = useMemo(
    () => new Set(templateTriggersData?.data?.triggerKeys || []),
    [templateTriggersData?.data?.triggerKeys]
  );
  const templateSlots = useMemo(
    () => getTemplateVariableSlots(selectedTemplate?.components || []),
    [selectedTemplate?.components]
  );
  // Start each variable from its default whenever the template changes.
  useEffect(() => {
    setTemplateMappings(
      Object.fromEntries(
        templateSlots.map((slot) => [slot.id, defaultMappingForSlot(slot)])
      )
    );
  }, [templateSlots]);
  const templateRecipientContact =
    templateMode === "contact"
      ? selectedContact
      : contextData?.data.subscriber ||
        contextConversation?.subscriberId ||
        null;
  const templateSlotTexts = Object.fromEntries(
    templateSlots.map((slot) => [
      slot.id,
      resolveSlotValue(
        slot,
        templateMappings[slot.id],
        templateRecipientContact
      ).text
    ])
  );
  const replyWindow = contextConversation?.replyWindow;
  const isReplyWindowClosed = Boolean(replyWindow && !replyWindow.isOpen);
  const canReply = Boolean(
    hasReplyAccess && replyWindow?.isOpen && selectedId && !isPaused
  );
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
  const isInstagramConversation = contextConversation?.channel === "instagram";
  const canSendMediaReply = canReply;
  const canSendTemplate =
    contextConversation?.channel === "whatsapp" && can("templates:send");
  const templateRecipientPhone =
    templateMode === "contact"
      ? selectedContact?.phoneNumber || selectedContact?.waId || ""
      : contextConversation?.subscriberId?.phoneNumber ||
        contextConversation?.subscriberId?.waId ||
        "";
  // A customer with only a WhatsApp username has no phone; the template is
  // then addressed by contact and the server finds them.
  const templateRecipientSubscriberId =
    templateMode === "contact"
      ? selectedContact?._id || ""
      : contextConversation?.subscriberId?._id || "";
  const templateRecipientLabel =
    templateMode === "contact"
      ? whatsappContactLine(selectedContact)
      : subscriberHandle(contextConversation);

  useEffect(() => {
    const subscriber =
      contextData?.data.subscriber || contextConversation?.subscriberId;
    setContactFirstName(subscriber?.firstName || "");
    setContactLastName(subscriber?.lastName || "");
  }, [
    contextConversation?.subscriberId,
    contextData?.data.subscriber,
    selectedId
  ]);

  const saveContactName = () => {
    const subscriberId =
      contextData?.data.subscriber?._id ||
      contextConversation?.subscriberId?._id;
    if (!subscriberId) {
      toast.error("Subscriber record is not loaded yet.");
      return;
    }
    updateContactMutate({
      subscriberId,
      payload: {
        firstName: contactFirstName.trim(),
        lastName: contactLastName.trim()
      }
    });
  };

  const submitReply = () => {
    if (!selectedId) return;
    if (!replyText.trim() && !attachment && !selectedMedia) {
      toast.error("Type a reply, attach a file, or choose media.");
      return;
    }
    sendReply({
      conversationId: selectedId,
      payload: {
        text: replyText.trim(),
        caption: attachment || selectedMedia ? replyText.trim() : undefined,
        mediaId: selectedMedia?._id,
        attachment,
        replyToMessageId: replyTarget?._id
      }
    });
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
    if (!canSendMediaReply || isSending) return;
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

  const selectReplyTarget = (message: ChatMessage) => {
    setReplyTarget(message);
    requestAnimationFrame(() => replyInputRef.current?.focus());
  };

  const handleTemplateChange = (templateId: string) => {
    setSelectedTemplateId(templateId);
    setTemplateMappings({});
    setTemplateButtonPayloads({});
    setTemplateHeaderMedia(null);
  };

  const submitTemplate = () => {
    if (!selectedTemplate) {
      toast.error("Select an approved template first.");
      return;
    }
    if (!isTemplateForAccount(selectedTemplate, templateSenderWabaId)) {
      toast.error("Pick one of this number's templates.");
      return;
    }

    if (templateMode === "contact" && !selectedContact) {
      toast.error("Select a WhatsApp contact first.");
      return;
    }

    if (!templateRecipientPhone && !templateRecipientSubscriberId) {
      toast.error(
        templateMode === "contact"
          ? "This contact does not have a WhatsApp phone number."
          : "This conversation does not have a phone number."
      );
      return;
    }
    if (!templateSenderPhoneNumberId) {
      toast.error(
        templateMode === "contact"
          ? "Choose a specific WhatsApp sender number before starting a conversation."
          : "This legacy conversation is not assigned to a WhatsApp sender number."
      );
      return;
    }
    const missingSlot = templateSlots.find(
      (slot) => !isMappingComplete(templateMappings[slot.id])
    );
    if (missingSlot) {
      toast.error(`Fill ${missingSlot.label} before sending.`);
      return;
    }

    if (selectedTemplateMediaHeader && isLinkedTemplateMediaLoading) {
      toast.error("Wait for the linked template media to finish loading.");
      return;
    }

    if (selectedTemplateMediaHeader && !effectiveTemplateHeaderMedia) {
      toast.error(
        `Select a ${selectedTemplateMediaHeader.format.toLowerCase()} for this template header.`
      );
      return;
    }
    const quickReplyRoutes = selectedTemplateQuickReplies.map(
      ({ button, index }) => ({
        index,
        label: button.text || `Quick reply ${index + 1}`,
        triggerKey: templateButtonPayloads[String(index)] || ""
      })
    );
    const invalidQuickReplyRoute = quickReplyRoutes.find(
      (route) => !route.triggerKey || !templateTriggerKeys.has(route.triggerKey)
    );
    if (invalidQuickReplyRoute) {
      toast.error("Assign every quick reply to an active flow trigger.");
      return;
    }

    sendTemplateMutate({
      ...(templateMode === "contact" && selectedContact
        ? { subscriberId: selectedContact._id }
        : templateRecipientPhone
          ? { phoneNumber: templateRecipientPhone }
          : { subscriberId: templateRecipientSubscriberId }),
      templateName: selectedTemplate.name,
      languageCode: selectedTemplate.language || "en_US",
      phoneNumberId: templateSenderPhoneNumberId,
      components: [
        ...buildTemplateComponents({
          template: selectedTemplate,
          variables: Object.fromEntries(
            templateSlots
              .filter((slot) => slot.scope === "body")
              .map((slot) => [slot.key, templateSlotTexts[slot.id]])
          ),
          buttonPayloads: {},
          headerMedia: effectiveTemplateHeaderMedia
        }),
        ...templateSlots
          .filter((slot) => slot.scope !== "body")
          .map((slot) =>
            slot.scope === "header"
              ? {
                  type: "header",
                  parameters: [
                    { type: "text", text: templateSlotTexts[slot.id] }
                  ]
                }
              : {
                  type: "button",
                  sub_type: slot.buttonSubType,
                  index: String(slot.buttonIndex),
                  parameters:
                    slot.buttonSubType === "copy_code"
                      ? [
                          {
                            type: "coupon_code",
                            coupon_code: templateSlotTexts[slot.id]
                          }
                        ]
                      : [{ type: "text", text: templateSlotTexts[slot.id] }]
                }
          )
      ],
      ...(quickReplyRoutes.length ? { quickReplyRoutes } : {})
    });
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: "end" });
  }, [latestMessageId, selectedId]);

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
    setAttachment(null);
    setSelectedMedia(null);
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

  // Shared between the desktop hover-collapse aside (xl and up) and the
  // mobile/tablet Dialog fallback below it -- same content, two surfaces.
  const renderConversationDetails = () => {
    if (!contextConversation) return null;
    const mediaCounts = new Map(
      (contextData?.data.mediaSummary || []).map((item) => [
        item._id,
        item.count
      ])
    );
    const sharedMedia = sharedMediaKinds
      .map((kind) => ({ ...kind, count: mediaCounts.get(kind.type) || 0 }))
      .filter((kind) => kind.count > 0);

    return (
      <>
        <div className="flex flex-col items-center text-center">
          <ContactAvatar
            conversation={contextConversation}
            className="size-16"
            fallbackClassName="text-xl"
          />
          <h2 className="mt-3 font-heading text-xl font-semibold">
            {subscriberName(contextConversation)}
          </h2>
          {subscriberSubtitle(contextConversation) && (
            <p className="text-sm text-muted-foreground">
              {subscriberSubtitle(contextConversation)}
            </p>
          )}
        </div>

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
                value={contactFirstName}
                placeholder="First name"
                onChange={(event) => setContactFirstName(event.target.value)}
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Last name</Label>
              <Input
                className="mt-1"
                value={contactLastName}
                placeholder="Last name"
                onChange={(event) => setContactLastName(event.target.value)}
              />
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            className="w-full cursor-pointer"
            disabled={isUpdatingContact}
            onClick={saveContactName}
          >
            {isUpdatingContact && (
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
              value={contextConversation.assignedTo?._id || "unassigned"}
              disabled={isAssigning || !canAssign}
              onValueChange={(value) =>
                assignMutate({
                  conversationId: contextConversation._id,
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
              value={contextConversation.status}
              disabled={isUpdatingStatus || !canManageStatus}
              onValueChange={(value) =>
                updateStatusMutate({
                  conversationId: contextConversation._id,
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
              {STATUS_DESCRIPTIONS[contextConversation.status]}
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
            <p className="mt-1 font-medium">
              {replyingLabel(contextConversation)}
            </p>
            {botPausedUntil(contextConversation) && (
              <p className="text-xs text-muted-foreground">
                Bot paused until{" "}
                {formatUntil(botPausedUntil(contextConversation))}
              </p>
            )}
            {contextConversation.mode === "agent_manual" &&
              contextConversation.takeoverState?.manualTakeoverSource && (
                <p className="text-xs text-muted-foreground">
                  Took over from{" "}
                  {takeoverSourceLabel[
                    contextConversation.takeoverState.manualTakeoverSource
                  ] || "the inbox"}
                </p>
              )}
          </div>
          {(contextConversation.status === "pending" ||
            (contextConversation.mode === "ai_fallback" &&
              contextConversation.takeoverState?.handoffRequestedAt)) && (
            <div className="rounded-lg bg-amber-50 p-3">
              <p className="text-xs text-amber-800">Handoff</p>
              <p className="mt-1 font-medium">
                {describeHandoffReason(
                  contextConversation.takeoverState?.handoffReason
                )}
              </p>
              {contextConversation.takeoverState?.handoffRequestedAt && (
                <p className="text-xs text-muted-foreground">
                  Requested{" "}
                  {formatDateTime(
                    contextConversation.takeoverState.handoffRequestedAt
                  )}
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
              <span>
                {contextData?.data.subscriber?.isOptedIn ? "Yes" : "No"}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Last inbound</span>
              <span>
                {formatDateTime(contextData?.data.subscriber?.lastInboundAt)}
              </span>
            </div>
            <div className="flex flex-wrap gap-1">
              {(contextData?.data.subscriber?.tags || []).map((tag) => (
                <Badge key={tag} variant="secondary">
                  {tag}
                </Badge>
              ))}
            </div>
            {contextData?.data.subscriber?._id &&
              !isInstagramConversation &&
              can("contacts:manage") && (
                <OffersStoppedControl
                  key={contextData.data.subscriber._id}
                  subscriberId={contextData.data.subscriber._id}
                />
              )}
          </div>
        </div>

        {contextData?.data.subscriber?._id &&
          !isInstagramConversation &&
          can("broadcasts:manage") && (
            <ContactDrips
              key={contextData.data.subscriber._id}
              subscriberId={contextData.data.subscriber._id}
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
            Meta: {bootstrap?.data.messaging.metaStatus || "pending"} · Default
            flow: {bootstrap?.data.bot.defaultFlowReady ? "ready" : "missing"}
          </p>
        </div>
      </>
    );
  };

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
          setPage(1);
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
          setPage(1);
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
          setPage(1);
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
            setPage(1);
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
            setPage(1);
          }}
        >
          Escalations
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
            <Button
              type="button"
              disabled={isPaused}
              onClick={() => {
                setTemplateMode("contact");
                setSelectedTemplateId("");
                setTemplateMappings({});
                setTemplateButtonPayloads({});
                setTemplateHeaderMedia(null);
                setIsTemplateModalOpen(true);
              }}
            >
              <ContactRound className="size-4" />
              Start conversation
            </Button>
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
                    setPage(1);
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
                    setPage(1);
                  }}
                />
              </div>
            </div>

            {linkedContactId && (
              <div className="flex items-center justify-between gap-2 border-b bg-primary/5 px-3 py-2 text-xs">
                <span className="min-w-0 truncate">
                  Chats with{" "}
                  <b>
                    {conversations[0]
                      ? subscriberName(conversations[0])
                      : "this contact"}
                  </b>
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
              {isConversationsError ? (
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
                      numbers.find(
                        (number) =>
                          number.phoneNumberId ===
                          conversation.whatsappSender?.phoneNumberId
                      )?.displayPhoneNumber ||
                      conversation.whatsappSender?.phoneNumberId
                    }
                    onSelect={() => selectConversation(conversation._id)}
                  />
                ))
              ) : (
                <div className="p-6 text-center text-sm text-muted-foreground">
                  No conversations match these filters.
                </div>
              )}
              <div ref={listEndRef} className="h-px" />
              {isConversationsFetching && page > 1 && (
                <div className="border-t p-3">
                  <Skeleton className="h-16 rounded-lg" />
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
                      tooltip="Conversation details"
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

                <div
                  ref={messageScrollRef}
                  className="min-h-0 flex-1 overflow-y-auto p-3 md:p-4"
                  onScroll={(event) => {
                    if (event.currentTarget.scrollTop <= 48) {
                      void loadOlderMessages();
                    }
                  }}
                >
                  {isMessagesLoading ? (
                    <ThreadSkeleton />
                  ) : isMessagesError ? (
                    <QueryErrorState message="Messages could not be loaded for this conversation." />
                  ) : messages.length ? (
                    <div className="space-y-3">
                      {isFetchingOlderMessages && (
                        <div className="space-y-2">
                          <Skeleton className="h-12 w-2/3 rounded-2xl" />
                          <Skeleton className="ml-auto h-12 w-1/2 rounded-2xl" />
                        </div>
                      )}
                      {!hasOlderMessages && messages.length > 0 && (
                        <p className="py-2 text-center text-xs text-muted-foreground">
                          {chatIsAppNumber
                            ? "Earlier messages stay in the WhatsApp Business app."
                            : "Conversation start reached."}
                        </p>
                      )}
                      {threadMessages.map((message, index) => {
                        const replyContext =
                          getReplyContext(message) ||
                          replyContextCacheRef.current[message._id] ||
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
                              reaction={
                                metaId ? reactions.get(metaId) : undefined
                              }
                              isAppNumber={chatIsAppNumber}
                              onPreview={setPreviewMedia}
                              onReplyTo={selectReplyTarget}
                              replyContext={replyContext}
                              replyPreview={
                                (replyContext?.messageId
                                  ? messagesById.byId.get(
                                      replyContext.messageId
                                    )
                                  : null) ||
                                (replyContext?.metaMessageId
                                  ? messagesById.byMetaId.get(
                                      replyContext.metaMessageId
                                    )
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
                              You replied from your phone. The bot is paused
                              until {formatUntil(phoneReplyPausedUntil)}.
                            </span>
                            <button
                              type="button"
                              disabled={isResumingBot}
                              onClick={() =>
                                resumeBotMutate(contextConversation._id)
                              }
                              className="cursor-pointer font-medium text-primary hover:underline disabled:opacity-60"
                            >
                              Turn the bot back on
                            </button>
                          </div>
                        </div>
                      )}
                      <div ref={messagesEndRef} />
                    </div>
                  ) : (
                    <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                      No messages in this conversation yet.
                    </div>
                  )}
                </div>

                <form
                  onSubmit={handleReply}
                  onDragEnter={(event) => {
                    event.preventDefault();
                    if (canSendMediaReply) setIsDraggingFile(true);
                  }}
                  onDragOver={(event) => event.preventDefault()}
                  onDragLeave={(event) => {
                    if (
                      !event.currentTarget.contains(event.relatedTarget as Node)
                    ) {
                      setIsDraggingFile(false);
                    }
                  }}
                  onDrop={handleDrop}
                  className={cn(
                    "relative border-t bg-white/95 p-3 transition",
                    isDraggingFile &&
                      "bg-primary/5 ring-2 ring-inset ring-primary/30"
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
                                  onMouseDown={(event) =>
                                    event.preventDefault()
                                  }
                                  onMouseEnter={() => setSlashIndex(index)}
                                  onClick={() => chooseQuickReply(reply)}
                                >
                                  <span className="shrink-0 font-medium text-primary">
                                    /{reply.shortcut}
                                  </span>
                                  <span className="min-w-0 flex-1 truncate">
                                    <span className="font-medium">
                                      {reply.title}
                                    </span>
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
                            ↑ ↓ to choose · Enter to add it to your reply · Esc
                            to close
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
                  {isReplyWindowClosed && (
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
                            {attachment?.type ||
                              selectedMedia?.fileType ||
                              "File"}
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
                          Replying to {subscriberName(contextConversation)}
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
                        !canSendMediaReply || isSending
                          ? "pointer-events-none opacity-60"
                          : "cursor-pointer hover:bg-muted"
                      )}
                      title="Attach a file from your device"
                    >
                      <Paperclip className="size-4" />
                      <input
                        type="file"
                        className="hidden"
                        disabled={!canSendMediaReply || isSending}
                        onChange={handleAttachment}
                      />
                    </label>
                    <Button
                      type="button"
                      variant="outline"
                      className="size-10 shrink-0 rounded-full p-0"
                      tooltip="Choose an attachment from the media library"
                      disabled={!canSendMediaReply || isSending}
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
                        disabled={!selectedId || isSendingTemplate || isPaused}
                        onClick={() => {
                          setTemplateMode("conversation");
                          setIsTemplateModalOpen(true);
                        }}
                      >
                        <FileText className="size-4 sm:mr-2" />
                        <span
                          className={cn(
                            !isReplyWindowClosed && "max-sm:sr-only"
                          )}
                        >
                          Template
                        </span>
                      </Button>
                    )}
                    <Textarea
                      ref={replyInputRef}
                      className="max-h-32 min-h-11 resize-none rounded-2xl"
                      value={replyText}
                      disabled={!canReply || isSending}
                      placeholder={
                        !hasReplyAccess
                          ? "You need Conversations → View and reply access to reply."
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
                      aria-controls={
                        isSlashOpen ? "quick-reply-list" : undefined
                      }
                      onChange={(event) => {
                        setReplyText(event.target.value);
                        updateSlash(
                          event.target.value,
                          event.target.selectionStart
                        );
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
                      disabled={!canReply || isSending}
                    >
                      {isSending ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Send className="size-5 translate-x-px" />
                      )}
                    </Button>
                  </div>
                </form>
              </>
            ) : (
              <div className="flex h-full flex-col items-center justify-center p-8 text-center text-muted-foreground">
                <MessageCircle className="mb-3 size-10 text-primary" />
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
                aria-label="Open conversation details"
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
                  "min-h-0 w-[340px] flex-1 overflow-y-auto p-4 transition-opacity duration-150",
                  detailsOpen ? "opacity-100" : "pointer-events-none opacity-0"
                )}
              >
                <div className="mb-2 flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setDetailsOpen(false)}
                  >
                    Close
                  </Button>
                </div>
                {renderConversationDetails()}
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
      <Dialog open={isMobileDetailsOpen} onOpenChange={setIsMobileDetailsOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Conversation details</DialogTitle>
          </DialogHeader>
          {renderConversationDetails()}
        </DialogContent>
      </Dialog>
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
      <Dialog
        open={isTemplateModalOpen}
        onOpenChange={(open) => {
          setIsTemplateModalOpen(open);
          if (!open) {
            setTemplateMode("conversation");
            setSelectedContactId("");
            setContactSearch("");
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-hidden sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {templateMode === "contact"
                ? "Start WhatsApp conversation"
                : "Send approved template"}
            </DialogTitle>
            <DialogDescription>
              Queue a WhatsApp template to{" "}
              {templateRecipientLabel || "this contact"} without creating a
              broadcast.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[68vh] space-y-5 overflow-y-auto pr-1">
            {templateMode === "contact" && (
              <div className="space-y-2">
                <Label>Contact</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
                  <Input
                    value={contactSearch}
                    onChange={(event) => setContactSearch(event.target.value)}
                    placeholder="Search name, phone, or WhatsApp ID"
                    className="pl-9"
                  />
                </div>
                <div className="max-h-56 overflow-y-auto rounded-md border bg-background p-1">
                  {isContactsLoading ? (
                    <div className="space-y-2 p-2">
                      {Array.from({ length: 4 }).map((_, index) => (
                        <Skeleton key={index} className="h-11" />
                      ))}
                    </div>
                  ) : whatsappContacts.length ? (
                    whatsappContacts.map((contact) => {
                      const selected = selectedContactId === contact._id;
                      const name = whatsappContactName(contact);
                      const line = whatsappContactLine(contact);
                      return (
                        <button
                          key={contact._id}
                          type="button"
                          disabled={isSendingTemplate}
                          onClick={() => setSelectedContactId(contact._id)}
                          className={cn(
                            "flex w-full cursor-pointer flex-col rounded-sm px-3 py-2 text-left text-sm transition hover:bg-muted",
                            selected && "bg-primary/10 text-primary"
                          )}
                        >
                          <span className="font-medium">{name}</span>
                          {line && line !== name && (
                            <span className="text-xs text-muted-foreground">
                              {line}
                            </span>
                          )}
                        </button>
                      );
                    })
                  ) : null}
                  <div ref={contactLoadMoreRef} className="h-px" />
                  {isFetchingMoreContacts && (
                    <div className="space-y-2 p-2">
                      {Array.from({ length: 3 }).map((_, index) => (
                        <Skeleton key={index} className="h-11" />
                      ))}
                    </div>
                  )}
                  {!hasMoreContacts && whatsappContacts.length > 0 && (
                    <p className="py-2 text-center text-xs text-muted-foreground">
                      That&apos;s everyone who matches.
                    </p>
                  )}
                </div>
                {!isContactsLoading && !whatsappContacts.length && (
                  <p className="text-sm text-muted-foreground">
                    No WhatsApp contacts found. Add or import contacts first.
                  </p>
                )}
              </div>
            )}
            <div className="space-y-2">
              <Label>Template</Label>
              <TemplatePickerList
                templates={senderTemplates}
                selectedId={selectedTemplate?.templateId}
                isLoading={isTemplatesLoading}
                onSelect={(template) => handleTemplateChange(template._id)}
                emptyText="No approved templates found. Sync or create templates first."
              />
            </div>

            {selectedTemplate && (
              <>
                <div className="rounded-xl border bg-muted/30 p-4">
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{selectedTemplate.category}</Badge>
                    <Badge variant="outline">{selectedTemplate.language}</Badge>
                    <Badge className="bg-emerald-100 text-emerald-700">
                      Approved
                    </Badge>
                  </div>
                  {selectedTemplateMediaHeader && (
                    <div className="mb-3 rounded-lg bg-white p-3 text-sm">
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <div>
                          <p className="font-medium">
                            {selectedTemplateMediaHeader.format} header
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {linkedTemplateMediaId
                              ? "Linked template media will be used unless you replace it."
                              : "Select media from your media library for this send."}
                          </p>
                        </div>
                        <div className="flex shrink-0 gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isSendingTemplate}
                            onClick={() => setTemplateMediaPickerOpen(true)}
                          >
                            {effectiveTemplateHeaderMedia
                              ? "Replace media"
                              : "Choose media"}
                          </Button>
                          {mediaKindOf(selectedTemplateMediaHeader.format) && (
                            <MediaUploadButton
                              kind={
                                mediaKindOf(selectedTemplateMediaHeader.format)!
                              }
                              pdfOnly
                              disabled={isSendingTemplate}
                              onUploaded={setTemplateHeaderMedia}
                            />
                          )}
                        </div>
                      </div>
                      {isLinkedTemplateMediaLoading ? (
                        <div className="flex items-center gap-2 rounded-lg bg-muted p-3 text-xs text-muted-foreground">
                          <Loader2 className="size-4 animate-spin" />
                          Loading linked media...
                        </div>
                      ) : effectiveTemplateHeaderMedia ? (
                        <div className="flex items-center gap-3 rounded-lg bg-muted p-2">
                          {effectiveTemplateHeaderMedia.fileType === "image" ? (
                            <img
                              src={effectiveTemplateHeaderMedia.cloudinaryUrl}
                              alt={effectiveTemplateHeaderMedia.name}
                              className="size-12 rounded-md object-cover"
                            />
                          ) : effectiveTemplateHeaderMedia.fileType ===
                            "video" ? (
                            <video
                              src={effectiveTemplateHeaderMedia.cloudinaryUrl}
                              className="size-12 rounded-md object-cover"
                              muted
                            />
                          ) : (
                            <div className="flex size-12 items-center justify-center rounded-md bg-white">
                              <FileText className="size-5 text-primary" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p
                              className="truncate font-medium"
                              title={effectiveTemplateHeaderMedia.name}
                            >
                              {effectiveTemplateHeaderMedia.name}
                            </p>
                            <p className="text-xs capitalize text-muted-foreground">
                              {effectiveTemplateHeaderMedia.fileType}
                              {!templateHeaderMedia && linkedTemplateMediaId
                                ? " · linked to template"
                                : ""}
                            </p>
                          </div>
                          {templateHeaderMedia && (
                            <button
                              type="button"
                              className="cursor-pointer text-muted-foreground hover:text-foreground"
                              onClick={() => setTemplateHeaderMedia(null)}
                              title={
                                linkedTemplateMediaId
                                  ? "Use linked template media"
                                  : "Remove selected media"
                              }
                            >
                              <X className="size-4" />
                            </button>
                          )}
                        </div>
                      ) : null}
                    </div>
                  )}
                  <WhatsAppPreview
                    components={selectedTemplate.components}
                    variableValues={templateSlotTexts}
                    mediaUrl={effectiveTemplateHeaderMedia?.cloudinaryUrl}
                    mediaName={effectiveTemplateHeaderMedia?.name}
                  />

                  {templateSlots.length ? (
                    <div className="mt-4 space-y-3 border-t pt-4">
                      <div>
                        <Label>Variables</Label>
                        <p className="text-sm text-muted-foreground">
                          Contact fields are filled from{" "}
                          {templateRecipientContact?.firstName ||
                            "this contact"}
                          ; fixed text is sent as typed.
                        </p>
                      </div>
                      <VariableMappingRows
                        slots={templateSlots}
                        mappings={templateMappings}
                        showMissing
                        onChange={(slotId, mapping) =>
                          setTemplateMappings((current) => ({
                            ...current,
                            [slotId]: mapping
                          }))
                        }
                      />
                    </div>
                  ) : null}

                  {selectedTemplateQuickReplies.length ? (
                    <div className="mt-4 space-y-3 border-t pt-4">
                      <div>
                        <Label>Quick reply triggers</Label>
                        <p className="text-sm text-muted-foreground">
                          Choose the active flow trigger to run when the user
                          taps each quick reply.
                        </p>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {selectedTemplateQuickReplies.map(
                          ({ button, index }) => (
                            <div
                              key={`${button.text}-${index}`}
                              className="space-y-2"
                            >
                              <Label>
                                {button.text}{" "}
                                <span className="text-muted-foreground">
                                  index {index}
                                </span>
                              </Label>
                              <Select
                                value={
                                  templateButtonPayloads[String(index)] || ""
                                }
                                disabled={isSendingTemplate}
                                onValueChange={(value) =>
                                  setTemplateButtonPayloads((current) => ({
                                    ...current,
                                    [String(index)]: value
                                  }))
                                }
                              >
                                <SelectTrigger className="w-full">
                                  <SelectValue
                                    placeholder={
                                      !can("broadcasts:manage")
                                        ? "You need Broadcasts access to route quick replies"
                                        : isNoPublishedFlowError(
                                              templateTriggersError
                                            )
                                          ? NO_PUBLISHED_FLOW_MESSAGE
                                          : templateSenderPhoneNumberId
                                            ? "Choose flow trigger"
                                            : "Select sender first"
                                    }
                                  />
                                </SelectTrigger>
                                <SelectContent>
                                  {(
                                    templateTriggersData?.data?.triggers || []
                                  ).map((trigger) => (
                                    <SelectItem
                                      key={trigger.triggerKey}
                                      value={trigger.triggerKey}
                                    >
                                      {trigger.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  ) : null}
                </div>
              </>
            )}
          </div>

          <DialogFooter className="items-center">
            {(templateMode === "contact" || !replyWindow?.isOpen) && (
              <p className="mr-auto text-xs text-muted-foreground">
                Template · outside the 24-hour window
              </p>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsTemplateModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!selectedTemplate || isSendingTemplate || isPaused}
              onClick={submitTemplate}
            >
              {isSendingTemplate ? (
                <Loader2 className="mr-2 size-4 animate-spin" />
              ) : (
                <Send className="mr-2 size-4" />
              )}
              Send template
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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
      <MediaPickerDialog
        open={templateMediaPickerOpen}
        selectedMediaId={effectiveTemplateHeaderMedia?._id}
        requiredType={selectedTemplateMediaHeader?.format}
        incompatibleHint="Image templates support JPG or PNG"
        pdfOnly
        onOpenChange={setTemplateMediaPickerOpen}
        onSelect={(media) => {
          setTemplateHeaderMedia(media);
          setTemplateMediaPickerOpen(false);
        }}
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

function MediaLightbox({
  preview,
  onClose
}: {
  preview: MessageMediaPreview;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute right-4 top-4 flex size-10 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
        aria-label="Close preview"
      >
        <X className="size-5" />
      </button>
      <div
        className="flex max-h-[90vh] max-w-6xl flex-col overflow-hidden rounded-xl bg-black shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3 text-white">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium" title={preview.name}>
              {preview.name}
            </p>
            {preview.caption && (
              <p className="truncate text-xs text-white/65">
                {preview.caption}
              </p>
            )}
          </div>
          <a
            href={preview.url}
            target="_blank"
            rel="noreferrer"
            className="shrink-0 cursor-pointer rounded-full bg-white/10 px-3 py-1.5 text-xs transition hover:bg-white/20"
          >
            Open original
          </a>
        </div>
        <div className="flex min-h-0 items-center justify-center bg-black">
          {preview.type === "image" ? (
            <img
              src={preview.url}
              alt={preview.name}
              className="max-h-[80vh] max-w-full object-contain"
            />
          ) : (
            <video
              src={preview.url}
              controls
              autoPlay
              className="max-h-[80vh] max-w-full"
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default function ConversationsPage() {
  return (
    <PermissionGate permission="conversations:view" feature="Conversations">
      <ConversationsPageContent />
    </PermissionGate>
  );
}
