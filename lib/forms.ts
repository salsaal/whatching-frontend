// WhatsApp Forms: the rules for what a form can hold (the backend's
// formDefinition.ts, with its words, so the editor can say a problem
// before saving), and how a form's state reads. The backend is the final
// check. Pure and tested.

import type { ChatMessage } from "@/client-api/types/chat.type";
import type {
  FormContent,
  FormField,
  FormFieldType,
  FormKind,
  WhatsAppForm
} from "@/client-api/types/forms.type";
import type { WhatsAppPhoneNumber } from "@/client-api/types/organizations.type";
import { bookingProblems, bookingSettingsOf } from "@/lib/bookings";
import { formatCount } from "@/lib/displayFormat";

export const FORM_LIMITS = {
  fields: 20,
  name: 60,
  title: 30,
  intro: 1024,
  submitText: 35,
  buttonText: 20,
  messageText: 1024,
  thankYouText: 1024,
  helperText: 80,
  option: 30,
  choiceOptions: 20,
  dropdownOptions: 200,
  consentFields: 5,
  tags: 10
} as const;

/** The field types, in the order the picker shows them. */
export const FIELD_TYPES: Array<{ type: FormFieldType; label: string }> = [
  { type: "name", label: "Name" },
  { type: "short_text", label: "Short answer" },
  { type: "long_text", label: "Long answer" },
  { type: "phone", label: "Phone number" },
  { type: "email", label: "Email" },
  { type: "number", label: "Number" },
  { type: "date", label: "Date" },
  { type: "choice", label: "One choice" },
  { type: "multi_choice", label: "Several choices" },
  { type: "consent", label: "Agree box" }
];

export const fieldTypeLabel = (type: FormFieldType) =>
  FIELD_TYPES.find((item) => item.type === type)?.label || type;

export const hasChoices = (type: FormFieldType) =>
  type === "choice" || type === "multi_choice";

/** A hint under the box: text fields only. */
export const canHaveHint = (type: FormFieldType) =>
  ["name", "short_text", "long_text", "phone", "email", "number"].includes(
    type
  );

/** How long a field's label can be (WhatsApp's limit for that kind). */
export const labelLimit = (field: Pick<FormField, "type" | "options">) => {
  switch (field.type) {
    case "choice":
      return (field.options?.length || 0) > FORM_LIMITS.choiceOptions ? 20 : 30;
    case "multi_choice":
      return 30;
    case "date":
      return 40;
    case "consent":
      return 120;
    default:
      return 20;
  }
};

/** A choice field picks from a list once it has more than 20 choices. */
export const choiceLimit = (type: FormFieldType) =>
  type === "choice" ? FORM_LIMITS.dropdownOptions : FORM_LIMITS.choiceOptions;

const DEFAULT_LABEL: Record<FormFieldType, string> = {
  name: "Your name",
  short_text: "Your answer",
  long_text: "Anything to add?",
  phone: "Phone number",
  email: "Email",
  number: "Number",
  date: "Date",
  choice: "Pick one",
  multi_choice: "Pick any",
  consent: "I agree to be contacted"
};

/** A new field of this type, ready to edit (the backend makes its key). */
export const newField = (type: FormFieldType): FormField => ({
  type,
  label: DEFAULT_LABEL[type],
  required: type !== "long_text",
  ...(hasChoices(type) ? { options: ["Option 1", "Option 2"] } : {})
});

/** Another type for the same field: keeps the label, choices when it can. */
export const changeFieldType = (
  field: FormField,
  type: FormFieldType
): FormField => ({
  ...(field.key ? { key: field.key } : {}),
  type,
  label: field.label,
  required: field.required,
  ...(hasChoices(type)
    ? {
        options: field.options?.length
          ? field.options
          : ["Option 1", "Option 2"]
      }
    : {}),
  ...(canHaveHint(type) && field.helperText
    ? { helperText: field.helperText }
    : {})
});

/** Whether field `index` can become this type (one name, 5 agree boxes). */
export const canChangeFieldType = (
  fields: FormField[],
  index: number,
  type: FormFieldType
) => {
  const others = fields.filter((_, at) => at !== index);
  if (type === "name") return !others.some((field) => field.type === "name");
  if (type === "consent") {
    return (
      others.filter((field) => field.type === "consent").length <
      FORM_LIMITS.consentFields
    );
  }
  return true;
};

/** Whether another field of this type can be added. */
export const canAddFieldType = (fields: FormField[], type: FormFieldType) => {
  if (fields.length >= FORM_LIMITS.fields) return false;
  if (type === "name") return !fields.some((field) => field.type === "name");
  if (type === "consent") {
    return (
      fields.filter((field) => field.type === "consent").length <
      FORM_LIMITS.consentFields
    );
  }
  return true;
};

