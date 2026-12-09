// Reading a chat message's payload for the inbox (pages/conversations.tsx):
// its text, media, location, contact cards, reply and buttons. Pure, so the
// bubble and the composer share one reading.

import type { ChatMessage } from "@/client-api/types/chat.type";
import { getString } from "@/lib/inbox";

export const MEDIA_MESSAGE_TYPES = new Set([
  "image",
  "video",
  "audio",
  "document"
]);
export type MessageMediaPreview = {
  type: "image" | "video" | "document" | "audio";
  url: string;
  name: string;
  caption?: string;
};
export const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

export const toExternalUrl = (value: string) =>
  /^https?:\/\//i.test(value) ? value : `https://${value}`;

export const getMessageMetaId = (message: ChatMessage) =>
  getString(message.metaMessageId, message.payload?.metaMessageId);

export const getReplyContext = (message: ChatMessage) => {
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

export type ReplyContext = NonNullable<ReturnType<typeof getReplyContext>>;

export const getMetaMediaUrl = (value: unknown) => {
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

export const getMetaMediaName = (value: unknown, fallback: string) => {
  const media = asRecord(value);
  return getString(media.filename, media.name, media.id, fallback);
};

export const getMessageLocation = (message: ChatMessage) => {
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

export const messageText = (message: ChatMessage) => {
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

export const getMessageContacts = (message: ChatMessage) => {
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

export const getMessageMedia = (
  message: ChatMessage
): MessageMediaPreview[] => {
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

  // Voice notes and audio files play in the chat.
  const isAudio =
    message.type === "audio" ||
    message.displayType === "audio" ||
    message.displayType === "voice" ||
    Boolean(message.attachment?.mimeType?.startsWith("audio/"));
  const ownKind: MessageMediaPreview["type"] = isAudio
    ? "audio"
    : message.type === "video"
      ? "video"
      : message.type === "document"
        ? "document"
        : "image";

  if (message.attachment?.mediaUrl) {
    previews.push({
      type: ownKind,
      url: message.attachment.mediaUrl,
      name:
        message.attachment.filename ||
        (isAudio ? "Voice message" : `${message.type} attachment`),
      caption: getString(payload.caption)
    });
  }

  addPreview(
    ownKind === "document" ? "image" : ownKind,
    payload,
    isAudio ? "Voice message" : "Media"
  );
  addPreview("audio", payload.audio, "Voice message");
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

export const getAttachmentName = (message: ChatMessage) => {
  const firstMedia = getMessageMedia(message)[0];
  return (
    firstMedia?.name ||
    message.attachment?.filename ||
    getString(message.payload?.filename, message.payload?.originalFilename) ||
    `${message.type} attachment`
  );
};

export const getInteractiveActions = (message: ChatMessage) => {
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
export const canReplyToMessage = (message: ChatMessage) =>
  message.direction !== "system" &&
  message.senderRole !== "system" &&
  message.status !== "failed" &&
  Boolean(getMessageMetaId(message));

/**
 * Who sent a message from the business, for the small label above it:
 * "You", a teammate's name, "Bot", "Broadcast · Diwali sale", "Drip ·
 * Welcome". Null for customers' messages, notes, and ones that already
 * say where they came from (store orders and cart reminders, the phone
 * app, a comment reply).
 */
export const outboundSenderLabel = (
  message: ChatMessage,
  currentUserId?: string | null
): string | null => {
  if (message.direction !== "outbound") return null;
  const payload = message.payload || {};
  if (
    payload.storeOrder ||
    payload.storeCart ||
    payload.sentFromWhatsAppBusinessApp ||
    payload.commentReply
  ) {
    return null;
  }
  const drip = asRecord(payload.drip);
  const dripName = getString(drip.campaignName);
  if (dripName || Object.keys(drip).length) {
    return dripName ? `Drip · ${dripName}` : "Drip";
  }
  if (message.source === "broadcast") {
    const name = getString(payload.broadcastName);
    return name ? `Broadcast · ${name}` : "Broadcast";
  }
  if (message.source === "bot") return "Bot";
  if (message.source === "agent") {
    const sender = message.senderUserId;
    const senderId = sender?._id || sender?.id;
    if (senderId && currentUserId && senderId === currentUserId) {
      return "You";
    }
    return getString(sender?.name) || "Your team";
  }
  return null;
};

/**
 * The sender label for each message that starts a run: a new day, or a
 * different sender from the message before. Message id → label.
 */
export const senderLabelsForThread = (
  messages: ChatMessage[],
  currentUserId?: string | null
) => {
  const labels = new Map<string, string>();
  let previousLabel: string | null = null;
  let previousDay = "";
  for (const message of messages) {
    const at = new Date(message.sentAt || message.createdAt);
    const day = Number.isNaN(at.getTime()) ? "" : at.toDateString();
    const label = outboundSenderLabel(message, currentUserId);
    if (label && (label !== previousLabel || day !== previousDay)) {
      labels.set(message._id, label);
    }
    previousLabel = label;
    previousDay = day;
  }
  return labels;
};

/**
 * "Not delivered: <why>" under a failed message, from the server's plain
 * reason. Older servers: the payment note for payment failures, else a
 * bare "Not delivered." Null unless it failed.
 */
export const notDeliveredLine = (
  message: Pick<
    ChatMessage,
    "status" | "direction" | "deliveryState" | "errorCategory" | "errorMessage"
  >
) => {
  if (message.direction !== "outbound" || message.status !== "failed") {
    return null;
  }
  const why = getString(message.deliveryState?.failureText);
  if (why) return `Not delivered: ${why}`;
  if (message.errorCategory === "payment") {
    return (
      getString(message.errorMessage) ||
      "This message failed because a payment method is needed."
    );
  }
  return "Not delivered.";
};
