import api from "../axiosInstance";
import { ANALYTICS_ENDPOINTS, SUBSCRIBER_ENDPOINTS } from "../endpoints";
import {
  AdSourceReplySetting,
  CampaignPerformanceResponse,
  AdsRange,
  CampaignsResponse,
  CampaignTouchesResponse,
  RefreshCampaignsResponse,
  UpdateCampaignSourceResponse
} from "../types/campaigns.type";

export const listCampaigns = async (
  params: {
    sort?: "recent" | "leads";
    page?: number;
    limit?: number;
    needsReview?: boolean;
    /** Adds each ad's people and chats in the period. */
    range?: AdsRange;
    /** Only ads nobody has messaged from yet. */
    waiting?: boolean;
  } = {}
): Promise<CampaignsResponse> => {
  // The backend reads these as the string "true"; leave them out otherwise.
  const { needsReview, waiting, ...rest } = params;
  const res = await api.get<CampaignsResponse>(ANALYTICS_ENDPOINTS.CAMPAIGNS, {
    params: {
      ...rest,
      ...(needsReview ? { needsReview: true } : {}),
      ...(waiting ? { waiting: true } : {})
    }
  });
  return res.data;
};

/** Asks the backend to check the ad account for new ads (202; once a minute). */
export const refreshCampaigns = async (): Promise<RefreshCampaignsResponse> => {
  const res = await api.post<RefreshCampaignsResponse>(
    ANALYTICS_ENDPOINTS.CAMPAIGNS_REFRESH
  );
  return res.data;
};

/**
 * Renames an ad, puts back Meta's name (resetName), and/or sets its own
 * reply ("default" = same as all ads).
 */
export const updateCampaignSource = async ({
  campaignSourceId,
  label,
  resetName,
  reply
}: {
  campaignSourceId: string;
  label?: string;
  resetName?: true;
  reply?: AdSourceReplySetting;
}): Promise<UpdateCampaignSourceResponse> => {
  const res = await api.patch<UpdateCampaignSourceResponse>(
    ANALYTICS_ENDPOINTS.CAMPAIGN_BY_ID(campaignSourceId),
    {
      ...(label !== undefined ? { label } : {}),
      ...(resetName ? { resetName: true } : {}),
      ...(reply ? { reply } : {})
    }
  );
  return res.data;
};

export const getCampaignPerformance = async (
  campaignSourceId: string,
  params: { start?: string; end?: string; range?: "7d" | "30d" | "90d" } = {}
): Promise<CampaignPerformanceResponse> => {
  const res = await api.get<CampaignPerformanceResponse>(
    ANALYTICS_ENDPOINTS.CAMPAIGN_PERFORMANCE(campaignSourceId),
    { params }
  );
  return res.data;
};

export const getSubscriberCampaignTouches = async (
  subscriberId: string,
  params: { page?: number; limit?: number } = {}
): Promise<CampaignTouchesResponse> => {
  const res = await api.get<CampaignTouchesResponse>(
    SUBSCRIBER_ENDPOINTS.CAMPAIGN_TOUCHES(subscriberId),
    { params }
  );
  return res.data;
};
