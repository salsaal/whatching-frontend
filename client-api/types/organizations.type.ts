import { IntegrationStatus, Organization } from "@/stores/organizationStore";

export type WhatsAppPhoneNumberStatus =
  | "active"
  | "inactive"
  | "plan_locked"
  | "archived";

export interface WhatsAppPhoneNumber {
  _id: string;
  id: string;
  orgId: string;
  wabaId: string;
  phoneNumberId: string;
  displayPhoneNumber?: string;
  verifiedName?: string;
  businessAccountName?: string;
  status: WhatsAppPhoneNumberStatus;
  connectionStatus: "pending" | "ready" | "disconnected";
  isDefault: boolean;
  qualityRating?: string;
  qualityStatus?: string;
  messagingLimitTier?: string;
  messagingLimitCount?: number;
  messagingLimitScope?: "business_portfolio";
  clientBusinessId?: string;
  activeCanvasId?: string;
  coexistenceEnabled?: boolean;
  coexistenceStatus?: "not_enabled" | "enabled" | "disconnected" | "limited";
  coexistenceContactSync?: CoexistenceContactSyncState;
  coexistenceContactSyncRequestId?: string;
  coexistenceContactSyncStatus?: CoexistenceContactSyncState["status"];
  coexistenceContactSyncRequestAttempts?: number;
  coexistenceContactSyncLastReceivedAt?: string;
  coexistenceContactSyncLastProcessedAt?: string;
  coexistenceContactSyncLastError?: string;
  coexistenceContactsAdded?: number;
  coexistenceContactsRemoved?: number;
  coexistenceContactsSkipped?: number;
  /**
   * Numbers linked to the WhatsApp Business app: false once the business
   * stopped importing the phone's contacts. Missing on older backends.
   */
  phoneContactsImport?: boolean;
  /**
   * Bringing in the contacts saved on the phone (WhatsApp Business app
   * numbers only), in a form the card can show as is.
   */
  phoneContactsImportState?: PhoneContactsImportState | null;
  lastHealthCheckAt?: string;
  connectedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  outboundReadiness?: WhatsAppOutboundReadinessState;
  activeAlerts?: Array<{
    code: string;
    severity: "info" | "warning" | "critical";
    message: string;
    createdAt?: string;
    lastTriggeredAt?: string;
  }>;
  /** Meta's view of whether the number can send (backend 0ea0e5b). */
  health?: WhatsAppNumberHealth | null;
  /** The display name customers see, and any change under review. */
  name?: WhatsAppNumberName | null;
}

export interface WhatsAppNumberHealth {
  state: "ok" | "limited" | "blocked" | "unknown";
  /** "WhatsApp is limiting this number.", or null when it's fine. */
  text: string | null;
  /** Meta's own reasons and fixes, in plain sentences. */
  details: string[];
  checkedAt?: string | null;
}

export interface WhatsAppNumberName {
  /** The approved name customers see. */
  current: string | null;
  status: string | null;
  /** "Approved", "Waiting for WhatsApp's review", "Not approved", … */
  statusText: string | null;
  requested: string | null;
  requestedStatus: "PENDING_REVIEW" | "APPROVED" | "DECLINED" | null;
  requestedAt?: string | null;
  /** Approved: finish (enter the PIN) before this date. */
  finishBy: string | null;
  /** Approved, but the 14 days to finish passed: ask again. */
  finishExpired: boolean;
  /** False for numbers also on the WhatsApp Business app. */
  canChange: boolean;
  cannotChangeText: string | null;
  checkedAt?: string | null;
}

export type PhoneContactsImportStatus =
  | "off"
  | "starting"
  | "importing"
  | "done"
  | "retrying"
  | "missed";

export interface PhoneContactsImportState {
  status: PhoneContactsImportStatus;
  /** "Try now" is allowed (starting or retrying, inside Meta's 24 hours). */
  canStart: boolean;
  importedCount: number;
  lastAt?: string | null;
  startedAt?: string | null;
  windowEndsAt?: string | null;
}

