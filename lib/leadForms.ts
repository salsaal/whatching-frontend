// Meta lead forms: the launch switch and the words around them. Pure and
// tested (the server's own sentences are shown as given).

import type {
  LeadForm,
  LeadPageChoice,
  LeadStatus
} from "@/client-api/types/leadForms.type";
import type { DripSendWindow } from "@/client-api/types/drips.type";
import { isAnyTime, sendHoursWords } from "@/lib/drips";

/**
 * The Facebook login setup for lead forms: the server's `loginConfigId`
 * first (live), else NEXT_PUBLIC_META_LEAD_FORMS_CONFIG_ID (dev). Empty
 * means the whole feature stays hidden (tab, drip start, contact card).
 * The env is read when called, so tests can set it.
 */
export const leadFormsLoginId = (serverId?: string | null) =>
  (serverId || "").trim() ||
  (process.env.NEXT_PUBLIC_META_LEAD_FORMS_CONFIG_ID || "").trim();

export const LEAD_FORMS_TAB = "lead-forms";
export const LEAD_FORMS_HREF = `/campaigns?tab=${LEAD_FORMS_TAB}`;

export const LOCKED_TEXT = "Lead forms are part of every paid plan.";

/** The drip builder's rule, from the server's number of days. */
export const leadDripRule = (days = 7) =>
  `Only leads from the last ${days} ${days === 1 ? "day" : "days"}. Past leads you import don't join.`;

export const importText = (max = 5000) =>
  `Adds up to ${max.toLocaleString("en-IN")} past leads as contacts. They don't get automatic messages.`;

/** The dialog after connecting, shown when at least one Page failed. */
export const pageResultsText = (results: { connected: boolean }[]) => {
  if (results.some((result) => result.connected))
    return {
      title: "Some Pages weren't connected",
      description: "The others are connected."
    };
  return {
    title:
      results.length === 1
        ? "Your Page wasn't connected"
        : "Your Pages weren't connected",
    description: "See why below."
  };
};

/** Why a Page can't be chosen; null when it can. */
export const pageChoiceProblem = (page: LeadPageChoice) => {
  if (page.connected) return "Already connected";
  if (page.connectedElsewhere)
    return "Connected to another Whatching workspace";
  if (!page.canReadLeads)
    return "Your Facebook account can't see this Page's leads";
  return null;
};

export const disconnectText = (pageName: string) =>
  `Stop getting leads from ${pageName}? Contacts already added stay.`;

/** The status filter, in the order a person looks for them. */
export const LEAD_STATUS_FILTERS: Array<{
  value: LeadStatus | "all";
  label: string;
}> = [
  { value: "all", label: "All leads" },
  { value: "added", label: "Added" },
  { value: "waiting", label: "Waiting" },
  { value: "check_phone", label: "Check the phone number" },
  { value: "no_phone", label: "No phone number" },
  { value: "failed", label: "Couldn't be read" },
  { value: "received", label: "Being added" },
  { value: "skipped", label: "Skipped" }
];

/** "Spring offer", or the form's state when it isn't taking leads. */
export const formStateNote = (form: LeadForm) => {
  if (form.missing) return "Deleted in Facebook";
  if (form.metaStatus && form.metaStatus !== "ACTIVE") {
    const word = form.metaStatus.toLowerCase().replace(/_/g, " ");
    return word.charAt(0).toUpperCase() + word.slice(1);
  }
  return null;
};

/** "Waiting for a plan: 12 leads", for the button beside it. */
export const waitingLine = (waiting: number) =>
  `${waiting.toLocaleString("en-IN")} ${waiting === 1 ? "lead is" : "leads are"} waiting to be added.`;

/** A new drip that starts on this form. */
export const newLeadDripHref = (formId: string) =>
  `/drips/new?trigger=lead_form&form=${encodeURIComponent(formId)}`;

// ---- The form's "Welcome message" (store pass 2, L2) -----------------------

/**
 * The dialog's one line of help. Welcome messages go out any time (18 Dec);
 * the sending hours are named only if a welcome still has some.
 */
export const welcomeHelpLine = (window?: Partial<DripSendWindow> | null) =>
  !window || isAnyTime(window)
    ? "Every new lead from this form gets this message right away."
    : `Every new lead from this form gets this message right away, during your sending hours (${sendHoursWords(window)}).`;

export const WELCOME_CONSENT_TEXT =
  "People who fill this form agreed to get WhatsApp messages from us.";

export const WELCOME_OFF_TEXT =
  "New leads from this form won't get the welcome message, and messages not sent yet won't go out.";

/** "+ 1 follow-up", "+ 3 follow-ups"; empty for none. */
export const welcomeFollowUpsText = (count: number) =>
  count > 0 ? `+ ${count} ${count === 1 ? "follow-up" : "follow-ups"}` : "";

// ---- The short words of the compact tab (31 Dec) ---------------------------

export const PAGES_INTRO_TEXT =
  "Leads from your Facebook and Instagram forms arrive here as WhatsApp contacts.";

/** A lead's status in a word or two, for its row; the server's sentence is in the details. */
export const LEAD_STATUS_SHORT: Record<LeadStatus, string> = {
  added: "Added",
  waiting: "Waiting",
  check_phone: "Check phone",
  no_phone: "No phone",
  failed: "Couldn't read",
  received: "Adding",
  skipped: "Skipped"
};

/** "7 leads". */
export const leadCountText = (count: number) =>
  `${count.toLocaleString("en-IN")} ${count === 1 ? "lead" : "leads"}`;

/** The Forms header's warnings, only for what needs a look. */
export const leadWarningChips = (counts: {
  checkPhone: number;
  failed: number;
}) =>
  [
    counts.checkPhone > 0 &&
      `${counts.checkPhone.toLocaleString("en-IN")} ${counts.checkPhone === 1 ? "needs" : "need"} a phone check`,
    counts.failed > 0 &&
      `${counts.failed.toLocaleString("en-IN")} couldn't be read`
  ].filter((chip): chip is string => Boolean(chip));
