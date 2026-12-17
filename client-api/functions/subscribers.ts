import api from "../axiosInstance";
import { SUBSCRIBER_ENDPOINTS } from "../endpoints";
import type { TagEffectsResponse } from "../types/chat.type";
import {
  BroadcastResultFilter,
  BulkContactActionPayload,
  BulkContactActionResponse,
  BulkDeleteSubscribersResponse,
  ContactActivity,
  ContactLimitResponse,
  ContactSort,
  ImportSubscribersPayload,
  ImportSubscribersResponse,
  SubscriberResponse,
  SubscribersResponse,
  UpdateSubscriberPayload
} from "../types/subscribers.type";
import {
  CreateTagPayload,
  TagResponse,
  TagsResponse,
  UpdateTagPayload
} from "../types/tags.type";

export interface ContactListParams {
  channel?: "all" | "whatsapp" | "instagram";
  page?: number;
  limit?: number;
  q?: string;
  /** One tag (older callers). */
  tag?: string;
  /** Contacts with every one of these tags. */
  tags?: string[];
  tagsAny?: string[];
  tagsNone?: string[];
  adSourceIds?: string[];
  broadcastId?: string;
  broadcastResult?: BroadcastResultFilter;
  activity?: ContactActivity;
  broadcastEligibility?: "all" | "eligible" | "retained_only";
  /** The Contacts tab ("auto") or the Set aside tab ("excluded"). */
  broadcastEligibilityMode?: "all" | "auto" | "excluded";
  sort?: ContactSort;
}

/**
 * A tag list for the query string. The server splits a single value on
 * commas, so "Red, large" would become two tags; repeated keys arrive as a
 * list and aren't split. One tag is sent twice (the server drops repeats)
 * so it arrives as a list too.
 */
export const tagListParam = (tags: string[]) =>
  tags.length === 1 ? [tags[0], tags[0]] : tags;

/** Repeated keys (tags=A&tags=B), not tags[]=A, for the list params. */
const REPEATED_KEYS = { indexes: null } as const;

/** The list's query, shared by the list and the export. */
const contactListQuery = (params: ContactListParams) => ({
  ...(params.channel && params.channel !== "all"
    ? { channel: params.channel }
    : {}),
  ...(params.page ? { page: params.page } : {}),
  ...(params.limit ? { limit: params.limit } : {}),
  ...(params.q?.trim() ? { q: params.q.trim() } : {}),
  ...(params.tag?.trim() ? { tag: params.tag.trim() } : {}),
  ...(params.tags?.length ? { tags: tagListParam(params.tags) } : {}),
  ...(params.tagsAny?.length ? { tagsAny: tagListParam(params.tagsAny) } : {}),
  ...(params.tagsNone?.length
    ? { tagsNone: tagListParam(params.tagsNone) }
    : {}),
  ...(params.adSourceIds?.length
    ? { adSourceIds: params.adSourceIds.join(",") }
    : {}),
  ...(params.broadcastId && params.broadcastResult
    ? {
        broadcastId: params.broadcastId,
        broadcastResult: params.broadcastResult
      }
    : {}),
  ...(params.activity ? { activity: params.activity } : {}),
  ...(params.broadcastEligibility && params.broadcastEligibility !== "all"
    ? { broadcastEligibility: params.broadcastEligibility }
    : {}),
  ...(params.broadcastEligibilityMode &&
  params.broadcastEligibilityMode !== "all"
    ? { broadcastEligibilityMode: params.broadcastEligibilityMode }
    : {}),
  ...(params.sort && params.sort !== "recent" ? { sort: params.sort } : {})
});

export const getAllSubscribers = async (
  params: ContactListParams = {}
): Promise<SubscribersResponse> => {
  const res = await api.get<SubscribersResponse>(SUBSCRIBER_ENDPOINTS.GET_ALL, {
    params: contactListQuery(params),
    paramsSerializer: REPEATED_KEYS
  });
  return res.data;
};

/**
 * Downloads every contact matching the list's filters as a CSV file,
 * made on the server. Errors come back as JSON with a plain message.
 */
export const exportContacts = async (
  params: Omit<ContactListParams, "page" | "limit">
): Promise<{ blob: Blob; filename: string; total: number | null }> => {
  const res = await api.get<Blob>(SUBSCRIBER_ENDPOINTS.EXPORT, {
    params: contactListQuery(params),
    paramsSerializer: REPEATED_KEYS,
    responseType: "blob"
  });
  const disposition = String(res.headers["content-disposition"] || "");
  const filename =
    disposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i)?.[1] ||
    `contacts-${new Date().toISOString().slice(0, 10)}.csv`;
  const total = Number(res.headers["x-total-count"]);
  return {
    blob: res.data,
    filename: decodeURIComponent(filename),
    total: Number.isFinite(total) ? total : null
  };
};

/** Add or remove tags, or delete: ticked contacts or all matching. */
export const bulkContactAction = async (
  payload: BulkContactActionPayload
): Promise<BulkContactActionResponse> => {
  const res = await api.post<BulkContactActionResponse>(
    SUBSCRIBER_ENDPOINTS.BULK_ACTIONS,
    payload
  );
  return res.data;
};