export type WhatsAppOutboundReadinessStatus =
  | "not_tested"
  | "template_pending"
  | "testing"
  | "ready"
  | "failed"
  | "inconclusive";

export interface WhatsAppOutboundReadinessState {
  status: WhatsAppOutboundReadinessStatus;
  templateName?: string;
  templateLanguage?: string;
  providerStatus?: "sent" | "delivered" | "read" | "failed";
  providerStatusAt?: string;
  requestedAt?: string;
  verifiedAt?: string;
  failedAt?: string;
  failureCategory?: string;
  failureCode?: string;
  failureMessage?: string;
}

export interface WhatsAppOutboundReadinessResponse {
  status: string;
  message?: string;
  data: {
    phoneNumberId: string;
    senderPhoneNumberId: string;
    readiness: WhatsAppOutboundReadinessState;
    canStartBroadcast?: boolean;
    blocker?: {
      code: string;
      statusCode: number;
      message: string;
      details?: Record<string, unknown> & { paymentSetupUrl?: string };
    } | null;
  };
}

export interface CoexistenceContactSyncState {
  requestId: string | null;
  status:
    | "not_requested"
    | "requesting"
    | "requested"
    | "processing"
    | "active"
    | "failed";
  lastReceivedAt: string | null;
  lastProcessedAt: string | null;
  lastError: string | null;
  contactsActive: number;
  contactsRemoved: number;
  contactsSkipped: number;
  recoveredContactChanges: number;
  warning: string | null;
  maxAttempts: number;
  attemptsUsed: number;
  attemptsRemaining: number;
  subscriberLimit?: number;
  subscribersUsed?: number;
  subscriberSlotsAvailable?: number | null;
}

export interface WhatsAppPhoneNumberSummary {
  planLimit: number | null;
  activeCount: number;
  remainingActiveSlots: number | null;
  nextReplacementAllowedAt: string | null;
  phoneNumbers: WhatsAppPhoneNumber[];
}

export interface WhatsAppPhoneNumbersResponse {
  status: string;
  results?: number;
  data: WhatsAppPhoneNumberSummary & {
    syncedPhoneNumbers?: WhatsAppPhoneNumber[];
  };
}

export interface WhatsAppPhoneNumberResponse {
  status: string;
  data: {
    phoneNumber: WhatsAppPhoneNumber;
    summary?: WhatsAppPhoneNumberSummary;
  };
}

export interface CoexistenceContactSyncResponse {
  status: string;
  message: string;
  data: {
    contactSync: CoexistenceContactSyncState;
    phoneNumber: WhatsAppPhoneNumber;
    whatsAppPhoneNumbers: WhatsAppPhoneNumberSummary;
  };
}

export interface RequestCoexistenceContactSyncPayload {
  phoneNumberRecordId?: string;
  phoneNumberId?: string;
}

export interface OrganizationsResponse {
  status: string;
  results: number;
  data: {
    organizations: Organization[];
  };
}

export interface OrganizationResponse {
  status: string;
  data: {
    organization: Organization;
    subscribedAppsWarning?: string | null;
    /**
     * Connecting: this number already had a free trial in another
     * workspace, so this workspace's free trial (or Shopify test plan) has
     * just ended. trialEndedMessage says so in the backend's words.
     */
    trialEnded?: boolean;
    trialEndedMessage?: string | null;
  };
}

export interface DeleteOrganizationResponse {
  status: string;
  message: string;
  data: {
    deletedOrganizationId: string;
    deletedCounts?: Record<string, number>;
    cloudinaryCleanup?: unknown;
  };
}

export interface IntegrationStatusResponse {
  status: string;
  data: {
    integration: IntegrationStatus;
  };
}

export interface ConnectMetaPayload {
  wabaId: string;
  phoneNumberId: string;
  accessToken?: string;
  code?: string;
  coexistenceEnabled?: boolean;
}

