// A new owner who hasn't had a free trial is offered one instead of "Choose
// a plan" (banners, Contacts). Pure and tested; useFreeTrialOffer decides.

import { isShopifyLinked } from "@/lib/shopifyBilling";
import type { Organization } from "@/stores/organizationStore";

export const FREE_TRIAL_TEXT =
  "Start your free 7-day trial to unlock broadcasts, the bot, analytics and team features. No card needed.";
export const FREE_TRIAL_BUTTON = "Start free trial";
export const FREE_TRIAL_HREF = "/checkout?tier=pro";

/** No plan now, and never one: no subscription status and no trial. */
export const neverHadPlan = (organization: Organization | null | undefined) =>
  Boolean(organization) &&
  (!organization?.planTier || organization.planTier === "none") &&
  !organization?.subscriptionStatus &&
  !organization?.trialStartedBy &&
  !organization?.trialEndsAt;

/**
 * Offer the free trial: the owner, on no plan, not linked to Shopify (plans
 * are chosen there), who hasn't used a trial, and the server hasn't said no.
 */
export const canOfferFreeTrial = ({
  organization,
  isOwner,
  hasUsedTrial,
  trialUnavailable
}: {
  organization: Organization | null | undefined;
  isOwner: boolean;
  hasUsedTrial: boolean;
  trialUnavailable: boolean;
}) =>
  Boolean(organization) &&
  isOwner &&
  !hasUsedTrial &&
  !trialUnavailable &&
  !isShopifyLinked(organization) &&
  (!organization?.planTier || organization.planTier === "none") &&
  !organization?.trialStartedBy;
