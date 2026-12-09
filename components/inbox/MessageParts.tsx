import type { CarouselCard, FormattedText } from "@/lib/inbox";
import { parseWhatsAppFormatting } from "@/lib/inbox";
import type { MessageMediaPreview } from "@/lib/inboxMessages";
import { cn } from "@/lib/utils";

// Pieces shared by the chat bubbles: WhatsApp-formatted text and carousel
// cards.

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

export const WhatsAppText = ({ text }: { text: string }) => (
  <FormattedMessageText nodes={parseWhatsAppFormatting(text)} />
);
// Cards side by side in a row that scrolls sideways, like WhatsApp. Buttons
// are shown as chips; they aren't clickable from the inbox.
export function CarouselCards({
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