export interface EmbeddedSignupConnectPayload {
  code: string;
  wabaId: string;
  phoneNumberId: string;
  waba_id?: string;
  phone_number_id?: string;
  whatsappBusinessAccountId?: string;
  businessPhoneNumberId?: string;
  businessId?: string;
  business_id?: string;
  event?: string;
  sessionEvent?: string;
  signupEvent?: string;
  authResponse?: {
    code?: string;
    [key: string]: unknown;
  };
  data?: {
    waba_id?: string;
    wabaId?: string;
    phone_number_id?: string;
    phoneNumberId?: string;
    business_id?: string;
    event?: string;
    [key: string]: unknown;
  };
  coexistenceEnabled?: boolean;
}

// Deliberately separate from EmbeddedSignupConnectPayload, which requires
// wabaId/phoneNumberId that don't exist in this flow -- this is a standalone
// ad-account login config, not the WhatsApp embedded signup.
export interface AdAccountSignupCompletePayload {
  code: string;
  data?: { ad_account_ids?: string[]; [key: string]: unknown };
}

export interface AdAccountSignupCompleteResponse {
  status: string;
  data: { adAccountId: string | null; adAccountName: string | null };
}

export interface SubscribeResponse {
  status: string;
  message?: string;
  data: {
    subscriptionId?: string;
    paymentUrl?: string;
    key?: string;
    subscriptionStatus?: string;
    organization?: Organization;
    synced?: boolean;
    startsAt?: string | null;
  };
}

export interface BillingProfile {
  country?: "IN";
  legalName: string;
  billingEmail: string;
  address: string;
  state: string;
  pinCode: string;
  gstin?: string;
}

export interface BillingProfileResponse {
  status: string;
  message?: string;
  data: {
    billingProfile: BillingProfile | null;
    complete: boolean;
  };
}

export interface BillingTransaction {
  _id: string;
  orgId: string;
  amount: number;
  type: string;
  status: string;
  description: string;
  referenceId?: string;
  createdAt: string;
  updatedAt: string;
  __v?: number;
}

export interface BillingHistoryResponse {
  status: string;
  data: {
    transactions: BillingTransaction[];
  };
}

export interface CancelSubscriptionResponse {
  status: string;
  message: string;
  data?: {
    organization?: Organization;
    currentPeriodEnd?: string | null;
    accessUntil?: string | null;
  };
}

export interface SyncSubscriptionResponse {
  status: string;
  data: {
    organization: Organization;
    remoteSubscription?: unknown;
    synced: boolean;
  };
}

export interface ResumeSubscriptionResponse {
  status: string;
  message: string;
  data: {
    resumed: boolean;
    requiresAuthorization: boolean;
    subscriptionId: string;
    replacementSubscriptionId: string;
    paymentUrl: string | null;
    key: string;
    planTier: "basic" | "pro";
    effectiveAt: string;
    organization: Organization;
  };
}

/** POST /billing/store-addon: a Razorpay subscription to authorise. */
/**
 * What adding the Store add-on costs now (GET /billing/store-addon/offer).
 * Bought mid-plan it renews with the plan: today pays only the days until
 * the plan renews, then ₹499 a month on the plan's date.
 */
export interface StoreAddonOffer {
  canBuy: boolean;
  /** Why it can't be bought now, in plain words; null when it can. */
  message: string | null;
  /** The invoice details aren't complete: ask for them before paying. */
  needsBillingProfile: boolean;
  /** When the monthly charge starts; null: it starts today. */
  startsAt: string | null;
  todayPaise: number;
  monthlyPaise: number;
  /** Renews on the plan's date, together with the plan. */
  withPlan: boolean;
  /** Ready to show, e.g. "₹299.40 today for the days until your plan renews on 26 Dec 2026, then ₹499 a month with your plan." */
  summary: string;
}

export interface StoreAddonOfferResponse {
  status: string;
  data: StoreAddonOffer;
}

