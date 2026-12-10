/** A workspace API key, without its secret (only its first characters). */
export interface ApiKeyRecord {
  id: string;
  name: string;
  /** "wk_live_a1b2": enough to tell keys apart. */
  prefix: string;
  createdAt: string;
  createdBy: { id: string; name: string } | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export interface ApiKeysResponse {
  status: string;
  data: { enabledForPlan: boolean; keys: ApiKeyRecord[] };
}

export interface CreateApiKeyResponse {
  status: string;
  message?: string;
  /** `key` is the full secret, returned only here. */
  data: { key: string; apiKey: ApiKeyRecord };
}

export interface LoginCodeTemplateResponse {
  status: string;
  message?: string;
  data: {
    template: { name: string; language: string; status: string } | null;
  };
}