/** The editable part of a form, as PATCH takes it. */
export const formContentOf = (form: FormContent): FormContent => ({
  name: form.name,
  title: form.title,
  intro: form.intro || "",
  fields: form.fields.map(
    ({ key, type, label, required, options, helperText }) => ({
      ...(key ? { key } : {}),
      type,
      label,
      required,
      ...(hasChoices(type) ? { options: options || [] } : {}),
      ...(canHaveHint(type) && helperText ? { helperText } : {})
    })
  ),
  submitText: form.submitText,
  buttonText: form.buttonText,
  messageText: form.messageText,
  thankYouText: form.thankYouText,
  addTags: form.addTags || [],
  ...(form.booking ? { booking: bookingSettingsOf(form.booking) } : {})
});

const clean = (value?: string | null) => (value || "").trim();

const tooLong = (what: string, value: string, max: number) =>
  value.length > max
    ? `${what} can be at most ${max} characters (now ${value.length}).`
    : null;

/**
 * What's wrong with a form, first problem first, in the backend's words
 * (formDefinition.ts normalizeFormContent). Empty when it can be saved.
 */
export const formProblems = (content: FormContent): string[] => {
  const problems: string[] = [];
  const name = clean(content.name);
  const title = clean(content.title);
  if (!name) problems.push("Give the form a name.");
  if (!title) {
    problems.push(
      "Give the form a title. Customers see it at the top of the form."
    );
  }
  const lengths: Array<[string, string, number]> = [
    ["The name", name, FORM_LIMITS.name],
    ["The title", title, FORM_LIMITS.title],
    ["The intro", clean(content.intro), FORM_LIMITS.intro],
    ["The send button", clean(content.submitText), FORM_LIMITS.submitText],
    ["The fill-in button", clean(content.buttonText), FORM_LIMITS.buttonText],
    ["The message", clean(content.messageText), FORM_LIMITS.messageText],
    [
      "The thank-you message",
      clean(content.thankYouText),
      FORM_LIMITS.thankYouText
    ]
  ];
  for (const [what, value, max] of lengths) {
    const problem = tooLong(what, value, max);
    if (problem) problems.push(problem);
  }
  if (/\p{Extended_Pictographic}/u.test(content.buttonText || "")) {
    problems.push("The fill-in button can’t have emoji.");
  }

  const fields = content.fields || [];
  if (!fields.length) problems.push("Add at least one field.");
  if (fields.length > FORM_LIMITS.fields) {
    problems.push(`A form can have at most ${FORM_LIMITS.fields} fields.`);
  }
  fields.forEach((field, index) => {
    const label = clean(field.label);
    if (!label) {
      problems.push(`Field ${index + 1} needs a label.`);
      return;
    }
    const options = hasChoices(field.type)
      ? (field.options || []).map(clean).filter(Boolean)
      : undefined;
    if (options) {
      const max = choiceLimit(field.type);
      if (options.length < 2) {
        problems.push(`"${label}" needs at least 2 choices.`);
      }
      if (options.length > max) {
        problems.push(`"${label}" can have at most ${max} choices.`);
      }
      const long = options.find((option) => option.length > FORM_LIMITS.option);
      if (long) {
        problems.push(
          `The choice "${long}" can be at most ${FORM_LIMITS.option} characters.`
        );
      }
      if (
        new Set(options.map((option) => option.toLowerCase())).size !==
        options.length
      ) {
        problems.push(`"${label}" has the same choice twice.`);
      }
    }
    const maxLabel = labelLimit({ type: field.type, options });
    if (label.length > maxLabel) {
      problems.push(
        `The label "${label}" can be at most ${maxLabel} characters (now ${label.length}).`
      );
    }
    const hint = tooLong(
      `The hint for "${label}"`,
      clean(field.helperText),
      FORM_LIMITS.helperText
    );
    if (hint) problems.push(hint);
  });
  if (
    fields.filter((field) => field.type === "consent").length >
    FORM_LIMITS.consentFields
  ) {
    problems.push(
      `A form can have at most ${FORM_LIMITS.consentFields} agree boxes.`
    );
  }
  if (fields.filter((field) => field.type === "name").length > 1) {
    problems.push("A form can have one name field.");
  }
  if ((content.addTags || []).length > FORM_LIMITS.tags) {
    problems.push(`Add at most ${FORM_LIMITS.tags} tags.`);
  }
  if (content.booking) problems.push(...bookingProblems(content.booking));
  return problems;
};

// ---- WhatsApp numbers ---------------------------------------------------------

/**
 * The number(s) on a WhatsApp account, as people know it: "+91 98765
 * 43210". The account's own ID is never shown.
 */
export const numbersOnAccount = (
  wabaId: string,
  numbers: Pick<WhatsAppPhoneNumber, "wabaId" | "displayPhoneNumber">[]
) => {
  const shown = numbers
    .filter((number) => number.wabaId === wabaId && number.displayPhoneNumber)
    .map((number) => number.displayPhoneNumber as string);
  return shown.length ? shown.join(", ") : "another WhatsApp number";
};

// ---- How a form reads -----------------------------------------------------------

export type FormChip = {
  label: string;
  tone: "neutral" | "green" | "amber";
};