export interface StartStoreAddonResponse {
  status: string;
  /** The offer's summary line. */
  message?: string;
  data: Omit<StoreAddonOffer, "canBuy" | "message" | "needsBillingProfile"> & {
    subscriptionId: string;
    paymentUrl: string | null;
    key: string;
    /** An unpaid checkout from earlier, handed back. */
    reused: boolean;
  };
}

/**
 * Contact packs (GET /billing/contact-packs, owners): +5,000 contacts in the
 * sending list each, ₹499/month incl. GST, renewing with the plan.
 */
export interface ContactPackOffer {
  packSize: number;
  /** "₹499/month incl. GST" */
  priceLabel: string;
  pricePaise: number;
  /** The most this plan can have (Basic 2, Pro 10; 0 on Enterprise). */
  max: number;
  /** Paid for (or given) and working now. */
  inForce: number;
  /** How many renew with the plan. */
  renewing: number;
  renewsAt: string | null;
  /** Removed but still paid: when they stop. */
  endsAt: string | null;
  /** An unpaid checkout from earlier. */
  pendingCheckout: { quantity: number; paymentUrl: string } | null;
  /** Given by the Whatching team. */
  granted: { quantity: number; until: string } | null;
  canBuy: boolean;
  /** Why they can't be bought now, in plain words; null when they can. */
  message: string | null;
  needsBillingProfile: boolean;
  /** Only when a number was asked for and it's allowed. */
  quote?: {
    quantity: number;
    currentPacks: number;
    todayPaise: number;
    monthlyPaise: number;
    startsAt: string;
    /** "₹249.50 today for the added packs until your plan renews on 9 Jan 2027, then ₹998 a month with your plan." */
    summary: string;
  };
}

export interface ContactPackOfferResponse {
  status: string;
  data: ContactPackOffer;
}

/** POST /billing/contact-packs with a number: a checkout to pay. */
export interface StartContactPacksResponse {
  status: string;
  message?: string;
  data: {
    paymentUrl: string | null;
    quantity: number;
    summary: string;
    todayPaise?: number;
    monthlyPaise?: number;
    startsAt?: string;
    /** An unpaid checkout from earlier, handed back. */
    reused: boolean;
    key?: string;
    /** Not sent yet; with it the payment window opens in the app. */
    subscriptionId?: string;
  };
}

/** POST /billing/contact-packs with 0: they stop renewing. */
export interface RemoveContactPacksResponse {
  status: string;
  /** "Your contact packs won't renew. They keep working until 9 Jan 2027." */
  message: string;
  data: { contactPacks: unknown };
}

export interface SyncContactPacksResponse {
  status: string;
  data: { contactPacks: unknown; organization: Organization };
}

/** How often a plan is paid (backend Phase 3). */
export type BillingPeriod = "monthly" | "quarterly" | "yearly";

/** One way to pay for Basic or Pro. Paise; before GST unless it says charge. */
export interface BillingPlanPeriod {
  period: BillingPeriod;
  months: number;
  /** The headline price a month, ending in …99. */
  perMonthPaise: number;
  /** Billed each period: perMonthPaise × months. */
  pricePaise: number;
  /** That bill with GST, to the paisa. */
  chargePaise: number;
  /** Against paying monthly for as long; shown in rupees. */
  savingPaise: number;
  /** Yearly: the payment window shows cards only. */
  cardOnly: boolean;
}

/** One plan from GET /billing/plans. Prices in paise; null limits: no limit. */
export interface BillingPlan {
  tier: "basic" | "pro" | "enterprise";
  name: string;
  /** Enterprise: set up by the Whatching team. */
  byRequest: boolean;
  /** Before GST. */
  pricePaise: number | null;
  /** What's charged each month, GST included; null if it couldn't be read. */
  chargePaise: number | null;
  gstPercent: number;
  /**
   * Monthly, every 3 months, yearly: only the periods offered, monthly
   * always. Missing from older answers (monthly only).
   */
  periods?: BillingPlanPeriod[];
  limits: {
    broadcastContacts: number | null;
    whatsappNumbers: number | null;
    teamMembers: number | null;
    aiTokensPerMonth: number | null;
  };
  features: {
    broadcastsAndDrips: boolean;
    aiReplies: boolean;
    flowBuilder: boolean;
    instagram: boolean;
    forms: boolean;
    storeIncluded: boolean;
    /** Settings → API keys (Pro and Enterprise). */
    api?: boolean;
  };
}

