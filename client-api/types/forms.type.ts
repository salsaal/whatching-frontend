// WhatsApp Forms (backend docs/WHATSAPP_FORMS_FRONTEND_SPEC.md): short
// forms customers fill in inside WhatsApp.

import type { BookingSettings } from "./bookings.type";

export type FormFieldType =
  | "name"
  | "short_text"
  | "long_text"
  | "phone"
  | "email"
  | "number"
  | "date"
  | "choice"
  | "multi_choice"
  | "consent";

export type FormKind =
  | "callback"
  | "appointment"
  | "feedback"
  | "blank"
  /** Booking forms show only free times (live from our server). */
  | "table_booking"
  | "appointment_booking";

export type FormStatus = "draft" | "published" | "retired";

export interface FormField {
  /** Made by the backend from the label; answers are saved under it. */
  key?: string;
  type: FormFieldType;
  /** "One choice", from the backend. */
  typeLabel?: string;
  label: string;
  required: boolean;
  /** One choice and Several choices only. */
  options?: string[];
  /** A hint under text fields. */
  helperText?: string;
}

/** What can be edited (PATCH /forms/:id). */
export interface FormContent {
  name: string;
  title: string;
  intro: string;
  fields: FormField[];
  /** The button at the bottom of the form. */
  submitText: string;
  /** The button on the chat message that opens the form. */
  buttonText: string;
  messageText: string;
  /** Empty: no thank-you message. */
  thankYouText: string;
  addTags: string[];
  /** Booking forms only: hours, services or tables, and the rest. */
  booking?: BookingSettings | null;
}

export interface WhatsAppForm extends FormContent {
  id: string;
  kind: FormKind;
  /** A table or appointment booking form (has booking settings). */
  isBooking?: boolean;
  status: FormStatus;
  /** Edited since published: customers still get the old one. */
  hasUnpublishedChanges: boolean;
  /** Ready on every WhatsApp account the workspace sends from. */
  readyEverywhere: boolean;
  /** Published, but not on these WhatsApp accounts (wabaIds) yet. */
  notReadyOn: string[];
  publishErrors: Array<{ wabaId: string; message: string }>;
  responseCount: number;
  lastResponseAt: string | null;
  /** Templates with a "Fill in a form" button that opens it. */
  usedByTemplates?: string[];
  /**
   * Meta's IDs for this form, one per WhatsApp account, to name the form
   * behind a template button read back from Meta (its flow_id).
   */
  metaFlowIds?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface ReadyMadeForm
  extends Omit<FormContent, "addTags" | "booking"> {
  kind: FormKind;
}

export interface FormsListResponse {
  status: string;
  data: { forms: WhatsAppForm[]; enabledForPlan: boolean };
}

export interface ReadyMadeFormsResponse {
  status: string;
  data: { readyMade: ReadyMadeForm[] };
}

export interface FormResponse {
  status: string;
  message?: string;
  data: { form: WhatsAppForm };
}

export interface PublishFormResponse {
  status: string;
  /** "Your form is ready to send.", or which accounts failed. */
  message?: string;
  data: {
    form: WhatsAppForm;
    results: Array<{ wabaId: string; ok: boolean; error?: string }>;
  };
}

export interface FormAnswerRow {
  id: string;
  receivedAt: string;
  contact: { id: string; name: string; phone: string | null } | null;
  conversationId: string | null;
  answers: Array<{ key: string; label: string; value: string }>;
}

export interface FormAnswersResponse {
  status: string;
  data: {
    form: {
      id: string;
      name: string;
      fields: Array<{ key: string; label: string; type: FormFieldType }>;
    };
    responses: FormAnswerRow[];
    hasMore: boolean;
    nextCursor: string | null;
  };
}
