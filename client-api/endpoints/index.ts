const BASE = "/users";

export const AUTH_ENDPOINTS = {
  SIGNUP: `${BASE}/signup`,
  LOGIN: `${BASE}/login`,
  ME: `${BASE}/me`,
  REFRESH_TOKEN: `${BASE}/refresh-token`,
  LOGOUT: `${BASE}/logout`,
  UPDATE_PASSWORD: `${BASE}/update-password`,
  FORGOT_PASSWORD: `${BASE}/forgot-password`,
  RESEND_VERIFICATION: `${BASE}/resend-verification`,
  RESET_PASSWORD: `${BASE}/reset-password`,
  VERIFY_EMAIL: `${BASE}/verify`,
  /** The team invite link (no login needed to read it). */
  INVITE: (token: string) => `${BASE}/invites/${token}`,
  /** A new person makes their account from the invite and joins. */
  INVITE_ACCEPT_NEW: (token: string) => `${BASE}/invites/${token}/accept-new`,
  /** A signed-in person joins (their email must be the invited one). */
  INVITE_ACCEPT: (token: string) => `${BASE}/invites/${token}/accept`
};

const ORGANIZATIONS_BASE = "/organizations";

export const ORGANIZATION_ENDPOINTS = {
  MY_ORGANIZATIONS: `${ORGANIZATIONS_BASE}/my-organizations`,
  GET_ORGANIZATION: `${ORGANIZATIONS_BASE}/`,
  DELETE_ORGANIZATION: ORGANIZATIONS_BASE,
  SETUP: `${ORGANIZATIONS_BASE}/setup`,
  UPDATE_SETTINGS: `${ORGANIZATIONS_BASE}/settings`,
  INTEGRATION_STATUS: `${ORGANIZATIONS_BASE}/integration-status`,
  CONNECT_META_EMBEDDED_SIGNUP: `${ORGANIZATIONS_BASE}/connect-meta/embedded-signup`,
  SYNC_INTEGRATION: `${ORGANIZATIONS_BASE}/integration/sync`,
  AD_ACCOUNTS: `${ORGANIZATIONS_BASE}/integration/ad-accounts`,
  SELECT_AD_ACCOUNT: `${ORGANIZATIONS_BASE}/integration/ad-account`,
  AD_ACCOUNT_COMPLETE_SIGNUP: `${ORGANIZATIONS_BASE}/integration/ad-accounts/complete-signup`,
  AD_ACCOUNT_DISCONNECT: `${ORGANIZATIONS_BASE}/integration/ad-account/disconnect`,
  COEXISTENCE_CONTACT_SYNC: `${ORGANIZATIONS_BASE}/integration/contact-sync`,
  TEMPLATE_INSIGHTS_STATUS: `${ORGANIZATIONS_BASE}/whatsapp/template-insights/status`,
  TEMPLATE_INSIGHTS_ENABLE: `${ORGANIZATIONS_BASE}/whatsapp/template-insights/enable`,
  WHATSAPP_PHONE_NUMBERS: `${ORGANIZATIONS_BASE}/whatsapp/phone-numbers`,
  WHATSAPP_PHONE_NUMBERS_SYNC: `${ORGANIZATIONS_BASE}/whatsapp/phone-numbers/sync`,
  WHATSAPP_PHONE_NUMBERS_MANUAL_CONNECT: `${ORGANIZATIONS_BASE}/whatsapp/phone-numbers/manual-connect`,
  WHATSAPP_PHONE_NUMBER: (phoneNumberRecordId: string) =>
    `${ORGANIZATIONS_BASE}/whatsapp/phone-numbers/${phoneNumberRecordId}`,
  WHATSAPP_OUTBOUND_READINESS: (phoneNumberRecordId: string) =>
    `${ORGANIZATIONS_BASE}/whatsapp/phone-numbers/${phoneNumberRecordId}/outbound-readiness`,
  WHATSAPP_OUTBOUND_READINESS_TEST: (phoneNumberRecordId: string) =>
    `${ORGANIZATIONS_BASE}/whatsapp/phone-numbers/${phoneNumberRecordId}/outbound-readiness/test`,
  /** Reads Meta's health and name again (at most once a minute). */
  WHATSAPP_PHONE_NUMBER_HEALTH: (phoneNumberRecordId: string) =>
    `${ORGANIZATIONS_BASE}/whatsapp/phone-numbers/${phoneNumberRecordId}/health`,
  WHATSAPP_PHONE_NUMBER_DISPLAY_NAME: (phoneNumberRecordId: string) =>
    `${ORGANIZATIONS_BASE}/whatsapp/phone-numbers/${phoneNumberRecordId}/display-name`,
  WHATSAPP_PHONE_NUMBER_DISPLAY_NAME_FINISH: (phoneNumberRecordId: string) =>
    `${ORGANIZATIONS_BASE}/whatsapp/phone-numbers/${phoneNumberRecordId}/display-name/finish`,
  WHATSAPP_PHONE_NUMBER_SET_DEFAULT: (phoneNumberRecordId: string) =>
    `${ORGANIZATIONS_BASE}/whatsapp/phone-numbers/${phoneNumberRecordId}/set-default`,
  WHATSAPP_PHONE_NUMBER_ACTIVATE: (phoneNumberRecordId: string) =>
    `${ORGANIZATIONS_BASE}/whatsapp/phone-numbers/${phoneNumberRecordId}/activate`,
  WHATSAPP_PHONE_NUMBER_DEACTIVATE: (phoneNumberRecordId: string) =>
    `${ORGANIZATIONS_BASE}/whatsapp/phone-numbers/${phoneNumberRecordId}/deactivate`,
  WHATSAPP_PHONE_NUMBER_REPLACE: (phoneNumberRecordId: string) =>
    `${ORGANIZATIONS_BASE}/whatsapp/phone-numbers/${phoneNumberRecordId}/replace`,
  WHATSAPP_PHONE_NUMBER_PHONE_CONTACTS_IMPORT: (phoneNumberRecordId: string) =>
    `${ORGANIZATIONS_BASE}/whatsapp/phone-numbers/${phoneNumberRecordId}/phone-contacts-import`,
  TEAM: `${ORGANIZATIONS_BASE}/team`,
  MY_MEMBERSHIP: `${ORGANIZATIONS_BASE}/me/membership`,
  TEAM_INVITES: `${ORGANIZATIONS_BASE}/team/invites`,
  TEAM_INVITE: (inviteId: string) =>
    `${ORGANIZATIONS_BASE}/team/invites/${inviteId}`,
  TEAM_INVITE_RESEND: (inviteId: string) =>
    `${ORGANIZATIONS_BASE}/team/invites/${inviteId}/resend`,
  TEAM_MEMBER: (membershipId: string) =>
    `${ORGANIZATIONS_BASE}/team/${membershipId}`,
  TEAM_MEMBER_PERMISSIONS: (membershipId: string) =>
    `${ORGANIZATIONS_BASE}/team/${membershipId}/permissions`,
  BILLING_START_TRIAL: `${ORGANIZATIONS_BASE}/billing/start-trial`,
  BILLING_TRIAL_AVAILABILITY: `${ORGANIZATIONS_BASE}/billing/trial-availability`,
  BILLING_SUBSCRIBE: `${ORGANIZATIONS_BASE}/billing/subscribe`,
  BILLING_CHANGE_PLAN: `${ORGANIZATIONS_BASE}/billing/change-plan`,
  BILLING_CHANGE_PLAN_PREVIEW: `${ORGANIZATIONS_BASE}/billing/change-plan/preview`,
  BILLING_PROFILE: `${ORGANIZATIONS_BASE}/billing/profile`,
  BILLING_SYNC: `${ORGANIZATIONS_BASE}/billing/sync`,
  BILLING_HISTORY: `${ORGANIZATIONS_BASE}/billing/history`,
  BILLING_CANCEL: `${ORGANIZATIONS_BASE}/billing/cancel`,
  BILLING_RESUME: `${ORGANIZATIONS_BASE}/billing/resume`,
  BILLING_PLANS: `${ORGANIZATIONS_BASE}/billing/plans`,
  BILLING_SUMMARY: `${ORGANIZATIONS_BASE}/billing/summary`,
  BILLING_STORE_ADDON: `${ORGANIZATIONS_BASE}/billing/store-addon`,
  BILLING_STORE_ADDON_OFFER: `${ORGANIZATIONS_BASE}/billing/store-addon/offer`,
  BILLING_STORE_ADDON_CANCEL: `${ORGANIZATIONS_BASE}/billing/store-addon/cancel`,
  BILLING_STORE_ADDON_SYNC: `${ORGANIZATIONS_BASE}/billing/store-addon/sync`,
  BILLING_CONTACT_PACKS: `${ORGANIZATIONS_BASE}/billing/contact-packs`,
  BILLING_CONTACT_PACKS_SYNC: `${ORGANIZATIONS_BASE}/billing/contact-packs/sync`,
  BILLING_ADD_ONS_TO_RESTORE_DISMISS: `${ORGANIZATIONS_BASE}/billing/add-ons-to-restore/dismiss`,
  BILLING_INVOICES: `${ORGANIZATIONS_BASE}/billing/invoices`,
  BILLING_INVOICE_PDF: (invoiceId: string) =>
    `${ORGANIZATIONS_BASE}/billing/invoices/${invoiceId}/pdf`,
  BILLING_INVOICE_RETRY: (invoiceId: string) =>
    `${ORGANIZATIONS_BASE}/billing/invoices/${invoiceId}/retry`,
  BILLING_AI_TOKEN_PACKAGES: `${ORGANIZATIONS_BASE}/billing/ai-token-packages`,
  BILLING_AI_TOKEN_USAGE: `${ORGANIZATIONS_BASE}/billing/ai-token-usage`,
  BILLING_AI_TOKEN_TOPUP: `${ORGANIZATIONS_BASE}/billing/ai-token-topup`,
  BILLING_AI_TOKEN_TOPUP_VERIFY: `${ORGANIZATIONS_BASE}/billing/ai-token-topup/verify`,
  /** The bell on Overview. */
  NOTIFICATIONS: `${ORGANIZATIONS_BASE}/notifications`,
  NOTIFICATIONS_READ: `${ORGANIZATIONS_BASE}/notifications/read`,
  SUPPORT_REQUESTS: `${ORGANIZATIONS_BASE}/support-requests`,
  SUPPORT_REQUEST: (supportRequestId: string) =>
    `${ORGANIZATIONS_BASE}/support-requests/${supportRequestId}`,
  SUPPORT_REQUEST_REPLIES: (supportRequestId: string) =>
    `${ORGANIZATIONS_BASE}/support-requests/${supportRequestId}/replies`
};

