// Store connections (WooCommerce order messages). Shapes follow the
// backend's /organizations/stores routes; see docs/STORE_FRONTEND_SPEC.md
// in the backend repo. The screens inside Shopify admin get the same shapes
// from /shopify/store (types/shopify.type.ts).

import type { MessageTemplate, TemplateComponent } from "./templates.type";

export type StoreConnectionStatus =
  | "pending"
  | "connecting"
  | "connected"
  | "needs_attention"
  | "disconnected";

export type StoreFixedMessageKind =
  | "order_confirmed"
  | "cod_confirmation"
  | "order_shipped"
  | "order_cancelled";

export interface StoreMessageSetting {
  enabled?: boolean;
  templateName?: string | null;
  templateLanguage?: string | null;
}

export interface StoreCustomStatusRule {
  status: string;
  statusLabel?: string;
  enabled?: boolean;
  templateName?: string | null;
  templateLanguage?: string | null;
}

/** One of the three cart reminders: sent this long after the shopper leaves. */
export interface StoreCartReminderStep {
  enabled?: boolean;
  delayMinutes: number;
  templateName?: string | null;
  templateLanguage?: string | null;
}

export interface StoreCartReminderSettings {
  enabled?: boolean;
  /** Set once the merchant confirms their store collects marketing consent. */
  consentConfirmedAt?: string | null;
  consentConfirmedBy?: string | null;
  steps?: StoreCartReminderStep[];
}

export interface StoreSettings {
  senderPhoneNumberId?: string;
  shippedStatuses?: string[];
  messages?: Partial<Record<StoreFixedMessageKind, StoreMessageSetting>>;
  customStatusRules?: StoreCustomStatusRule[];
  cod?: { autoCancel?: boolean; paymentMethods?: string[] };
  /** WooCommerce only. */
  cartReminders?: StoreCartReminderSettings;
}

/** The Whatching WordPress plugin (cart reminders), WooCommerce only. */
export interface StorePluginInfo {
  connected: boolean;
  connectedAt?: string | null;
  version?: string | null;
  /** The plugin's last check-in. */
  lastSeenAt?: string | null;
  /** Disconnected or deleted in WordPress (only while not linked). */
  unlinkedAt?: string | null;
  /** A ready sentence about that, e.g. "…Install it again and paste a new code…". */
  unlinkedNote?: string | null;
  /** The checkout phone field, from plugin 1.0.5; null until it checks in. */
  phoneField?: "required" | "optional" | "hidden" | null;
  /** A ready sentence when the phone field is optional or hidden. */
  phoneFieldNote?: string | null;
  /** The plugin's page in WordPress admin. */
  settingsUrl?: string | null;
}

/** WooCommerce from the Store page; Shopify from inside Shopify admin. */
export type StorePlatform = "woocommerce" | "shopify";

export interface StoreConnection {
  id: string;
  platform: StorePlatform;
  status: StoreConnectionStatus;
  storeUrl: string;
  storeName: string;
  connectedAt?: string | null;
  lastSyncAt?: string | null;
  lastWebhookAt?: string | null;
  /** Whatching's last check that it can reach the store. */
  lastHealthCheckAt?: string | null;
  attention?: {
    reason?:
      | "access_removed"
      | "unreachable"
      | "reconnect_in_shopify"
      | string
      | null;
    message?: string | null;
  } | null;
  setupFailure?: { message: string } | null;
  disconnectedAt?: string | null;
  /** Disconnected stores: why, as a plain sentence to show as it is. */
  disconnectReason?: string | null;
  /** The owner disconnected it (here or inside Shopify). */
  disconnectedByOwner?: boolean;
  settings?: StoreSettings;
  /**
   * WooCommerce stores, once the backend has cart reminders (null for
   * Shopify; missing before then, which keeps those parts hidden).
   */
  plugin?: StorePluginInfo | null;
}