export interface BillingPlansResponse {
  status: string;
  data: {
    plans: BillingPlan[];
    storeAddon: { chargePaise: number; priceIncludesGst: boolean };
    /** Backend fff058a: what one contact pack adds and costs. */
    contactPack?: {
      chargePaise: number;
      priceIncludesGst: boolean;
      packSize: number;
      max: Record<string, number>;
    };
  };
}

export interface UpcomingPaymentItem {
  /** contact_packs: "2 contact packs", from backend fff058a. */
  kind: "plan" | "store_addon" | "contact_packs";
  label: string;
  amountPaise: number | null;
}

export interface UpcomingPayment {
  date: string;
  items: UpcomingPaymentItem[];
  /** Null when an item's amount couldn't be read. */
  totalPaise: number | null;
}

/**
 * GET /billing/summary: only what Whatching charges, only future dates.
 * A scheduled downgrade or an approved upgrade already shows the new price.
 */
/**
 * What a plan change costs (GET /billing/change-plan/preview, owners). For an
 * upgrade, today's amount is the difference for the days left, worked out
 * the way Razorpay charges it. "new_plan": no subscription yet (or a trial).
 */
export interface PlanChangePreview {
  kind: "upgrade" | "downgrade" | "same_plan" | "new_plan";
  period?: "monthly" | "quarterly" | "yearly";
  todayAmountPaise: number | null;
  todayAmountText?: string | null;
  renewalAt?: string | null;
  renewalAmountPaise?: number | null;
  renewalAmountText?: string | null;
  /** Downgrade: when the new plan starts. */
  startsAt?: string | null;
  message?: string;
}

export interface PlanChangePreviewResponse {
  status: string;
  data: PlanChangePreview;
}

export interface BillingSummaryResponse {
  status: string;
  data: {
    upcoming: {
      billedBy: "whatching" | "shopify" | null;
      payments: UpcomingPayment[];
      next: UpcomingPayment | null;
    };
    /**
     * Razorpay's public key (backend 02a01bb), to open the payment window
     * for a change still waiting for approval.
     */
    key?: string;
  };
}

export interface CancelStoreAddonResponse {
  status: string;
  message: string;
  data: { storeAddon: unknown };
}

export interface SyncStoreAddonResponse {
  status: string;
  data: { storeAddon: unknown; organization: Organization };
}

export type ChangePlanOutcome =
  /** A new period from the renewal, card on file: nothing to pay. */
  | "period_change_scheduled"
  | "upgraded"
  | "upgrade_pending"
  | "downgrade_scheduled"
  | "already_on_plan"
  | "already_scheduled"
  | "pending_change_canceled"
  | "scheduled_change_canceled"
  | "replacement_pending"
  | "replacement_requires_authorization";

export interface ChangePlanResponse {
  status: string;
  message?: string;
  data?: {
    organization?: Organization;
    subscriptionId?: string;
    replacementSubscriptionId?: string;
    key?: string;
    paymentUrl?: string;
    outcome?: ChangePlanOutcome;
    /** replacement_requires_authorization: Pro starts once authorised. */
    appliesImmediately?: boolean;
    upfrontAmountPaise?: number | null;
    changed?: boolean;
    scheduled?: boolean;
    requiresAuthorization?: boolean;
    paymentMethodReplacement?: boolean;
    effectiveAt?: string | null;
    planTier?: string;
    requestedPlanTier?: "basic" | "pro";
    billingPeriod?: BillingPeriod;
    requestedBillingPeriod?: BillingPeriod;
    [key: string]: unknown;
  };
}