const TEMPLATES_BASE = "/templates";

export const TEMPLATE_ENDPOINTS = {
  GET_ALL: `${TEMPLATES_BASE}/`,
  SYNC: `${TEMPLATES_BASE}/sync`,
  CREATE: `${TEMPLATES_BASE}/`,
  DRAFTS: `${TEMPLATES_BASE}/drafts`,
  DRAFT_BY_ID: (draftId: string) => `${TEMPLATES_BASE}/drafts/${draftId}`,
  SUBMIT_DRAFT: (draftId: string) =>
    `${TEMPLATES_BASE}/drafts/${draftId}/submit`,
  GET_BY_ID: (templateId: string) => `${TEMPLATES_BASE}/${templateId}`,
  UPDATE_APPROVED: (templateId: string) => `${TEMPLATES_BASE}/${templateId}`,
  DELETE: (templateId: string) => `${TEMPLATES_BASE}/${templateId}`,
  USAGE: (templateId: string) => `${TEMPLATES_BASE}/${templateId}/usage`,
  LINK_MEDIA: (templateId: string) =>
    `${TEMPLATES_BASE}/${templateId}/link-media`,
  QUICK_REPLY_ROUTES: (templateId: string) =>
    `${TEMPLATES_BASE}/${templateId}/quick-reply-routes`
};