/** What a store message's template picker needs from a template. */
export type StoreTemplateChoice = Pick<
  MessageTemplate,
  "name" | "language" | "category" | "status"
> & {
  wabaId?: string;
  /** For previews: the header, body and buttons customers see. */
  components?: TemplateComponent[];
};

export interface StoreTemplateVariable {
  variable: string;
  label: string;
}

export interface ReadyMadeStoreTemplate {
  kind: StoreFixedMessageKind;
  name: string;
  body: string;
  /** Quick-reply button labels, e.g. Confirm order, Cancel order. */
  buttons: string[];
}

/** The ready-made cart reminder (a Marketing template with a link button). */
export interface ReadyMadeCartTemplate {
  name: string;
  body: string;
  linkButton: string;
  /** The second button ("Stop promotions"): a tap stops offers. */
  stopButton?: string | null;
}

/** What the connected platform can do; hide what's false. */
export interface StoreFeatures {
  cartReminders: boolean;
  customStatuses: boolean;
  shippedStatusChoice: boolean;
  codAutoCancel: boolean;
  codPaymentNames: boolean;
  plugin: boolean;
}

export interface StoreResponse {
  status: string;
  data: {
    enabledForPlan: boolean;
    connection: StoreConnection | null;
    /** Null before a store is connected; missing from older servers. */
    features?: StoreFeatures | null;
    /**
     * Per message type, plus `custom_status` for extra status messages
     * and `cart_reminder` for cart reminders.
     */
    templateVariables: Record<string, StoreTemplateVariable[]>;
    readyMadeTemplates: ReadyMadeStoreTemplate[];
    readyMadeCartTemplate?: ReadyMadeCartTemplate;
  };
}

export interface ConnectWooCommercePayload {
  storeUrl: string;
  storeName?: string;
  optInConfirmed: boolean;
}

export interface ConnectWooCommerceResponse {
  status: string;
  data: { authorizeUrl: string; connection: StoreConnection };
}

export interface UpdateStoreSettingsPayload {
  storeName?: string;
  senderPhoneNumberId?: string | null;
  shippedStatuses?: string[];
  messages?: Partial<Record<StoreFixedMessageKind, StoreMessageSetting>>;
  customStatusRules?: StoreCustomStatusRule[];
  cod?: { autoCancel?: boolean; paymentMethods?: string[] };
  /**
   * `consentConfirmed` only with the first `enabled: true`; `steps` is
   * always all three, in order.
   */
  cartReminders?: {
    enabled?: boolean;
    consentConfirmed?: boolean;
    steps?: StoreCartReminderStep[];
  };
}

export interface UpdateStoreSettingsResponse {
  status: string;
  data: { connection: StoreConnection; warnings: string[] };
}

export interface CreateStoreTemplatesPayload {
  language: string;
  kinds?: StoreFixedMessageKind[];
  bodyOverrides?: Partial<Record<StoreFixedMessageKind, string>>;
}

export interface StoreTemplateResult {
  kind: StoreFixedMessageKind;
  outcome: "created" | "already_existed" | "failed";
  templateName?: string;
  language?: string;
  status?: string;
  category?: string;
  message?: string;
}

export interface CreateStoreTemplatesResponse {
  status: string;
  data: { results: StoreTemplateResult[] };
}

export interface StoreOrderStatus {
  slug: string;
  name: string;
}

export interface StoreStatusesResponse {
  status: string;
  data: { statuses: StoreOrderStatus[] };
}

export type StoreCodState =
  | "awaiting"
  | "confirmed"
  | "cancel_requested"
  | "cancelled"
  /** The buyer got the check and didn't answer. */
  | "no_reply"
  /** After 24 hours the check never arrived (not on WhatsApp, undelivered). */
  | "not_reached";

export interface StoreOrderMessage {
  /** A fixed kind, or `status_<slug>` for an extra status message. */
  kind: string;
  status: string;
  reason?: string | null;
  error?: string | null;
  templateName?: string | null;
  at?: string | null;
}

