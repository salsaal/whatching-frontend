import api from "../axiosInstance";
import { ORGANIZATION_ENDPOINTS } from "../endpoints";
import type {
  NotificationsResponse,
  ReadNotificationsResponse
} from "../types/notifications.type";

/** Newest first; `before` (a createdAt) loads the page after it. */
export const getNotifications = async ({
  limit = 20,
  before
}: {
  limit?: number;
  before?: string;
} = {}): Promise<NotificationsResponse> => {
  const res = await api.get<NotificationsResponse>(
    ORGANIZATION_ENDPOINTS.NOTIFICATIONS,
    { params: { limit, ...(before ? { before } : {}) } }
  );
  return res.data;
};

/** Marks these as read for this person; with no ids, all of them. */
export const markNotificationsRead = async (
  ids?: string[]
): Promise<ReadNotificationsResponse> => {
  const res = await api.post<ReadNotificationsResponse>(
    ORGANIZATION_ENDPOINTS.NOTIFICATIONS_READ,
    ids ? { ids } : {}
  );
  return res.data;
};
