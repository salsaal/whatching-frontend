import api from "../axiosInstance";
import { DEVELOPER_WEBHOOK_ENDPOINTS } from "../endpoints";
import type {
  DeveloperWebhookDeliveriesResponse,
  DeveloperWebhookResponse,
  DeveloperWebhookSecretResponse,
  DeveloperWebhooksResponse,
  DeveloperWebhookTestResponse
} from "../types/developerWebhooks.type";

export const listDeveloperWebhooks =
  async (): Promise<DeveloperWebhooksResponse> => {
    const res = await api.get<DeveloperWebhooksResponse>(
      DEVELOPER_WEBHOOK_ENDPOINTS.LIST
    );
    return res.data;
  };

export const createDeveloperWebhook = async (input: {
  url: string;
  events: string[];
}): Promise<DeveloperWebhookSecretResponse> => {
  const res = await api.post<DeveloperWebhookSecretResponse>(
    DEVELOPER_WEBHOOK_ENDPOINTS.LIST,
    input
  );
  return res.data;
};

export const updateDeveloperWebhook = async ({
  id,
  ...changes
}: {
  id: string;
  url?: string;
  events?: string[];
  status?: "active" | "paused";
}): Promise<DeveloperWebhookResponse> => {
  const res = await api.patch<DeveloperWebhookResponse>(
    DEVELOPER_WEBHOOK_ENDPOINTS.ONE(id),
    changes
  );
  return res.data;
};

/** Removes the webhook and its delivery history. */
export const deleteDeveloperWebhook = async (id: string) => {
  const res = await api.delete<{ status: string; message?: string }>(
    DEVELOPER_WEBHOOK_ENDPOINTS.ONE(id)
  );
  return res.data;
};

/** A new signing secret; the old one stops working at once. */
export const rotateDeveloperWebhookSecret = async (
  id: string
): Promise<DeveloperWebhookSecretResponse> => {
  const res = await api.post<DeveloperWebhookSecretResponse>(
    DEVELOPER_WEBHOOK_ENDPOINTS.ROTATE_SECRET(id)
  );
  return res.data;
};

/** Sends a "ping" right away and says how the server answered. */
export const testDeveloperWebhook = async (
  id: string
): Promise<DeveloperWebhookTestResponse> => {
  const res = await api.post<DeveloperWebhookTestResponse>(
    DEVELOPER_WEBHOOK_ENDPOINTS.TEST(id)
  );
  return res.data;
};

/** The last 50 deliveries, newest first. */
export const listDeveloperWebhookDeliveries = async (
  id: string
): Promise<DeveloperWebhookDeliveriesResponse> => {
  const res = await api.get<DeveloperWebhookDeliveriesResponse>(
    DEVELOPER_WEBHOOK_ENDPOINTS.DELIVERIES(id)
  );
  return res.data;
};