/** The Contacts meter and the Make room lists (contact limit). */
export const getContactLimit = async (): Promise<ContactLimitResponse> => {
  const res = await api.get<ContactLimitResponse>(
    SUBSCRIBER_ENDPOINTS.CONTACT_LIMIT
  );
  return res.data;
};

export const getSubscriberById = async (
  subscriberId: string
): Promise<SubscriberResponse> => {
  const res = await api.get<SubscriberResponse>(
    SUBSCRIBER_ENDPOINTS.GET_BY_ID(subscriberId)
  );
  return res.data;
};

export const updateSubscriber = async ({
  subscriberId,
  payload
}: {
  subscriberId: string;
  payload: UpdateSubscriberPayload;
}): Promise<SubscriberResponse> => {
  const res = await api.patch<SubscriberResponse>(
    SUBSCRIBER_ENDPOINTS.UPDATE(subscriberId),
    payload
  );
  return res.data;
};

export const updateSubscriberBroadcastEligibility = async ({
  subscriberId,
  mode
}: {
  subscriberId: string;
  mode: "auto" | "excluded";
}): Promise<SubscriberResponse> => {
  const res = await api.patch<SubscriberResponse>(
    SUBSCRIBER_ENDPOINTS.BROADCAST_ELIGIBILITY(subscriberId),
    { mode }
  );
  return res.data;
};

export const importSubscribers = async (
  payload: ImportSubscribersPayload
): Promise<ImportSubscribersResponse> => {
  const res = await api.post<ImportSubscribersResponse>(
    SUBSCRIBER_ENDPOINTS.IMPORT,
    payload
  );
  return res.data;
};

export const bulkDeleteSubscribers = async (
  subscriberIds: string[]
): Promise<BulkDeleteSubscribersResponse> => {
  const res = await api.post<BulkDeleteSubscribersResponse>(
    SUBSCRIBER_ENDPOINTS.BULK_DELETE,
    { subscriberIds }
  );
  return res.data;
};

export const deleteSubscriber = async (
  subscriberId: string
): Promise<BulkDeleteSubscribersResponse> => {
  const res = await api.post<BulkDeleteSubscribersResponse>(
    SUBSCRIBER_ENDPOINTS.BULK_DELETE,
    { subscriberIds: [subscriberId] }
  );
  return res.data;
};

export const getTags = async (options?: {
  /** Adds each tag's contactCount. */
  withCounts?: boolean;
}): Promise<TagsResponse> => {
  const res = await api.get<TagsResponse>(SUBSCRIBER_ENDPOINTS.TAGS, {
    params: options?.withCounts ? { withCounts: true } : undefined
  });
  return res.data;
};

export const createTag = async (
  payload: string | CreateTagPayload
): Promise<TagResponse> => {
  const body = typeof payload === "string" ? { name: payload } : payload;
  const res = await api.post<TagResponse>(SUBSCRIBER_ENDPOINTS.TAGS, body);
  return res.data;
};

export const updateTag = async ({
  tagId,
  payload
}: {
  tagId: string;
  payload: UpdateTagPayload;
}): Promise<TagResponse> => {
  const res = await api.patch<TagResponse>(
    SUBSCRIBER_ENDPOINTS.TAG_BY_ID(tagId),
    payload
  );
  return res.data;
};

export const deleteTag = async (tag: string): Promise<TagResponse> => {
  const res = await api.delete<TagResponse>(
    SUBSCRIBER_ENDPOINTS.TAG_BY_NAME(tag)
  );
  return res.data;
};

export const addSubscriberTags = async ({
  subscriberId,
  tags
}: {
  subscriberId: string;
  tags: string[];
}): Promise<SubscriberResponse> => {
  const res = await api.post<SubscriberResponse>(
    SUBSCRIBER_ENDPOINTS.SUBSCRIBER_TAGS(subscriberId),
    { tags }
  );
  return res.data;
};

export const removeSubscriberTag = async ({
  subscriberId,
  tag
}: {
  subscriberId: string;
  tag: string;
}): Promise<SubscriberResponse> => {
  const res = await api.delete<SubscriberResponse>(
    SUBSCRIBER_ENDPOINTS.SUBSCRIBER_TAG_BY_NAME(subscriberId, tag)
  );
  return res.data;
};

/**
 * Instagram picture links expire after a few days. Asks for a fresh one;
 * Meta is asked at most every 6 hours per contact, otherwise the saved link
 * comes back with `refreshed: false`.
 */
export const refreshInstagramPicture = async (
  subscriberId: string
): Promise<{ profilePictureUrl: string | null; refreshed: boolean }> => {
  const res = await api.post<{
    status: string;
    data: { profilePictureUrl: string | null; refreshed: boolean };
  }>(SUBSCRIBER_ENDPOINTS.INSTAGRAM_PICTURE_REFRESH(subscriberId));
  return res.data.data;
};

/** Which drips each tag starts or ends ("Adding 'VIP' starts …"). */
export const getTagEffects = async (): Promise<TagEffectsResponse> => {
  const res = await api.get<TagEffectsResponse>(
    SUBSCRIBER_ENDPOINTS.TAG_EFFECTS
  );
  return res.data;
};