export interface StartTrialResponse {
  status: string;
  message: string;
  data: {
    organization: Organization;
    trial?: {
      active: boolean;
      tier: "basic" | "pro";
      startedAt: string;
      endsAt: string;
      days: number;
      creditCardRequired?: boolean;
    };
  };
}

export type SupportRequestCategory =
  | "billing"
  | "integration"
  | "contact_sync"
  | "data_recovery"
  | "plan_limit"
  | "technical"
  | "other";
export type SupportRequestPriority = "low" | "normal" | "high" | "urgent";
export type SupportRequestStatus =
  | "open"
  | "in_review"
  | "resolved"
  | "archived";

export interface SupportRequest {
  _id: string;
  category: SupportRequestCategory;
  priority: SupportRequestPriority;
  status: SupportRequestStatus;
  subject: string;
  message: string;
  images?: Array<{
    url: string;
    name: string;
    mimeType?: string;
    fileSize?: number;
  }>;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
  /** Our team's answers and the customer's, oldest first. */
  replies?: SupportRequestReply[];
  lastReplyFrom?: "support" | "customer";
  lastReplyAt?: string;
}

export interface SupportRequestReply {
  from: "support" | "customer";
  authorName?: string;
  message: string;
  createdAt: string;
}

export interface SupportRequestsResponse {
  status: string;
  results: number;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  data: { supportRequests: SupportRequest[] };
}

export interface SupportRequestResponse {
  status: string;
  message?: string;
  data: { supportRequest: SupportRequest };
}

export interface CreateSupportRequestPayload {
  category?: SupportRequestCategory;
  priority?: SupportRequestPriority;
  subject: string;
  message: string;
  context?: Record<string, unknown>;
  images?: File[];
}

export interface TeamMember {
  _id: string;
  userId: {
    _id: string;
    name: string;
    email: string;
    phoneNumber?: string;
  };
  orgId: string;
  role: "owner" | "admin" | "agent" | string;
  status: "active" | "invited" | "disabled" | string;
  permissionGrants?: string[];
  effectivePermissionGrants?: string[];
  permissionAccess?: PermissionAccessState;
  effectivePermissionAccess?: PermissionAccessState;
  createdAt: string;
  updatedAt: string;
}

export type PermissionAccessLevel = "none" | "view" | "reply" | "manage";

export interface PermissionLevelDefinition {
  value: PermissionAccessLevel;
  label: string;
  grants?: string[];
}

export interface PermissionCapability {
  key: string;
  label: string;
  permission: string;
}

export interface PermissionAccessStateEntry {
  access: PermissionAccessLevel;
  capabilities: Record<string, boolean>;
}

export type PermissionAccessState = Record<string, PermissionAccessStateEntry>;

export interface PermissionGroup {
  key: string;
  label: string;
  description?: string;
  accessControl?: {
    type: "level";
    permissionKeys?: string[];
    levels?: PermissionLevelDefinition[];
  };
  capabilities?: PermissionCapability[];
}

// The caller's own role and effective grants in the active organization.
export interface CurrentMembership {
  role: "owner" | "admin" | "agent" | string | null;
  effectivePermissionGrants: string[];
  permissionSchema?: PermissionGroup[];
}

export interface MyMembershipResponse {
  status: string;
  data: {
    membership: {
      id: string;
      role: "owner" | "admin" | "agent" | string;
      status: string;
      permissionGrants?: string[];
      effectivePermissionGrants?: string[];
    };
    permissionSchema?: PermissionGroup[];
  };
}

export interface TeamResponse {
  status: string;
  results: number;
  data: {
    team: TeamMember[];
    permissionSchema?: PermissionGroup[];
    defaultAgentPermissionAccess?: PermissionAccessState;
  };
}

/** Invite someone to the team by email; they join once they accept. */
export interface TeamInvitePayload {
  email: string;
  role?: "agent" | "admin";
  permissionAccess?: PermissionAccessState;
}