export const SUBSCRIBER_ENDPOINTS = {
  GET_ALL: `${ORGANIZATIONS_BASE}/subscribers`,
  GET_BY_ID: (subscriberId: string) =>
    `${ORGANIZATIONS_BASE}/subscribers/${subscriberId}`,
  UPDATE: (subscriberId: string) =>
    `${ORGANIZATIONS_BASE}/subscribers/${subscriberId}`,
  IMPORT: `${ORGANIZATIONS_BASE}/subscribers/import`,
  BULK_DELETE: `${ORGANIZATIONS_BASE}/subscribers/bulk-delete`,
  BULK_ACTIONS: `${ORGANIZATIONS_BASE}/subscribers/bulk-actions`,
  CONTACT_LIMIT: `${ORGANIZATIONS_BASE}/subscribers/contact-limit`,
  /** Which drips each tag starts or ends, for tag pickers. */
  TAG_EFFECTS: `${ORGANIZATIONS_BASE}/subscribers/tag-effects`,
  EXPORT: `${ORGANIZATIONS_BASE}/subscribers/export`,
  TAGS: `${ORGANIZATIONS_BASE}/tags`,
  TAG_BY_NAME: (tag: string) =>
    `${ORGANIZATIONS_BASE}/tags/${encodeURIComponent(tag)}`,
  TAG_BY_ID: (tagId: string) => `${ORGANIZATIONS_BASE}/tags/${tagId}`,
  SUBSCRIBER_TAGS: (subscriberId: string) =>
    `${ORGANIZATIONS_BASE}/subscribers/${subscriberId}/tags`,
  SUBSCRIBER_TAG_BY_NAME: (subscriberId: string, tag: string) =>
    `${ORGANIZATIONS_BASE}/subscribers/${subscriberId}/tags/${encodeURIComponent(tag)}`,
  BROADCAST_ELIGIBILITY: (subscriberId: string) =>
    `${ORGANIZATIONS_BASE}/subscribers/${subscriberId}/broadcast-eligibility`,
  CAMPAIGN_TOUCHES: (subscriberId: string) =>
    `${ORGANIZATIONS_BASE}/subscribers/${subscriberId}/campaign-touches`,
  INSTAGRAM_PICTURE_REFRESH: (subscriberId: string) =>
    `${ORGANIZATIONS_BASE}/subscribers/${subscriberId}/instagram-picture/refresh`
};

