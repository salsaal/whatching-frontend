// The Contacts page's rules in one place: what each contact's broadcast
// status says, how an import file is read and sent, and the filter the
// list, the export and "all matching" actions share.

import type {
  ContactFilter,
  ImportSkipReason,
  ImportSubscribersResponse,
  Subscriber,
  SubscriberPayload
} from "@/client-api/types/subscribers.type";
import type { Tag } from "@/client-api/types/tags.type";
import { formatCount } from "@/lib/displayFormat";
import {
  contactFullName,
  formatPhoneNumber,
  formatWhatsAppUsername
} from "@/lib/inbox";

// ---- Who the contact is -------------------------------------------------

/** Name, else @username, else the number, else @instagram, else null. */
export const contactTitle = (contact: Subscriber) =>
  contactFullName(contact) ||
  formatWhatsAppUsername(contact.whatsappUsername) ||
  formatPhoneNumber(contact.phoneNumber) ||
  (contact.instagramUsername ? `@${contact.instagramUsername}` : null);

/**
 * The line under the name: the number (or WhatsApp username) and the
 * Instagram handle, leaving out whatever the title already shows.
 */
export const contactSubtitle = (contact: Subscriber) => {
  const title = contactTitle(contact);
  const whatsapp =
    formatPhoneNumber(contact.phoneNumber) ||
    formatWhatsAppUsername(contact.whatsappUsername);
  const instagram = contact.instagramUsername
    ? `@${contact.instagramUsername}`
    : null;
  return [whatsapp, instagram]
    .filter((part): part is string => Boolean(part) && part !== title)
    .join(" · ");
};

// ---- Broadcasts column ----------------------------------------------------

export type BroadcastStatusKey =
  | "included"
  | "list_full"
  | "opted_out"
  | "excluded"
  | "no_number"
  | "not_on_whatsapp"
  | "offers_stopped"
  | "left_out";

export interface BroadcastStatus {
  key: BroadcastStatusKey;
  label: string;
  tone: "green" | "amber" | "grey";
}

// The backend's reasons for "the list is full" (the plan's broadcast list
// size, not a cap on contacts).
const LIST_FULL_REASONS = new Set([
  "plan_subscriber_capacity",
  "plan_subscriber_limit",
  "awaiting_plan_capacity",
  "less_recent_than_plan_pool"
]);

/**
 * Whether broadcasts and drips reach this contact, as one short label.
 * Follows the server's "Left out" filter: no number, excluded by hand,
 * opted out, or left out for a reason the server gives.
 */
export const contactBroadcastStatus = (
  contact: Pick<
    Subscriber,
    | "phoneNumber"
    | "isOptedIn"
    | "broadcastEligibility"
    | "broadcastEligibilityReason"
    | "broadcastEligibilityMode"
    | "offersStopped"
  >
): BroadcastStatus => {
  const reason = contact.broadcastEligibilityReason || "";
  if (!contact.phoneNumber) {
    return { key: "no_number", label: "No WhatsApp number", tone: "grey" };
  }
  // Set aside (contact limit): kept, doesn't count, no broadcasts or drips.
  if (contact.broadcastEligibilityMode === "excluded") {
    return { key: "excluded", label: "Set aside", tone: "grey" };
  }
  if (!contact.isOptedIn || reason === "opted_out") {
    return { key: "opted_out", label: "Opted out", tone: "grey" };
  }
  if (contact.broadcastEligibility === "retained_only") {
    // No longer sent (9 Dec): kept so an old answer still reads plainly.
    if (LIST_FULL_REASONS.has(reason)) {
      return { key: "list_full", label: "Left out", tone: "grey" };
    }
    if (reason === "not_whatsapp_reachable") {
      return { key: "not_on_whatsapp", label: "Not on WhatsApp", tone: "grey" };
    }
    return { key: "left_out", label: "Left out", tone: "grey" };
  }
  if (contact.offersStopped) {
    return { key: "offers_stopped", label: "Offers stopped", tone: "amber" };
  }
  return { key: "included", label: "Included", tone: "green" };
};