export interface StoreOrder {
  id: string;
  orderNumber: string;
  status: string;
  /** The store's own name for the status ("Partly shipped" on Shopify). */
  statusLabel?: string | null;
  isCod: boolean;
  total?: string;
  currency?: string;
  customerName?: string | null;
  subscriberId?: string | null;
  placedAt?: string | null;
  updatedAt?: string | null;
  cod?: { state?: StoreCodState | null; respondedAt?: string | null } | null;
  messages: StoreOrderMessage[];
}

/** `not_sent`: a message didn't go out for a fixable reason. */
export type StoreOrdersShow = "all" | "not_sent" | "cod_waiting";

export interface StoreOrdersResponse {
  status: string;
  data: {
    page: number;
    limit: number;
    total: number;
    /** `not_sent` covers this month: from `since`. */
    period?: { month: string; since: string } | null;
    orders: StoreOrder[];
  };
}

/** This calendar month (UTC), for the Store page's summary row. */
export interface StoreSummary {
  month: string;
  ordersMessaged: number;
  cod: {
    waiting: number;
    confirmed: number;
    cancelRequested: number;
    cancelled: number;
    noReply: number;
    /** Checks that never arrived; absent from older servers. */
    notReached?: number;
  };
  carts: {
    remindersSent: number;
    recoveredCount: number;
    recoveredTotals: { currency: string | null; amount: string }[];
  };
  /** Only problems the owner can fix. */
  notSent: { orders: number; cartReminders: number };
}

export interface StoreSummaryResponse {
  status: string;
  data: StoreSummary;
}

export interface StoreCheckResponse {
  status: string;
  /** settingUp: asked while the store is still connecting. */
  data: { reachable: boolean; settingUp?: boolean; message?: string };
}

export interface StoreDisconnectResponse {
  status: string;
  data: {
    webhooksRemoved: boolean;
    hadAccessKey: boolean;
    /** Shopify stores: the Shopify subscription this cancelled, if any. */
    shopifyBilling?: { cancelled: boolean; paidUntil: string | null };
  };
}

/** A one-time code that links the WordPress plugin (15 minutes). */
export interface StorePluginCodeResponse {
  status: string;
  data: { code: string; expiresAt: string };
}

export interface CreateCartTemplatePayload {
  language: string;
  /** Only when the text was changed; {{1}}-{{4}} only. */
  body?: string;
}

export interface CreateCartTemplateResponse {
  status: string;
  data: {
    outcome: "created" | "already_existed";
    templateName: string;
    language: string;
    status: string;
    category: string;
  };
}

export type StoreCartStatus = "open" | "converted" | "stopped" | "expired";

export interface StoreCartReminder {
  step: number;
  status: string;
  /** Why it wasn't sent, in plain words. */
  reason?: string | null;
  /** WhatsApp's reason in plain words when status is failed. */
  error?: string | null;
  templateName?: string | null;
  at?: string | null;
}

export interface StoreCart {
  id: string;
  customerName?: string | null;
  subscriberId?: string | null;
  items: string;
  itemCount: number;
  total?: string | null;
  currency?: string | null;
  status: StoreCartStatus;
  /** Why reminders stopped, in plain words. */
  stopReason?: string | null;
  /** e.g. the weekly limit: "This shopper already got cart reminders…". */
  note?: string | null;
  /** It became an order after a reminder went out. */
  recovered: boolean;
  orderNumber?: string | null;
  lastActivityAt?: string | null;
  nextReminderAt?: string | null;
  reminders: StoreCartReminder[];
}

export interface StoreCartsResponse {
  status: string;
  data: {
    page: number;
    limit: number;
    total: number;
    summary: {
      recoveredCount: number;
      recoveredTotals: { currency: string | null; amount: string }[];
    };
    carts: StoreCart[];
  };
}
