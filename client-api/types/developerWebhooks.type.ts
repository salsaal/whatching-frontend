/** A webhook: Whatching POSTs signed events to this address. */
export interface DeveloperWebhook {
  id: string;
  url: string;
  /** Event names, e.g. "message.received". */
  events: string[];
  /** "disabled": we turned it off after too many deliveries failed. */
  status: "active" | "paused" | "disabled";
  disabledReason: string | null;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastError: string | null;
  createdAt: string;
  /** "api": added by a connected app (Zapier, Make…). Missing on older servers. */
  source?: "settings" | "api";
  /** The connected app's name, e.g. "Zapier". */
  label?: string | null;
}

/** An event a webhook can get, with what it means in plain words. */
export interface DeveloperWebhookEvent {
  name: string;
  description: string;
}

export interface DeveloperWebhooksResponse {
  status: string;
  data: {
    webhooks: DeveloperWebhook[];
    events: DeveloperWebhookEvent[];
    /** False off the Pro and Enterprise plans. */
    allowed: boolean;
  };
}

/** Create and new-secret answers: the secret is shown this once. */
export interface DeveloperWebhookSecretResponse {
  status: string;
  message?: string;
  data: { webhook: DeveloperWebhook; secret: string };
}

export interface DeveloperWebhookResponse {
  status: string;
  data: { webhook: DeveloperWebhook };
}

export interface DeveloperWebhookTestResponse {
  status: string;
  data: { ok: boolean; responseStatus: number | null; error: string | null };
}

export interface DeveloperWebhookDelivery {
  id: string;
  /** An event name, or "ping" for Send test. */
  event: string;
  status: "pending" | "succeeded" | "failed";
  attempts: number;
  responseStatus: number | null;
  error: string | null;
  createdAt: string;
  deliveredAt: string | null;
}

export interface DeveloperWebhookDeliveriesResponse {
  status: string;
  data: { deliveries: DeveloperWebhookDelivery[] };
}