// ---- Header line ----------------------------------------------------------

/** "1,234 contacts · 1,100 get broadcasts" (the second part only with WhatsApp contacts). */
export const contactsSummaryLine = (summary?: {
  total?: number;
  whatsapp?: number;
  broadcastEligible?: number;
}) => {
  if (typeof summary?.total !== "number") return null;
  const contacts = `${formatCount(summary.total)} contact${summary.total === 1 ? "" : "s"}`;
  return typeof summary.broadcastEligible === "number" && summary.whatsapp
    ? `${contacts} · ${formatCount(summary.broadcastEligible)} get broadcasts`
    : contacts;
};

// ---- Tags -----------------------------------------------------------------

/** The person's own tags first, then the ones Whatching adds itself. */
export const orderTags = (tags: Tag[]) => [
  ...tags.filter((tag) => !tag.addedByWhatching),
  ...tags.filter((tag) => tag.addedByWhatching)
];

// ---- Filters --------------------------------------------------------------

/**
 * The list's filter as the bulk action wants it: only set fields, no
 * "all", and never sort or page (the backend's schema is strict).
 */
export const bulkFilterFrom = (filter: ContactFilter) => {
  const out: {
    channel?: "whatsapp" | "instagram";
    tags?: string[];
    q?: string;
    broadcastEligibility?: "eligible" | "retained_only";
    broadcastEligibilityMode?: "auto" | "excluded";
  } = {};
  if (filter.channel && filter.channel !== "all") out.channel = filter.channel;
  if (filter.tags?.length) out.tags = filter.tags;
  if (filter.q?.trim()) out.q = filter.q.trim();
  if (filter.broadcastEligibility && filter.broadcastEligibility !== "all") {
    out.broadcastEligibility = filter.broadcastEligibility;
  }
  if (
    filter.broadcastEligibilityMode &&
    filter.broadcastEligibilityMode !== "all"
  ) {
    out.broadcastEligibilityMode = filter.broadcastEligibilityMode;
  }
  return out;
};

/** Search, channel, tags or the Broadcasts filter (not the tab). */
export const isFiltering = (filter: ContactFilter) =>
  Object.keys(bulkFilterFrom(filter)).some(
    (key) => key !== "broadcastEligibilityMode"
  );

// ---- Import ---------------------------------------------------------------

// Column names people use, written without spaces or case.
const PHONE_COLUMNS = [
  "phone",
  "phonenumber",
  "mobile",
  "mobilenumber",
  "whatsapp",
  "whatsappnumber",
  "number",
  "contactnumber"
];
const FIRST_NAME_COLUMNS = ["firstname", "name", "fullname", "first"];
const LAST_NAME_COLUMNS = ["lastname", "surname", "last"];
const TAG_COLUMNS = ["tags", "tag", "labels"];

const pick = (row: Record<string, unknown>, keys: string[]) => {
  for (const key of keys) {
    const value = row[key];
    if (value !== undefined && value !== null && String(value).trim()) {
      return String(value).trim();
    }
  }
  return "";
};

/**
 * Reads the rows of a spreadsheet. Only a phone number is needed; names
 * and tags are optional. Rows without a number are counted, not sent.
 */
export const readImportRows = (rawRows: Record<string, unknown>[]) => {
  const rows: SubscriberPayload[] = [];
  let withoutNumber = 0;
  for (const raw of rawRows) {
    const row = Object.fromEntries(
      Object.entries(raw).map(([key, value]) => [
        key
          .trim()
          .toLowerCase()
          .replace(/[\s_-]+/g, ""),
        value
      ])
    );
    const phoneNumber = pick(row, PHONE_COLUMNS);
    if (!phoneNumber) {
      // A blank line at the end of a sheet isn't worth mentioning.
      if (Object.values(row).some((value) => String(value ?? "").trim())) {
        withoutNumber += 1;
      }
      continue;
    }
    const firstName = pick(row, FIRST_NAME_COLUMNS);
    const lastName = pick(row, LAST_NAME_COLUMNS);
    const tags = pick(row, TAG_COLUMNS)
      .split(/[,;]/)
      .map((tag) => tag.trim())
      .filter(Boolean);
    rows.push({
      phoneNumber,
      ...(firstName ? { firstName } : {}),
      ...(lastName ? { lastName } : {}),
      ...(tags.length ? { tags } : {})
    });
  }
  return { rows, withoutNumber };
};

