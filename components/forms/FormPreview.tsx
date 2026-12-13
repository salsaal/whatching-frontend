import {
  CalendarDays,
  ChevronDown,
  ListChecks,
  MoreVertical,
  X
} from "lucide-react";

import type { FormContent, FormField } from "@/client-api/types/forms.type";
import { CANT_MAKE_IT, reminderText } from "@/lib/bookings";
import { FORM_LIMITS } from "@/lib/forms";
import { cn } from "@/lib/utils";

const WALLPAPER = {
  backgroundImage: "radial-gradient(rgba(17,111,91,0.08) 1px, transparent 1px)",
  backgroundSize: "16px 16px"
};

const optional = (field: FormField) => (field.required ? "" : " (optional)");

function PreviewField({ field }: { field: FormField }) {
  const options = (field.options || []).filter((option) => option.trim());
  if (field.type === "choice" || field.type === "multi_choice") {
    if (field.type === "choice" && options.length > FORM_LIMITS.choiceOptions) {
      return (
        <div className="flex items-center justify-between rounded-md border px-3 py-2 text-slate-500">
          <span className="truncate">
            {field.label}
            {optional(field)}
          </span>
          <ChevronDown className="size-4 shrink-0" />
        </div>
      );
    }
    return (
      <div className="space-y-1.5">
        <p className="font-medium text-slate-800">
          {field.label}
          {optional(field)}
        </p>
        {options.map((option, index) => (
          <div key={`${option}-${index}`} className="flex items-center gap-2">
            <span
              className={cn(
                "size-4 shrink-0 border border-slate-400",
                field.type === "choice" ? "rounded-full" : "rounded-sm"
              )}
            />
            <span className="break-words">{option}</span>
          </div>
        ))}
      </div>
    );
  }
  if (field.type === "consent") {
    return (
      <div className="flex items-start gap-2">
        <span className="mt-0.5 size-4 shrink-0 rounded-sm border border-slate-400" />
        <span className="break-words">
          {field.label}
          {optional(field)}
        </span>
      </div>
    );
  }
  return (
    <div className="space-y-1">
      <div
        className={cn(
          "flex items-start justify-between gap-2 rounded-md border px-3 py-2 text-slate-500",
          field.type === "long_text" && "min-h-16"
        )}
      >
        <span className="truncate">
          {field.label}
          {optional(field)}
        </span>
        {field.type === "date" && <CalendarDays className="size-4 shrink-0" />}
      </div>
      {field.helperText?.trim() && (
        <p className="px-1 text-[11px] text-slate-500">{field.helperText}</p>
      )}
    </div>
  );
}

function PreviewPicker({
  label,
  icon = false
}: {
  label: string;
  icon?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-slate-500">
      <span className="truncate">{label}</span>
      {icon ? (
        <CalendarDays className="size-4 shrink-0" />
      ) : (
        <ChevronDown className="size-4 shrink-0" />
      )}
    </div>
  );
}

/** What {booking} becomes, for the preview. */
const sampleBooking = (booking: NonNullable<FormContent["booking"]>) =>
  booking.mode === "table"
    ? "Sat 14 Dec, 7:30 pm, 4 people"
    : `${booking.services[0]?.name.trim() || "Appointment"}, Sat 14 Dec, 5:30 pm`;

/** A booking form's own questions, before the others. */
function BookingPickers({
  booking
}: {
  booking: NonNullable<FormContent["booking"]>;
}) {
  const isTable = booking.mode === "table";
  return (
    <>
      {!isTable && booking.services.length > 1 && (
        <PreviewPicker label="Service" />
      )}
      <PreviewPicker label="Day" icon />
      <PreviewPicker label="Time (only free times)" />
      {isTable && <PreviewPicker label="How many people" />}
    </>
  );
}

/**
 * What the customer sees: the chat message with its button, the form
 * itself (title bar, intro, fields, the button at the bottom) and the
 * thank-you message. Empty texts show what the backend would use.
 */
export function FormPreview({ content }: { content: FormContent }) {
  const messageText =
    content.messageText.trim() || "Please fill in this short form.";
  const buttonText = content.buttonText.trim() || "Fill in";
  const submitText = content.submitText.trim() || "Send";
  const thankYouText = content.booking
    ? content.thankYouText.replaceAll(
        "{booking}",
        sampleBooking(content.booking)
      )
    : content.thankYouText;

  return (
    <div className="space-y-4">
      <section>
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">
          In the chat
        </p>
        <div className="rounded-lg bg-[#efeae2] p-3" style={WALLPAPER}>
          <div className="max-w-[260px] rounded-lg rounded-tl-none bg-white p-2 text-[13px] leading-5 text-slate-900 shadow-xs">
            <p className="whitespace-pre-wrap break-words">{messageText}</p>
            <div className="-mx-2 mt-2 flex items-center justify-center gap-1.5 border-t px-2 pt-2 font-medium text-sky-600">
              <ListChecks className="size-4" />
              {buttonText}
            </div>
          </div>
        </div>
      </section>

      <section>
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">
          The form
        </p>
        <div
          className="overflow-hidden rounded-xl border bg-white text-[13px] leading-5 text-slate-900 shadow-xs"
          aria-label="Form preview"
        >
          <div className="flex items-center gap-3 border-b px-3 py-2.5 text-slate-600">
            <X className="size-4 shrink-0" />
            <p className="min-w-0 flex-1 truncate text-center text-sm font-semibold text-slate-900">
              {content.title.trim() || "Title"}
            </p>
            <MoreVertical className="size-4 shrink-0" />
          </div>
          <div className="space-y-3 p-3">
            {content.intro.trim() && (
              <p className="whitespace-pre-wrap break-words text-slate-700">
                {content.intro}
              </p>
            )}
            {content.booking && <BookingPickers booking={content.booking} />}
            {content.fields.map((field, index) => (
              <PreviewField key={field.key || index} field={field} />
            ))}
          </div>
          <div className="border-t p-3">
            <div className="truncate rounded-full bg-[#1daa61] py-2 text-center text-sm font-semibold text-white">
              {submitText}
            </div>
          </div>
        </div>
      </section>

      {content.thankYouText.trim() && (
        <section>
          <p className="mb-1.5 text-xs font-medium text-muted-foreground">
            After they send it
          </p>
          <div className="rounded-lg bg-[#efeae2] p-3" style={WALLPAPER}>
            <div className="max-w-[260px] rounded-lg rounded-tl-none bg-white p-2 text-[13px] leading-5 whitespace-pre-wrap break-words text-slate-900 shadow-xs">
              {thankYouText}
            </div>
          </div>
        </section>
      )}

      {content.booking && (content.booking.reminderHoursBefore ?? 24) > 0 && (
        <section>
          <p className="mb-1.5 text-xs font-medium text-muted-foreground">
            Before the booking (
            {content.booking.reminderHoursBefore === 2
              ? "2 hours before"
              : "1 day before"}
            )
          </p>
          <div className="rounded-lg bg-[#efeae2] p-3" style={WALLPAPER}>
            <div className="max-w-[260px] rounded-lg rounded-tl-none bg-white p-2 text-[13px] leading-5 text-slate-900 shadow-xs">
              <p className="whitespace-pre-wrap break-words">
                {reminderText("Emma", sampleBooking(content.booking))}
              </p>
              <div className="-mx-2 mt-2 border-t px-2 pt-2 text-center font-medium text-sky-600">
                {CANT_MAKE_IT}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