export const QUICK_REPLY_ENDPOINTS = {
  LIST: `${ORGANIZATIONS_BASE}/quick-replies`,
  CREATE: `${ORGANIZATIONS_BASE}/quick-replies`,
  BY_ID: (quickReplyId: string) =>
    `${ORGANIZATIONS_BASE}/quick-replies/${quickReplyId}`
};

const STORES_BASE = `${ORGANIZATIONS_BASE}/stores`;

export const STORE_ENDPOINTS = {
  GET: STORES_BASE,
  CONNECT_WOOCOMMERCE: `${STORES_BASE}/woocommerce/connect`,
  SETTINGS: (connectionId: string) => `${STORES_BASE}/${connectionId}/settings`,
  TEMPLATES: (connectionId: string) =>
    `${STORES_BASE}/${connectionId}/templates`,
  STATUSES: (connectionId: string) => `${STORES_BASE}/${connectionId}/statuses`,
  ORDERS: (connectionId: string) => `${STORES_BASE}/${connectionId}/orders`,
  SUMMARY: (connectionId: string) => `${STORES_BASE}/${connectionId}/summary`,
  CHECK: (connectionId: string) => `${STORES_BASE}/${connectionId}/check`,
  PLUGIN_CODE: (connectionId: string) =>
    `${STORES_BASE}/${connectionId}/plugin-code`,
  CARTS: (connectionId: string) => `${STORES_BASE}/${connectionId}/carts`,
  CART_TEMPLATE: (connectionId: string) =>
    `${STORES_BASE}/${connectionId}/cart-template`,
  BY_ID: (connectionId: string) => `${STORES_BASE}/${connectionId}`
};

// The screens inside Shopify admin (/shopify). Authorized by a Shopify ID
// token per request (client-api/shopifyInstance), not the Whatching login.
const SHOPIFY_BASE = "/shopify";

