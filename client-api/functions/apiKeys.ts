import api from "../axiosInstance";
import { API_KEY_ENDPOINTS } from "../endpoints";
import type {
  ApiKeysResponse,
  CreateApiKeyResponse,
  LoginCodeTemplateResponse
} from "../types/apiKeys.type";

export const listApiKeys = async (): Promise<ApiKeysResponse> => {
  const res = await api.get<ApiKeysResponse>(API_KEY_ENDPOINTS.LIST);
  return res.data;
};

export const createApiKey = async (
  name: string
): Promise<CreateApiKeyResponse> => {
  const res = await api.post<CreateApiKeyResponse>(API_KEY_ENDPOINTS.CREATE, {
    name
  });
  return res.data;
};

export const deleteApiKey = async (keyId: string) => {
  const res = await api.delete<{ status: string; message?: string }>(
    API_KEY_ENDPOINTS.DELETE(keyId)
  );
  return res.data;
};

/** "Set up login codes": asks WhatsApp to approve the login-code template. */
/** expiryMinutes: how long a code works, 1–15 (the backend's default 10). */
export const setUpLoginCodeTemplate = async (
  expiryMinutes?: number
): Promise<LoginCodeTemplateResponse> => {
  const res = await api.post<LoginCodeTemplateResponse>(
    API_KEY_ENDPOINTS.LOGIN_CODE_TEMPLATE,
    expiryMinutes ? { expiryMinutes } : {}
  );
  return res.data;
};
