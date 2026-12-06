import { AlertTriangle } from "lucide-react";

import { MessageTemplate } from "@/client-api/types/templates.type";
import { splitLinks, templateRejection } from "@/lib/templateRejection";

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

/** Above the edit form: why Meta rejected it and what to change. */
export function TemplateRejectionCallout({
  template
}: {
  template: MessageTemplate;
}) {
  const rejection = templateRejection(template);
  if (!rejection) return null;
  return (
    <div className="mb-4 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 overflow-wrap-anywhere">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
      <div className="min-w-0 space-y-1.5">
        <p className="font-medium">{rejection.title}</p>
        {rejection.reason && (
          <p>
            <LinkedText text={rejection.reason} />
          </p>
        )}
        {rejection.recommendation && (
          <p>
            <span className="font-medium">What to change: </span>
            <LinkedText text={rejection.recommendation} />
          </p>
        )}
      </div>
    </div>
  );
}
