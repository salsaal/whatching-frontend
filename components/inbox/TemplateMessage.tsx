import {
  Copy,
  ExternalLink,
  FileText,
  ImageIcon,
  List,
  MapPin,
  Phone,
  Reply,
  Video
} from "lucide-react";
import type { ElementType } from "react";
import { toast } from "sonner";

import type {
  ChatMessage,
  TemplateSnapshot,
  TemplateSnapshotButton,
  TemplateSnapshotHeader
} from "@/client-api/types/chat.type";
import { CarouselCards, WhatsAppText } from "@/components/inbox/MessageParts";
import type { CarouselCard } from "@/lib/inbox";
import type { MessageMediaPreview } from "@/lib/inboxMessages";
import { cn } from "@/lib/utils";

/** The sent template as the customer saw it, when the server has it. */
export const templateSnapshotOf = (
  message: Pick<ChatMessage, "type" | "template" | "payload">
): TemplateSnapshot | null => {
  const snapshot =
    message.template ||
    (message.payload?.template as TemplateSnapshot | null | undefined);
  if (!snapshot || typeof snapshot !== "object") return null;
  return snapshot.body ||
    snapshot.header ||
    snapshot.buttons?.length ||
    snapshot.cards?.length
    ? snapshot
    : null;
};

const MEDIA_PLACEHOLDER: Record<string, { label: string; icon: ElementType }> =
  {
    IMAGE: { label: "Image", icon: ImageIcon },
    VIDEO: { label: "Video", icon: Video },
    DOCUMENT: { label: "Document", icon: FileText }
  };

function TemplateHeader({
  header,
  onPreview
}: {
  header: TemplateSnapshotHeader;
  onPreview: (preview: MessageMediaPreview) => void;
}) {
  const format = (header.format || "").toUpperCase();
  if (format === "TEXT") {
    return header.text ? (
      <p className="mb-1 font-semibold">
        <WhatsAppText text={header.text} />
      </p>
    ) : null;
  }
  if (format === "LOCATION") {
    const location = header.location;
    const hasPoint =
      typeof location?.latitude === "number" &&
      typeof location?.longitude === "number";
    const body = (
      <>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/80">
          <MapPin className="size-4 text-primary" />
        </span>
        <span className="min-w-0">
          <span className="block truncate font-medium">
            {location?.name || "Location"}
          </span>
          {location?.address && (
            <span className="block truncate text-xs opacity-75">
              {location.address}
            </span>
          )}
        </span>
      </>
    );
    return hasPoint ? (
      <a
        href={`https://www.google.com/maps/search/?api=1&query=${location?.latitude},${location?.longitude}`}
        target="_blank"
        rel="noreferrer"
        className="mb-2 flex items-center gap-3 rounded-lg bg-black/5 p-2"
      >
        {body}
      </a>
    ) : (
      <div className="mb-2 flex items-center gap-3 rounded-lg bg-black/5 p-2">
        {body}
      </div>
    );
  }
  const placeholder = MEDIA_PLACEHOLDER[format];
  if (!placeholder) return null;
  // Sent by WhatsApp media ID: there's no link to show it from.
  if (!header.mediaUrl) {
    const Icon = placeholder.icon;
    return (
      <div className="mb-2 flex h-24 items-center justify-center gap-2 rounded-lg bg-black/10 text-xs opacity-80">
        <Icon className="size-4" aria-hidden />
        {placeholder.label}
      </div>
    );
  }
  const url = header.mediaUrl;
  if (format === "DOCUMENT") {
    const name = header.fileName || "Document";
    return (
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="mb-2 flex items-center gap-2 rounded-lg bg-black/5 p-2"
      >
        <FileText className="size-4 shrink-0" />
        <span className="truncate" title={name}>
          {name}
        </span>
      </a>
    );
  }
  const type = format === "VIDEO" ? "video" : "image";
  return (
    <button
      type="button"
      onClick={() =>
        onPreview({ type, url, name: placeholder.label, caption: "" })
      }
      className="mb-2 block w-full cursor-pointer overflow-hidden rounded-lg bg-black/5"
    >
      {type === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={placeholder.label}
          className="max-h-64 w-full object-cover"
        />
      ) : (
        <video
          src={url}
          className="max-h-64 w-full object-cover"
          muted
          playsInline
        />
      )}
    </button>
  );
}

