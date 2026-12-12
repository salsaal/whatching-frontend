import { AlertTriangle } from "lucide-react";

import { MessageTemplate } from "@/client-api/types/templates.type";
import { splitLinks, templateRejection } from "@/lib/templateRejection";
import { cn } from "@/lib/utils";

/** Text with its web addresses as links (new tab). */
export function LinkedText({ text }: { text: string }) {
  return (
    <>
      {splitLinks(text).map((part, index) =>
        part.href ? (
          <a
            key={index}
            href={part.href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium underline underline-offset-2"
          >
            {part.text}
          </a>
        ) : (
          <span key={index}>{part.text}</span>
        )
      )}
    </>
  );
}

/**
 * Why WhatsApp didn't approve it, and what to change: the title in bold,
 * the fix, then WhatsApp's own note. All of it shows (no hover), so it
 * reads the same on a phone. Above the edit form, and in a table row
 * (compact).
 */
export function TemplateRejectionText({
  template,
  compact = false
}: {
  template: Pick<
    MessageTemplate,
    "status" | "source" | "rejectionReason" | "rejectionInfo" | "rejection"
  >;
  compact?: boolean;
}) {
  const rejection = templateRejection(template);
  if (!rejection) return null;
  return (
    <div
      className={cn(
        "min-w-0 overflow-wrap-anywhere",
        compact ? "space-y-0.5 text-xs leading-4" : "space-y-1.5"
      )}
    >
      <p className="font-semibold">{rejection.title}</p>
      {rejection.fix && (
        <p>
          <LinkedText text={rejection.fix} />
        </p>
      )}
      {rejection.detail && (
        <p>
          <LinkedText text={rejection.detail} />
        </p>
      )}
      {rejection.note && (
        <p className={cn(compact ? "text-[11px]" : "text-xs", "opacity-80")}>
          <span className="font-medium">WhatsApp&apos;s note: </span>
          <LinkedText text={rejection.note} />
        </p>
      )}
    </div>
  );
}

/** Above the edit form: why WhatsApp didn't approve it and what to change. */
export function TemplateRejectionCallout({
  template
}: {
  template: MessageTemplate;
}) {
  if (!templateRejection(template)) return null;
  return (
    <div className="mb-4 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
      <TemplateRejectionText template={template} />
    </div>
  );
}