export const SHOPIFY_ENDPOINTS = {
  SESSION: `${SHOPIFY_BASE}/session`,
  LINK: `${SHOPIFY_BASE}/link`,
  SIGNUP: `${SHOPIFY_BASE}/signup`,
  UNLINK: `${SHOPIFY_BASE}/unlink`,
  STORE: `${SHOPIFY_BASE}/store`,
  STORE_SETTINGS: `${SHOPIFY_BASE}/store/settings`,
  STORE_TEMPLATES: `${SHOPIFY_BASE}/store/templates`,
  STORE_ORDERS: `${SHOPIFY_BASE}/store/orders`,
  STORE_CHECK: `${SHOPIFY_BASE}/store/check`,
  BILLING: `${SHOPIFY_BASE}/billing`,
  BILLING_SYNC: `${SHOPIFY_BASE}/billing/sync`,
  BILLING_SUBSCRIBE: `${SHOPIFY_BASE}/billing/subscribe`,
  BILLING_CANCEL: `${SHOPIFY_BASE}/billing/cancel`,
  BILLING_AI_TOKENS: `${SHOPIFY_BASE}/billing/ai-tokens`
};

export const MEDIA_ENDPOINTS = {
  GET_ALL: `${ORGANIZATIONS_BASE}/media`,
  UPLOAD: `${ORGANIZATIONS_BASE}/media/upload`,
  GET_BY_ID: (mediaId: string) => `${ORGANIZATIONS_BASE}/media/${mediaId}`,
  BULK_DELETE: `${ORGANIZATIONS_BASE}/media/bulk-delete`
};

export const BROADCAST_ENDPOINTS = {
  GET_ALL: `${ORGANIZATIONS_BASE}/broadcasts`,
  CREATE: `${ORGANIZATIONS_BASE}/broadcasts`,
  AUDIENCE_COUNT: `${ORGANIZATIONS_BASE}/broadcasts/audience/count`,
  FLOW_TRIGGERS: `${ORGANIZATIONS_BASE}/broadcasts/flow-triggers`,
  GET_BY_ID: (broadcastId: string) =>
    `${ORGANIZATIONS_BASE}/broadcasts/${broadcastId}`,
  START: (broadcastId: string) =>
    `${ORGANIZATIONS_BASE}/broadcasts/${broadcastId}/start`,
  MESSAGING_LIMIT_RETRY: (broadcastId: string) =>
    `${ORGANIZATIONS_BASE}/broadcasts/${broadcastId}/messaging-limit-retry`,
  CANCEL: (broadcastId: string) =>
    `${ORGANIZATIONS_BASE}/broadcasts/${broadcastId}/cancel`,
  /** Safe sending: resume one paused because Meta flagged its template. */
  RESUME: (broadcastId: string) =>
    `${ORGANIZATIONS_BASE}/broadcasts/${broadcastId}/resume`
};

export const ANALYTICS_ENDPOINTS = {
  DASHBOARD: `${ORGANIZATIONS_BASE}/analytics/dashboard`,
  CAMPAIGNS: `${ORGANIZATIONS_BASE}/analytics/campaigns`,
  /** Check the connected ad account for new ads now (owner/admin). */
  CAMPAIGNS_REFRESH: `${ORGANIZATIONS_BASE}/analytics/campaigns/refresh`,
  CAMPAIGN_BY_ID: (campaignSourceId: string) =>
    `${ORGANIZATIONS_BASE}/analytics/campaigns/${campaignSourceId}`,
  CAMPAIGN_PERFORMANCE: (campaignSourceId: string) =>
    `${ORGANIZATIONS_BASE}/analytics/campaigns/${campaignSourceId}/performance`,
  CONVERSATION_COSTS: `${ORGANIZATIONS_BASE}/analytics/conversation-costs`,
  FREE_REPLIES: `${ORGANIZATIONS_BASE}/analytics/free-replies`,
  TEMPLATE_ANALYTICS: `${ORGANIZATIONS_BASE}/analytics/templates`
};

const BOT_BASE = `${ORGANIZATIONS_BASE}/bot`;