const BUTTON_ICONS: Record<string, ElementType> = {
  URL: ExternalLink,
  PHONE_NUMBER: Phone,
  COPY_CODE: Copy,
  OTP: Copy,
  FLOW: List
};

const copyCode = async (code: string) => {
  try {
    await navigator.clipboard.writeText(code);
    toast.success("Code copied.");
  } catch {
    toast.error("The code couldn't be copied.");
  }
};

function TemplateButtonRow({
  button,
  isOutbound
}: {
  button: TemplateSnapshotButton;
  isOutbound: boolean;
}) {
  const type = (button.type || "").toUpperCase();
  const Icon = BUTTON_ICONS[type] || Reply;
  const label =
    (type === "COPY_CODE" || type === "OTP") && button.code
      ? `${button.text || "Copy code"} · ${button.code}`
      : button.text;
  const className = cn(
    "flex w-full items-center justify-center gap-1.5 border-t px-2 py-2 text-sm font-medium",
    isOutbound
      ? "border-primary-foreground/20 text-primary-foreground"
      : "border-border text-primary"
  );
  const content = (
    <>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate">{label}</span>
    </>
  );
  if (type === "URL" && button.url) {
    return (
      <a
        href={button.url}
        target="_blank"
        rel="noreferrer"
        className={cn(className, "hover:underline")}
        title={button.url}
      >
        {content}
      </a>
    );
  }
  if (type === "PHONE_NUMBER" && button.phoneNumber) {
    return (
      <a
        href={`tel:${button.phoneNumber}`}
        className={cn(className, "hover:underline")}
        title={button.phoneNumber}
      >
        {content}
      </a>
    );
  }
  if ((type === "COPY_CODE" || type === "OTP") && button.code) {
    const code = button.code;
    return (
      <button
        type="button"
        className={cn(className, "cursor-pointer hover:underline")}
        onClick={() => void copyCode(code)}
      >
        {content}
      </button>
    );
  }
  return <span className={className}>{content}</span>;
}

const cardsOf = (snapshot: TemplateSnapshot): CarouselCard[] =>
  (snapshot.cards || []).map((card, index) => {
    const format = (card.header?.format || "").toUpperCase();
    const mediaType =
      format === "IMAGE" ? "image" : format === "VIDEO" ? "video" : null;
    return {
      key: `template-card-${index}`,
      mediaType,
      mediaUrl: mediaType ? card.header?.mediaUrl || "" : "",
      title: "",
      body: card.body || "",
      buttons: (card.buttons || []).map((button) => button.text).filter(Boolean)
    };
  });

/**
 * A template drawn the way WhatsApp shows it: header (picture, video,
 * file, place or bold text), the filled-in body, a grey footer, then its
 * buttons as rows; carousel cards scroll sideways. Goes inside the bubble.
 */
export function TemplateMessageContent({
  template,
  isOutbound,
  onPreview,
  footerSlot
}: {
  template: TemplateSnapshot;
  isOutbound: boolean;
  onPreview: (preview: MessageMediaPreview) => void;
  /** The time and ticks, drawn before the buttons like WhatsApp. */
  footerSlot?: React.ReactNode;
}) {
  const cards = cardsOf(template);
  const buttons = (template.buttons || []).filter((button) => button.text);
  return (
    <div data-template={template.name}>
      {template.header && (
        <TemplateHeader header={template.header} onPreview={onPreview} />
      )}
      {template.body && (
        <p className="whitespace-pre-wrap break-words">
          <WhatsAppText text={template.body} />
        </p>
      )}
      {template.footer && (
        <p
          className={cn(
            "mt-1 text-xs",
            isOutbound ? "text-primary-foreground/70" : "text-muted-foreground"
          )}
        >
          {template.footer}
        </p>
      )}
      {cards.length > 0 && (
        <CarouselCards
          cards={cards}
          isOutbound={isOutbound}
          onPreview={onPreview}
        />
      )}
      {footerSlot}
      {buttons.length > 0 && (
        <div className="-mx-3 mt-1 -mb-2">
          {buttons.map((button, index) => (
            <TemplateButtonRow
              key={`${button.type}-${button.text}-${index}`}
              button={button}
              isOutbound={isOutbound}
            />
          ))}
        </div>
      )}
    </div>
  );
}
