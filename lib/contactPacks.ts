// Contact packs (backend 1cb3ddb, docs/CONTACT_PACKS_FRONTEND_SPEC.md on the
// backend): +5,000 contacts in the sending list for ₹499/month incl. GST
// each, renewing with the plan. Basic up to 2, Pro up to 10. Plain words
// only; the payment provider is never named.

import type { ContactPackOffer } from "@/client-api/types/organizations.type";
import type {
  ContactLimit,
  ContactLimitPacks
} from "@/client-api/types/subscribers.type";
import { formatDate, formatPaise } from "@/lib/billing";
import { formatCount } from "@/lib/displayFormat";

export const CONTACT_PACK_SIZE = 5000;

/** The Plans page's line under the table. */
export const PLANS_CONTACT_PACKS_LINE =
  "Need more? Add 5,000 contacts to your sending list for ₹499/month.";

export const packWord = (count: number) =>
  `${formatCount(count)} contact pack${count === 1 ? "" : "s"}`;

/** "₹499/month incl. GST" -> "₹499/month". */
const shortPrice = (priceLabel?: string | null) =>
  (priceLabel || "₹499/month incl. GST").replace(/\s*incl\.? GST\s*$/i, "");

/** "Add 5,000 contacts (₹499/month)", next to Make room and in the banner. */
export const addContactsLabel = (
  packs?: Pick<ContactLimitPacks, "packSize" | "priceLabel"> | null
) =>
  `Add ${formatCount(packs?.packSize || CONTACT_PACK_SIZE)} contacts (${shortPrice(packs?.priceLabel)})`;

/** Under "Contact packs": "+5,000 contacts in your sending list, ₹499/month incl. GST." */
export const contactPacksIntro = (
  offer: Pick<ContactPackOffer, "packSize" | "priceLabel">
) =>
  `+${formatCount(offer.packSize)} contacts in your sending list, ${offer.priceLabel}.`;

/** "+10,000 contacts · ₹998/month" for N packs. */
export const packsSizeAndPrice = (
  quantity: number,
  offer: Pick<ContactPackOffer, "packSize" | "pricePaise">
) =>
  `+${formatCount(quantity * offer.packSize)} contacts · ${formatPaise(quantity * offer.pricePaise)}/month`;

/**
 * The Plan & billing line for the packs there are, or null when there are
 * none: "2 contact packs · +10,000 contacts · ₹998/month · renews with your
 * plan".
 */
export const contactPacksLine = (offer: ContactPackOffer) => {
  const { inForce, renewing } = offer;
  const renewsAt = offer.renewsAt ? formatDate(offer.renewsAt) : "";
  if (renewing > 0) {
    if (inForce === renewing) {
      return `${packWord(renewing)} · ${packsSizeAndPrice(renewing, offer)} · renews with your plan`;
    }
    const from = renewsAt ? `from ${renewsAt}` : "from your next renewal";
    if (inForce > 0) {
      return `${packWord(inForce)} · +${formatCount(inForce * offer.packSize)} contacts · ${from}: ${packWord(renewing)}, ${formatPaise(renewing * offer.pricePaise)}/month`;
    }
    return `${packWord(renewing)} ${from} · ${packsSizeAndPrice(renewing, offer)}`;
  }
  if (inForce > 0) {
    const granted = offer.granted?.quantity ? offer.granted : null;
    if (granted && !offer.endsAt) {
      return `${packWord(inForce)} from Whatching · +${formatCount(inForce * offer.packSize)} contacts · until ${formatDate(granted.until)}`;
    }
    return `${packWord(inForce)} · +${formatCount(inForce * offer.packSize)} contacts`;
  }
  return null;
};

/** Removed but still paid: "Your contact packs end on 9 Jan 2027." */
export const contactPacksEndText = (offer: Pick<ContactPackOffer, "endsAt">) =>
  offer.endsAt ? `Your contact packs end on ${formatDate(offer.endsAt)}.` : "";

/**
 * Fewer packs (or none) would put the sending list over: say so before
 * confirming. The limit already includes the packs in force.
 */
export const fewerPacksWarning = (
  limit: Pick<ContactLimit, "limit" | "counted"> | null | undefined,
  offer: Pick<ContactPackOffer, "inForce" | "packSize">,
  quantity: number
) => {
  if (!limit?.limit || quantity >= offer.inForce) return "";
  const after = limit.limit - (offer.inForce - quantity) * offer.packSize;
  if (limit.counted <= after) return "";
  return `Your sending list has ${formatCount(limit.counted)} contacts; after this it includes ${formatCount(after)}. You'll have 7 days to set aside ${formatCount(limit.counted - after)}.`;
};

/**
 * After Resume: what cancelling the plan stopped, offered back.
 * "Your Store add-on and 2 contact packs stopped when you cancelled. Add them back?"
 */
export const addOnsToRestoreText = ({
  storeAddon,
  contactPacks
}: {
  storeAddon: boolean;
  contactPacks: number;
}) => {
  const packs = contactPacks > 0 ? packWord(contactPacks) : "";
  if (storeAddon && packs) {
    return `Your Store add-on and ${packs} stopped when you cancelled. Add them back?`;
  }
  if (storeAddon) {
    return "Your Store add-on stopped when you cancelled. Add it back?";
  }
  return contactPacks === 1
    ? "Your contact pack stopped when you cancelled. Add it back?"
    : `Your ${packs} stopped when you cancelled. Add them back?`;
};

/** "Add 2 contact packs" / "Add contact pack". */
export const addPacksLabel = (count: number) =>
  count === 1 ? "Add contact pack" : `Add ${packWord(count)}`;