/** The backend takes 10,000 rows per request. */
export const IMPORT_BATCH_SIZE = 10_000;

export const importBatches = <T>(rows: T[], size = IMPORT_BATCH_SIZE) => {
  const batches: T[][] = [];
  for (let index = 0; index < rows.length; index += size) {
    batches.push(rows.slice(index, index + size));
  }
  return batches;
};

export interface ImportTotals {
  added: number;
  updated: number;
  skipped: number;
  skippedRows: Array<{ phoneNumber?: string; reason: ImportSkipReason }>;
  contactsAfterImport?: number;
  subscriberLimit?: number | null;
}

/** Adds up the replies for each batch (a check or the real import). */
export const combineImportResults = (
  replies: ImportSubscribersResponse[]
): ImportTotals =>
  replies.reduce<ImportTotals>(
    (totals, reply) => {
      const summary = reply.data.summary;
      return {
        added:
          totals.added +
          (summary.newSubscribers || 0) +
          (summary.reactivatedSubscribers || 0),
        updated: totals.updated + (summary.updatedSubscribers || 0),
        skipped: totals.skipped + (summary.skippedRows?.length || 0),
        skippedRows: [...totals.skippedRows, ...(summary.skippedRows || [])],
        // Each batch counts from what's saved, so add the new ones up.
        contactsAfterImport:
          typeof summary.contactsAfterImport === "number"
            ? (totals.contactsAfterImport ??
                summary.contactsAfterImport -
                  (summary.newSubscribers || 0) -
                  (summary.reactivatedSubscribers || 0)) +
              (summary.newSubscribers || 0) +
              (summary.reactivatedSubscribers || 0)
            : totals.contactsAfterImport,
        subscriberLimit: summary.subscriberLimit ?? totals.subscriberLimit
      };
    },
    { added: 0, updated: 0, skipped: 0, skippedRows: [] }
  );

/** The same words the backend uses, for a result made of several batches. */
export const importResultMessage = ({
  added,
  updated,
  skipped
}: Pick<ImportTotals, "added" | "updated" | "skipped">) => {
  if (added + updated === 1 && skipped === 0) {
    return added === 1 ? "Contact saved." : "Contact updated.";
  }
  const parts = [`${formatCount(added)} new contact${added === 1 ? "" : "s"}`];
  if (updated > 0) parts.push(`updated ${formatCount(updated)}`);
  if (skipped > 0) parts.push(`skipped ${formatCount(skipped)}`);
  return `Imported ${parts.join(", ")}.`;
};

export const IMPORT_SKIP_REASON_TEXT: Record<string, string> = {
  invalid_phone_number: "Not a phone number WhatsApp can use",
  duplicate_in_batch: "In the file more than once",
  missing_phone: "No phone number"
};

export const importSkipReasonText = (reason: string) =>
  IMPORT_SKIP_REASON_TEXT[reason] || "Couldn't be read";

/** Skipped rows grouped by reason, most common first. */
export const skippedByReason = (
  skippedRows: Array<{ reason: string }>,
  withoutNumber = 0
) => {
  const counts = new Map<string, number>();
  if (withoutNumber) counts.set("missing_phone", withoutNumber);
  skippedRows.forEach((row) =>
    counts.set(row.reason, (counts.get(row.reason) || 0) + 1)
  );
  return Array.from(counts.entries())
    .map(([reason, count]) => ({
      reason,
      text: importSkipReasonText(reason),
      count
    }))
    .sort((a, b) => b.count - a.count);
};

/** A small file to copy the columns from. */
export const IMPORT_SAMPLE_CSV =
  'Phone,First name,Last name,Tags\n+44 7700 900123,Emma,Brown,VIP\n+91 98765 43210,Arjun,Mehta,"New lead, Linen Shirt"\n';
