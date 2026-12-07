import type { WhatsAppPhoneNumber } from "@/client-api/types/organizations.type";

/**
 * Templates belong to a WhatsApp Business account, and a number sends only
 * its own account's templates. Most workspaces have one account; these
 * helpers cover the ones whose numbers are on two or more.
 */

const canSend = (number: WhatsAppPhoneNumber) =>
  number.status === "active" && number.connectionStatus === "ready";

/**
 * The numbers to pick templates by, when the workspace's numbers are on
 * two or more accounts. Empty when they share one: then there's nothing
 * to pick and every template list shows as it always has.
 */
export const templateNumberChoices = (numbers: WhatsAppPhoneNumber[]) => {
  const usable = numbers.filter(canSend);
  const accounts = new Set(
    usable.map((number) => number.wabaId).filter(Boolean)
  );
  return accounts.size > 1 ? usable : [];
};

/**
 * Whether a number on `wabaId` can send this template. Unknown on either
 * side counts as a match, so lists don't empty out on partial data.
 */
export const isTemplateForAccount = (
  template: { wabaId?: string },
  wabaId?: string | null
) => !(wabaId && template.wabaId && template.wabaId !== wabaId);

/**
 * The Templates page's query keys. With one account the keys stay as they
 * were (shared with the wizards' lists); a chosen number gets its own.
 */
export const templatesQueryKey = (orgId?: string, phoneNumberId?: string) =>
  phoneNumberId ? ["templates", orgId, phoneNumberId] : ["templates", orgId];

export const templateDraftsQueryKey = (
  orgId?: string,
  phoneNumberId?: string
) =>
  phoneNumberId
    ? ["template-drafts", orgId, phoneNumberId]
    : ["template-drafts", orgId];