export const BOT_ENDPOINTS = {
  SETTINGS: `${BOT_BASE}/settings`,
  CANVAS_DRAFT: `${BOT_BASE}/canvas/draft`,
  CANVAS_VALIDATE: `${BOT_BASE}/canvas/validate`,
  CANVAS_PUBLISH: `${BOT_BASE}/canvas/publish`,
  CANVAS_PUBLISHED: `${BOT_BASE}/canvas/published`,
  CANVASES: `${BOT_BASE}/canvases`,
  CANVASES_DEACTIVATE: `${BOT_BASE}/canvases/deactivate`,
  CANVAS_STARTERS: `${BOT_BASE}/canvases/starters`,
  CANVAS_BY_ID: (canvasId: string) => `${BOT_BASE}/canvases/${canvasId}`,
  CANVAS_DRAFT_BY_ID: (canvasId: string) =>
    `${BOT_BASE}/canvases/${canvasId}/draft`,
  CANVAS_VALIDATE_BY_ID: (canvasId: string) =>
    `${BOT_BASE}/canvases/${canvasId}/validate`,
  CANVAS_PUBLISH_BY_ID: (canvasId: string) =>
    `${BOT_BASE}/canvases/${canvasId}/publish`,
  CANVAS_STATUS_BY_ID: (canvasId: string) =>
    `${BOT_BASE}/canvases/${canvasId}/status`,
  CANVAS_DISCARD_DRAFT_BY_ID: (canvasId: string) =>
    `${BOT_BASE}/canvases/${canvasId}/discard-draft`,
  CANVAS_VERSIONS_BY_ID: (canvasId: string) =>
    `${BOT_BASE}/canvases/${canvasId}/versions`,
  CANVAS_VERSION_RESTORE_BY_ID: (canvasId: string, versionId: string) =>
    `${BOT_BASE}/canvases/${canvasId}/versions/${versionId}/restore`,
  KNOWLEDGE_SOURCES: `${BOT_BASE}/knowledge-sources`,
  KNOWLEDGE_SEARCH_TEST: `${BOT_BASE}/knowledge-search/test`,
  KNOWLEDGE_TEXT: `${BOT_BASE}/knowledge-sources/text`,
  KNOWLEDGE_UPLOAD: `${BOT_BASE}/knowledge-sources/upload`,
  KNOWLEDGE_SOURCE_BY_ID: (sourceId: string) =>
    `${BOT_BASE}/knowledge-sources/${sourceId}`,
  KNOWLEDGE_SOURCE_TOGGLE: (sourceId: string) =>
    `${BOT_BASE}/knowledge-sources/${sourceId}/toggle`,
  KNOWLEDGE_REINGEST: (sourceId: string) =>
    `${BOT_BASE}/knowledge-sources/${sourceId}/reingest`,
  KNOWLEDGE_CHUNKS: (sourceId: string) =>
    `${BOT_BASE}/knowledge-sources/${sourceId}/chunks`,
  KNOWLEDGE_CHUNK_BY_ID: (chunkId: string) =>
    `${BOT_BASE}/knowledge-chunks/${chunkId}`,
  STATUS: `${BOT_BASE}/status`
};

const CHAT_BASE = `${ORGANIZATIONS_BASE}/chat`;
const CONVERSATIONS_BASE = `${ORGANIZATIONS_BASE}/conversations`;
const MESSAGES_BASE = `${ORGANIZATIONS_BASE}/messages`;

export const CHAT_ENDPOINTS = {
  BOOTSTRAP: `${CHAT_BASE}/bootstrap`
};

export const CONVERSATION_ENDPOINTS = {
  GET_ALL: CONVERSATIONS_BASE,
  GET_BY_ID: (conversationId: string) =>
    `${CONVERSATIONS_BASE}/${conversationId}`,
  MESSAGES: (conversationId: string) =>
    `${CONVERSATIONS_BASE}/${conversationId}/messages`,
  CONTEXT: (conversationId: string) =>
    `${CONVERSATIONS_BASE}/${conversationId}/context`,
  /** The contact's note and tags, by anyone who can reply in the chat. */
  CONTACT: (conversationId: string) =>
    `${CONVERSATIONS_BASE}/${conversationId}/contact`,
  ASSIGN: (conversationId: string) =>
    `${CONVERSATIONS_BASE}/${conversationId}/assign`,
  STATUS: (conversationId: string) =>
    `${CONVERSATIONS_BASE}/${conversationId}/status`,
  READ: (conversationId: string) =>
    `${CONVERSATIONS_BASE}/${conversationId}/read`,
  RESUME_BOT: (conversationId: string) =>
    `${CONVERSATIONS_BASE}/${conversationId}/resume-bot`,
  REPLY: (conversationId: string) =>
    `${CONVERSATIONS_BASE}/${conversationId}/reply`
};

