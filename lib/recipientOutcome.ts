// What happened to one broadcast recipient, in plain words. Used by the
// details page (KPIs, reasons card, recipient table) and anywhere else a
// recipient status or Meta error code is shown.

import { formatWhen } from "@/lib/displayFormat";

export type OutcomeTone = "green" | "blue" | "grey" | "amber" | "red";

export interface RecipientOutcome {
  label: string;
  /** Sub-line or tooltip; empty when the label says it all. */
  explanation: string;
  tone: OutcomeTone;
}

// The backend skips a broadcast recipient without a phone number (a
// WhatsApp customer who only shared a username) with this reason.
const NO_PHONE_REASON = /does not have a whatsapp phone number/i;

/** True for the backend's "no phone number" skip reason. */
export const isNoPhoneSkipReason = (message?: string | null) =>
  Boolean(message && NO_PHONE_REASON.test(message));

export const NO_PHONE_SKIP_EXPLANATION =
  "Not sent: this customer hasn't shared their phone number.";

// A 131049 (per-person marketing limit) recipient is retried up to twice,
// a day apart (backend 69ff1b6); each try is 24h10m after its deferral.
const ENGAGEMENT_RETRY_DELAY_MS = (24 * 60 + 10) * 60 * 1000;

export const describeRecipientOutcome = ({
  status,
  errorCode,
  errorMessage,
  deferredAt,
  engagementRetryCount
}: {
  status?: string | null;
  errorCode?: string | number | null;
  errorMessage?: string | null;
  deferredAt?: string | null;
  /** Which of the two marketing-limit retries is waiting (1 or 2). */
  engagementRetryCount?: number | null;
}): RecipientOutcome => {
  const code = errorCode ? String(errorCode) : "";
  switch (status) {
    case "read":
      return { label: "Read", explanation: "", tone: "green" };
    case "delivered":
      return { label: "Delivered", explanation: "", tone: "green" };
    case "sent":
      return {
        label: "Sent",
        explanation: "Waiting for the phone to confirm delivery",
        tone: "blue"
      };
    case "queued":
    case "pending":
      return { label: "Queued", explanation: "", tone: "grey" };
    case "deferred": {
      if (code === "131049") {
        const retryAt = deferredAt
          ? new Date(new Date(deferredAt).getTime() + ENGAGEMENT_RETRY_DELAY_MS)
          : null;
        const attempt =
          engagementRetryCount === 1 || engagementRetryCount === 2
            ? ` (try ${engagementRetryCount} of 2)`
            : "";
        return {
          label: "Waiting to retry",
          explanation: retryAt
            ? `Meta limited marketing to this person. Retrying on ${formatWhen(retryAt)}${attempt}`
            : `Meta limited marketing to this person. Retrying in about a day${attempt}`,
          tone: "amber"
        };
      }
      return {
        label: "Waiting",
        explanation: "Paused by the messaging limit; resumes automatically",
        tone: "amber"
      };
    }
    case "failed":
      switch (code) {
        case "131049":
          return {
            label: "Limited by Meta",
            explanation:
              "Meta limits marketing messages per person, especially people who haven't replied recently",
            tone: "red"
          };
        case "131050":
          return {
            label: "Marketing turned off",
            explanation:
              "This person turned off your marketing messages in WhatsApp",
            tone: "red"
          };
        case "131026":
          return {
            label: "Can't receive",
            explanation: "This number can't receive WhatsApp messages",
            tone: "red"
          };
        case "130472":
          return {
            label: "Held back by Meta",
            explanation: "Part of a Meta experiment; not delivered",
            tone: "red"
          };
        case "131042":
          return {
            label: "Payment issue",
            explanation: "Add a payment method for this WhatsApp account",
            tone: "red"
          };
        default:
          return {
            label: "Couldn't deliver",
            explanation: errorMessage || "Meta didn't deliver this message",
            tone: "red"
          };
      }
    case "skipped":
      return {
        label: "Skipped",
        explanation: isNoPhoneSkipReason(errorMessage)
          ? NO_PHONE_SKIP_EXPLANATION
          : errorMessage || "",
        tone: "grey"
      };
    case "canceled":
      return { label: "Cancelled", explanation: "", tone: "grey" };
    default:
      return {
        label: status
          ? status.charAt(0).toUpperCase() + status.slice(1)
          : "Unknown",
        explanation: errorMessage || "",
        tone: "grey"
      };
  }
};

export const outcomeToneClass: Record<OutcomeTone, string> = {
  green: "bg-emerald-50 text-emerald-700",
  blue: "bg-sky-50 text-sky-700",
  grey: "bg-slate-100 text-slate-600",
  amber: "bg-amber-50 text-amber-800",
  red: "bg-red-50 text-red-700"
};
