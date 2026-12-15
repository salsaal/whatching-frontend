// The Ads page (/campaigns): one row per ad people message you from.

import type { CampaignSource } from "@/client-api/types/campaigns.type";
import type { BadgeTone } from "@/lib/statusPresentation";

/** The ad's name: Meta's "Campaign · Ad", the name you gave it, or a guess. */
export const adDisplayName = (
  ad: Pick<CampaignSource, "label" | "campaignName">
) => ad.label || ad.campaignName || "Unnamed ad";

/** The campaign, under the name, when the name doesn't already say it. */
export const adCampaignLine = (
  ad: Pick<CampaignSource, "label" | "campaignName">
) =>
  ad.campaignName && !adDisplayName(ad).includes(ad.campaignName)
    ? `Campaign: ${ad.campaignName}`
    : null;

/** Listed from the ad account, nobody has messaged from it yet. */
export const isWaitingAd = (ad: Pick<CampaignSource, "touchCount">) =>
  ad.touchCount === 0;

/** No chats from the ad: "Form leads only" when it brought form leads. */
export const noMessagesText = (
  ad: Pick<CampaignSource, "touchCount" | "leadCount">
) => ((ad.leadCount ?? 0) > 0 ? "Form leads only" : "No messages yet");

/** A name we guessed from the ad's headline, or none at all. */
export const hasGuessedName = (ad: Pick<CampaignSource, "labelSource">) =>
  ad.labelSource === "headline" || ad.labelSource === "fallback";

/** "Use Meta's name" makes sense only after a rename, with Meta's name known. */
export const canUseMetaName = (
  ad: Pick<CampaignSource, "labelSource" | "campaignName">
) => ad.labelSource === "manual" && Boolean(ad.campaignName);

const META_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  ACTIVE: { label: "Running", tone: "green" },
  PAUSED: { label: "Paused", tone: "grey" },
  CAMPAIGN_PAUSED: { label: "Paused", tone: "grey" },
  ADSET_PAUSED: { label: "Paused", tone: "grey" },
  PENDING_REVIEW: { label: "In review", tone: "blue" },
  IN_PROCESS: { label: "In review", tone: "blue" },
  PREAPPROVED: { label: "In review", tone: "blue" },
  DISAPPROVED: { label: "Rejected by Meta", tone: "red" },
  WITH_ISSUES: { label: "Needs attention in Ads Manager", tone: "amber" },
  PENDING_BILLING_INFO: {
    label: "Needs attention in Ads Manager",
    tone: "amber"
  },
  ARCHIVED: { label: "Ended", tone: "grey" },
  DELETED: { label: "Ended", tone: "grey" }
};

/** Meta's ad status in plain words; null (no chip) when unknown. */
export const metaStatusPresentation = (status?: string | null) =>
  status ? META_STATUS[status.toUpperCase()] || null : null;