export const MESSAGE_ENDPOINTS = {
  TEMPLATE_SEND: `${MESSAGES_BASE}/template-send`
};

const INSTAGRAM_BASE = `${ORGANIZATIONS_BASE}/instagram`;

export const INSTAGRAM_ENDPOINTS = {
  STATUS: `${INSTAGRAM_BASE}/status`,
  SETTINGS: `${INSTAGRAM_BASE}/settings`,
  CONNECT_LOGIN: `${INSTAGRAM_BASE}/connect-login`,
  SYNC: `${INSTAGRAM_BASE}/sync`,
  DISCONNECT: `${INSTAGRAM_BASE}/disconnect`,
  MEDIA: `${INSTAGRAM_BASE}/media`,
  MEDIA_SYNC: `${INSTAGRAM_BASE}/media/sync`,
  CANVASES: `${INSTAGRAM_BASE}/canvases`,
  CANVAS_STARTERS: `${INSTAGRAM_BASE}/canvases/starters`,
  CANVAS_BY_ID: (canvasId: string) => `${INSTAGRAM_BASE}/canvases/${canvasId}`,
  CANVAS_DRAFT_BY_ID: (canvasId: string) =>
    `${INSTAGRAM_BASE}/canvases/${canvasId}/draft`,
  CANVAS_VALIDATE_BY_ID: (canvasId: string) =>
    `${INSTAGRAM_BASE}/canvases/${canvasId}/validate`,
  CANVAS_PUBLISH_BY_ID: (canvasId: string) =>
    `${INSTAGRAM_BASE}/canvases/${canvasId}/publish`,
  CANVAS_STATUS_BY_ID: (canvasId: string) =>
    `${INSTAGRAM_BASE}/canvases/${canvasId}/status`,
  CANVAS_DISCARD_BY_ID: (canvasId: string) =>
    `${INSTAGRAM_BASE}/canvases/${canvasId}/discard-draft`,
  CANVAS_VERSIONS_BY_ID: (canvasId: string) =>
    `${INSTAGRAM_BASE}/canvases/${canvasId}/versions`,
  CANVAS_VERSION_RESTORE_BY_ID: (canvasId: string, versionId: string) =>
    `${INSTAGRAM_BASE}/canvases/${canvasId}/versions/${versionId}/restore`,
  OVERVIEW: `${INSTAGRAM_BASE}/overview`,
  ACTIVITY: `${INSTAGRAM_BASE}/activity`,
  COMMENT_RULES: `${INSTAGRAM_BASE}/comment-rules`,
  COMMENT_RULE_BY_ID: (ruleId: string) =>
    `${INSTAGRAM_BASE}/comment-rules/${ruleId}`,
  COMMENT_RULE_ENABLE: (ruleId: string) =>
    `${INSTAGRAM_BASE}/comment-rules/${ruleId}/enable`,
  COMMENT_RULE_DISABLE: (ruleId: string) =>
    `${INSTAGRAM_BASE}/comment-rules/${ruleId}/disable`,
  AUTOMATION_LOGS: `${INSTAGRAM_BASE}/automation-logs`
};

const DRIPS_BASE = `${ORGANIZATIONS_BASE}/drips`;

export const DRIP_ENDPOINTS = {
  LIST: DRIPS_BASE,
  CREATE: DRIPS_BASE,
  BY_ID: (dripId: string) => `${DRIPS_BASE}/${dripId}`,
  AUDIENCE_PREVIEW: (dripId: string) =>
    `${DRIPS_BASE}/${dripId}/audience/preview`,
  START: (dripId: string) => `${DRIPS_BASE}/${dripId}/start`,
  CONTACTS: (dripId: string) => `${DRIPS_BASE}/${dripId}/contacts`,
  CONTACT: (dripId: string, contactRowId: string) =>
    `${DRIPS_BASE}/${dripId}/contacts/${contactRowId}`,
  PAUSE: (dripId: string) => `${DRIPS_BASE}/${dripId}/pause`,
  CANCEL_START: (dripId: string) => `${DRIPS_BASE}/${dripId}/cancel-start`,
  RESUME: (dripId: string) => `${DRIPS_BASE}/${dripId}/resume`,
  ARCHIVE: (dripId: string) => `${DRIPS_BASE}/${dripId}/archive`,
  REPORT: (dripId: string) => `${DRIPS_BASE}/${dripId}/report`,
  FOR_CONTACT: (subscriberId: string) => `${DRIPS_BASE}/contact/${subscriberId}`
};

