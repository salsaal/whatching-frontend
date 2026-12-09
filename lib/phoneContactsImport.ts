// The per-number switch for contacts saved in the WhatsApp Business app on
// the phone (backend ae061dc). Customers never see "coexistence" or "sync".

import type { WhatsAppPhoneNumber } from "@/client-api/types/organizations.type";

export const PHONE_CONTACTS_IMPORT_LABEL =
  "Import contacts saved on your phone";
export const PHONE_CONTACTS_IMPORT_HELP =
  "Contacts from your phone join your sending list and count toward your plan. You can turn this off for each number. Messages you send from the phone still show in your inbox.";
export const PHONE_CONTACTS_STOP_TITLE = "Stop importing phone contacts?";
export const PHONE_CONTACTS_STOP_TEXT =
  "New contacts you save on your phone won't be added to Whatching. Contacts already here stay. If you turn it back on later, only new changes come in.";

/** Only numbers linked to the WhatsApp Business app, on a backend that has it. */
export const showsPhoneContactsImport = (
  number: Pick<
    WhatsAppPhoneNumber,
    "coexistenceEnabled" | "phoneContactsImport"
  >
) =>
  Boolean(number.coexistenceEnabled) &&
  typeof number.phoneContactsImport === "boolean";

/** Turned off for this number (missing means an older backend: still on). */
export const isPhoneContactsImportOff = (
  number: Pick<WhatsAppPhoneNumber, "phoneContactsImport">
) => number.phoneContactsImport === false;
