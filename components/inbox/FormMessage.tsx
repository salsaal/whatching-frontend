import { ClipboardCheck, ListChecks } from "lucide-react";

import type { ChatForm } from "@/lib/forms";
import { cn } from "@/lib/utils";

/**
 * Under a sent form's message: its button as the customer sees it, and
 * which form it was ("Form · Get a callback").
 */
export function SentFormFooter({
  form,
  buttonText,
  isOutbound
}: {
  form: ChatForm;
  buttonText: string;
  isOutbound: boolean;
}) {
  return (
    <>
      <div
        className={cn(
          "-mx-3 mt-2 flex items-center justify-center gap-1.5 border-t px-3 pt-2 font-medium",
          isOutbound
            ? "border-primary-foreground/25"
            : "border-border text-primary"
        )}
      >
        <ListChecks className="size-4 shrink-0" aria-hidden />
        {buttonText}
      </div>
      <p
        className={cn(
          "mt-1.5 text-[11px]",
          isOutbound ? "text-primary-foreground/75" : "text-muted-foreground"
        )}
      >
        Form · {form.name}
      </p>
    </>
  );
}

/** A form the customer filled in: "Filled in: Get a callback", then each answer. */
export function FilledFormCard({ form }: { form: ChatForm }) {
  return (
    <div className="min-w-48">
      <p className="flex items-center gap-1.5 font-medium">
        <ClipboardCheck className="size-4 shrink-0 text-primary" aria-hidden />
        Filled in: {form.name}
      </p>
      {form.answers && form.answers.length > 0 && (
        <dl className="mt-2 space-y-1.5 border-t pt-2">
          {form.answers.map((answer, index) => (
            <div key={`${answer.label}-${index}`}>
              <dt className="text-xs text-muted-foreground">{answer.label}</dt>
              <dd className="whitespace-pre-wrap break-words">
                {answer.value.trim() ? answer.value : "–"}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