// WhatsApp Forms (backend docs/WHATSAPP_FORMS_FRONTEND_SPEC.md).
const FORMS_BASE = `${ORGANIZATIONS_BASE}/forms`;
export const FORM_ENDPOINTS = {
  LIST: FORMS_BASE,
  READY_MADE: `${FORMS_BASE}/ready-made`,
  BY_ID: (formId: string) => `${FORMS_BASE}/${formId}`,
  PUBLISH: (formId: string) => `${FORMS_BASE}/${formId}/publish`,
  RETIRE: (formId: string) => `${FORMS_BASE}/${formId}/retire`,
  SEND: (formId: string) => `${FORMS_BASE}/${formId}/send`,
  RESPONSES: (formId: string) => `${FORMS_BASE}/${formId}/responses`,
  EXPORT: (formId: string) => `${FORMS_BASE}/${formId}/responses/export`
};

// Bookings (backend bookingRoutes).
const BOOKINGS_BASE = `${ORGANIZATIONS_BASE}/bookings`;
export const BOOKING_ENDPOINTS = {
  LIST: BOOKINGS_BASE,
  AVAILABILITY: `${BOOKINGS_BASE}/availability`,
  BY_ID: (bookingId: string) => `${BOOKINGS_BASE}/${bookingId}`
};

// Settings → API keys (owner/admin; backend branch public-api).
export const API_KEY_ENDPOINTS = {
  LIST: `${ORGANIZATIONS_BASE}/api-keys`,
  CREATE: `${ORGANIZATIONS_BASE}/api-keys`,
  DELETE: (keyId: string) => `${ORGANIZATIONS_BASE}/api-keys/${keyId}`,
  LOGIN_CODE_TEMPLATE: `${ORGANIZATIONS_BASE}/api-keys/login-code-template`
};

/** Settings → Webhooks (owner/admin): events sent to the business's server. */
export const DEVELOPER_WEBHOOK_ENDPOINTS = {
  LIST: `${ORGANIZATIONS_BASE}/developer-webhooks`,
  ONE: (id: string) => `${ORGANIZATIONS_BASE}/developer-webhooks/${id}`,
  ROTATE_SECRET: (id: string) =>
    `${ORGANIZATIONS_BASE}/developer-webhooks/${id}/rotate-secret`,
  TEST: (id: string) => `${ORGANIZATIONS_BASE}/developer-webhooks/${id}/test`,
  DELIVERIES: (id: string) =>
    `${ORGANIZATIONS_BASE}/developer-webhooks/${id}/deliveries`
};

// Meta lead forms: Pages, their forms and the leads they bring.
export const LEAD_FORM_ENDPOINTS = {
  OVERVIEW: `${ORGANIZATIONS_BASE}/lead-forms`,
  LEADS: `${ORGANIZATIONS_BASE}/lead-forms/leads`,
  CONTACT: (subscriberId: string) =>
    `${ORGANIZATIONS_BASE}/lead-forms/contacts/${subscriberId}`,
  CONNECT: `${ORGANIZATIONS_BASE}/lead-forms/connect`,
  PAGES: `${ORGANIZATIONS_BASE}/lead-forms/pages`,
  PAGE: (pageId: string) => `${ORGANIZATIONS_BASE}/lead-forms/pages/${pageId}`,
  REFRESH_FORMS: (pageId: string) =>
    `${ORGANIZATIONS_BASE}/lead-forms/pages/${pageId}/refresh-forms`,
  IMPORT: (formId: string) =>
    `${ORGANIZATIONS_BASE}/lead-forms/forms/${formId}/import`,
  WELCOME: (formId: string) =>
    `${ORGANIZATIONS_BASE}/lead-forms/forms/${formId}/welcome`,
  ADD_WAITING: `${ORGANIZATIONS_BASE}/lead-forms/leads/add-waiting`
};