/** An open invite: "expired" ones can be sent again. */
export interface TeamInvite {
  id: string;
  email: string;
  role: "agent" | "admin" | string;
  permissions: string[];
  status: "pending" | "expired" | string;
  invitedAt: string;
  lastSentAt: string;
  expiresAt: string;
  invitedBy: { id: string; name: string } | null;
}

export interface TeamInviteResponse {
  status: string;
  message?: string;
  data: { invite: TeamInvite };
}

export interface TeamInvitesResponse {
  status: string;
  data: { invites: TeamInvite[] };
}

/** Is the owner's free trial still on offer for this workspace? */
export interface TrialAvailabilityResponse {
  status: string;
  data: {
    trialAvailable: boolean;
    /** Why not, in plain words; null when it is available. */
    trialUnavailableMessage: string | null;
  };
}

export interface InvoicePartySnapshot {
  legalName: string;
  address: string;
  state: string;
  pinCode?: string;
  gstin?: string;
  email?: string;
}

export interface Invoice {
  _id: string;
  orgId: string;
  invoiceNumber: string;
  financialYear: string;
  source: "subscription_payment" | "wallet_topup" | "ai_token_topup";
  provider: "razorpay";
  status: "pending" | "sent" | "failed";
  invoiceDate: string;
  paidAt: string;
  amountTotalPaise: number;
  taxableAmountPaise: number;
  gstAmountPaise: number;
  cgstAmountPaise: number;
  sgstAmountPaise: number;
  igstAmountPaise: number;
  taxMode: "cgst_sgst" | "igst";
  pricingMode: "inclusive" | "exclusive";
  gstRate: number;
  description: string;
  seller: InvoicePartySnapshot;
  buyer: InvoicePartySnapshot;
  emailSentAt?: string;
  attemptCount: number;
  lastError?: string;
  pdfAvailable: boolean;
}

export interface InvoicesResponse {
  status: string;
  data: {
    invoices: Invoice[];
  };
}

export interface RetryInvoiceResponse {
  status: string;
  message: string;
}

export interface AiTokenPackage {
  packageId: "1m" | "3m" | "5m" | "10m";
  label: string;
  tokens: number;
  baseAmountPaise: number;
  gstRate: number;
  gstAmountPaise: number;
  amountPaise: number;
  currency: "INR";
  pricingMode: "exclusive";
}

export interface AiTokenPackagesResponse {
  status: string;
  data: {
    packages: AiTokenPackage[];
  };
}

export interface AiTokenUsage {
  used: number;
  reserved: number;
  purchased: number;
  committed: number;
  includedRemaining: number;
  topUpRemaining: number;
  remaining: number;
  cycleStartedAt: string | null;
  cycleResetsAt: string | null;
}

export interface AiTokenUsageResponse {
  status: string;
  data: {
    usage: AiTokenUsage | null;
    includedLimit: number;
    planTier: string;
  };
}

export interface AiTokenTopupResponse {
  status: string;
  message: string;
  data: {
    packageId: string;
    label: string;
    tokens: number;
    baseAmountPaise: number;
    gstAmountPaise: number;
    amountPaise: number;
    currency: "INR";
    pricingMode: "exclusive";
    orderId: string;
    referenceId: string;
    key: string;
    prefill: {
      name?: string;
      email?: string;
      contact?: string;
    };
  };
}

export interface VerifyAiTokenTopupPayload {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface VerifyAiTokenTopupResponse {
  status: string;
  message: string;
  data: {
    usage: AiTokenUsage | null;
    includedLimit: number;
  };
}

export interface AdAccount {
  id: string;
  name: string;
  account_status?: number;
  currency?: string;
}

export interface AdAccountsResponse {
  status: string;
  data: {
    adAccounts: AdAccount[];
    connectedAdAccountId: string | null;
    // null when a disconnect is allowed now; otherwise when the 15-day
    // cooldown ends (ISO date).
    disconnectAvailableAt?: string | null;
  };
}

export interface SelectAdAccountResponse {
  status: string;
  message: string;
  data: {
    adAccountId: string;
    adAccountName: string | null;
  };
}