/** Draft · Ready · "Not ready on +91 98…" · "Changes not published" · Retired. */
export const formStatusChips = (
  form: Pick<
    WhatsAppForm,
    "status" | "hasUnpublishedChanges" | "readyEverywhere" | "notReadyOn"
  >,
  numberName: (wabaId: string) => string
): FormChip[] => {
  if (form.status === "retired") return [{ label: "Retired", tone: "neutral" }];
  if (form.status === "draft") return [{ label: "Draft", tone: "neutral" }];
  const chips: FormChip[] = [];
  if (form.notReadyOn.length) {
    chips.push({
      label: `Not ready on ${form.notReadyOn.map(numberName).join(", ")}`,
      tone: "amber"
    });
  } else {
    chips.push({
      label: form.readyEverywhere ? "Ready" : "Published",
      tone: "green"
    });
  }
  if (form.hasUnpublishedChanges) {
    chips.push({ label: "Changes not published", tone: "amber" });
  }
  return chips;
};

const dayMonth = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short"
});
const dayMonthYear = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric"
});

/** "today", "yesterday", "3 Dec" (with the year when it isn't this year). */
export const dayWord = (value: string, now = new Date()) => {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const startOf = (day: Date) =>
    new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(date)) / 86_400_000);
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  return date.getFullYear() === now.getFullYear()
    ? dayMonth.format(date)
    : dayMonthYear.format(date);
};

/** "12 answers · last today", or "No answers yet". */
export const answersLine = (
  form: Pick<WhatsAppForm, "responseCount" | "lastResponseAt">,
  now = new Date()
) => {
  const count = form.responseCount || 0;
  if (!count) return "No answers yet";
  const last = form.lastResponseAt ? dayWord(form.lastResponseAt, now) : "";
  return `${formatCount(count)} answer${count === 1 ? "" : "s"}${last ? ` · last ${last}` : ""}`;
};

/** "Used by: appointment_offer, diwali_offer", or "" when no template uses it. */
export const usedByLine = (form: Pick<WhatsAppForm, "usedByTemplates">) =>
  form.usedByTemplates?.length
    ? `Used by: ${form.usedByTemplates.join(", ")}`
    : "";

/** Can be sent in a chat on this WhatsApp account (its wabaId). */
export const isReadyOn = (
  form: Pick<WhatsAppForm, "status" | "notReadyOn" | "readyEverywhere">,
  wabaId?: string | null
) =>
  form.status === "published" &&
  (wabaId ? !form.notReadyOn.includes(wabaId) : form.readyEverywhere);

// ---- In a chat -------------------------------------------------------------------

export type ChatForm = {
  formId: string;
  name: string;
  /** Set when the customer filled it in. */
  answers?: Array<{ label: string; value: string }>;
};

/** The form a chat message sent, or the one the customer filled in. */
export const formOfMessage = (message: ChatMessage): ChatForm | null => {
  const raw = (message.form ?? message.payload?.form) as
    | Partial<ChatForm>
    | null
    | undefined;
  if (!raw || typeof raw !== "object" || !raw.formId) return null;
  return {
    formId: String(raw.formId),
    name: typeof raw.name === "string" && raw.name ? raw.name : "Form",
    ...(Array.isArray(raw.answers)
      ? {
          answers: raw.answers.map((answer) => ({
            label: String(answer?.label ?? ""),
            value:
              answer?.value === undefined || answer?.value === null
                ? ""
                : String(answer.value)
          }))
        }
      : {})
  };
};

/** The button on a sent form's message ("Fill in"). */
export const formButtonOf = (message: ChatMessage) => {
  const interactive = message.payload?.interactive as
    | { action?: { parameters?: { flow_cta?: unknown } } }
    | undefined;
  const cta = interactive?.action?.parameters?.flow_cta;
  return typeof cta === "string" && cta.trim() ? cta : "Fill in";
};

/** Table and appointment forms: they keep bookings, not just answers. */
export const isBookingForm = (form: { kind: FormKind; isBooking?: boolean }) =>
  Boolean(
    form.isBooking ||
      form.kind === "table_booking" ||
      form.kind === "appointment_booking"
  );

const STATUS_ORDER: Record<string, number> = {
  published: 0,
  draft: 1,
  retired: 2
};

/**
 * The Forms grid's order: live forms first, booking forms first among
 * them (reception opens those daily), then drafts, then retired ones.
 * Otherwise as the server sent them.
 */
export const formsInGridOrder = <
  T extends { kind: FormKind; status: string; isBooking?: boolean }
>(
  forms: T[]
) =>
  forms
    .map((form, index) => ({ form, index }))
    .sort(
      (a, b) =>
        (STATUS_ORDER[a.form.status] ?? 1) -
          (STATUS_ORDER[b.form.status] ?? 1) ||
        Number(isBookingForm(b.form)) - Number(isBookingForm(a.form)) ||
        a.index - b.index
    )
    .map(({ form }) => form);
