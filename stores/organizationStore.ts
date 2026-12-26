import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export interface OrganizationMetaConfig {
  status?: "pending" | "ready" | "failed" | string;
  businessAccountName?: string;
  clientBusinessId?: string;
  connectedAt?: string;
  displayPhoneNumber?: string;
  lastHealthCheckAt?: string;
  phoneNumberId?: string;
  wabaId?: string;
  messagingLimitTier?: string;
  messagingLimitCount?: number;
  messagingLimitScope?: "business_portfolio";
  adAccountId?: string;
  adAccountName?: string;
  lastAdAccountDisconnectedAt?: string;
  /** Meta's warnings for the whole business account. */
  activeAlerts?: Array<{
    code: string;
    severity?: "info" | "warning" | "critical" | string;
    message?: string;
    lastTriggeredAt?: string;
  }>;
}

export interface OrganizationUsage {
  aiTokensUsed: number;
  subscribersCount: number;
  lastMessageAt?: string | null;
}

export interface OrganizationMessagingBilling {
  paymentSetupUrl?: string | null;
  [key: string]: unknown;
}

export interface OrganizationBillingProfile {
  country?: "IN";
  legalName: string;
  billingEmail: string;
  address: string;
  state: string;
  pinCode: string;
  gstin?: string;
}

export type StoreAddonStatus =
  | "none"
  | "pending"
  | "authenticated"
  | "active"
  | "past_due"
  | "halted"
  | "cancelled";

/**
 * From GET /organizations: whether the store features work now, and the
 * Store add-on's state (backend organizationSerialization.ts).
 */
export interface OrganizationStoreAccess {
  available: boolean;
  /** Why it works: Enterprise, the free trial, a free grant, or the add-on. */
  reason: "plan" | "trial" | "grant" | "addon" | null;
  priceMonthly: number;
  /** The price already includes GST ("₹499/month incl. GST"). */
  priceIncludesGst?: boolean;
  gstPercent: number;
  addon: {
    status: StoreAddonStatus;
    source?: "razorpay" | "shopify" | "grant" | null;
    /** Paid up to this date. */
    paidThrough: string | null;
    cancelAtPeriodEnd: boolean;
    /** A purchase made during the trial, a grant or a paid month starts then. */
    startsAt: string | null;
    /** Only while a checkout is unpaid. */
    checkoutUrl: string | null;
    /** A renewal failed: the store works until then. */
    graceUntil: string | null;
    /** Given free by Whatching until then. */
    grantedUntil: string | null;
    /** Bought mid-plan: renews on the plan's date, together with the plan. */
    startsWithPlan?: boolean;
  };
}

/** The workspace's one Shopify app subscription. */
export interface OrganizationShopifyBilling {
  shopDomain?: string | null;
  product?: "basic_store" | "pro_store" | "store_addon" | null;
  /** Shopify's status: ACTIVE, FROZEN, PENDING, CANCELLED, … */
  status?: string | null;
  trialEndsAt?: string | null;
  currentPeriodEnd?: string | null;
}

export interface AddOnsToRestore {
  storeAddon: boolean;
  /** How many contact packs to add back. */
  contactPacks: number;
  stoppedAt: string;
}

export interface Organization {
  _id: string;
  /** The contact limit banner (backend 5c40565). */
  contactLimitStatus?: {
    state: "ok" | "near" | "over_warning" | "over_stopped" | "none";
    overSince: string | null;
    /** When new broadcasts and drip joins stop (7 days after going over). */
    stopsAt: string | null;
  };
  name: string;
  slug: string;
  timezone?: string;
  planTier: string;
  subscriptionStatus: string;
  subscriptionCancelAtPeriodEnd?: boolean;
  subscriptionCurrentPeriodStart?: string;
  subscriptionCurrentPeriodEnd?: string;
  /** How often the plan is paid (Phase 3); missing means monthly. */
  billingPeriod?: "monthly" | "quarterly" | "yearly";
  /** The period a change waiting for the renewal moves to. */
  scheduledBillingPeriod?: "monthly" | "quarterly" | "yearly" | null;
  subscriptionCanceledAt?: string;
  razorpaySubscriptionId?: string;
  scheduledPlanTier?: "basic" | "pro" | null;
  scheduledPlanChangeAt?: string | null;
  pendingRazorpaySubscriptionId?: string | null;
  pendingRazorpaySubscriptionTier?: "basic" | "pro" | null;
  pendingRazorpaySubscriptionStatus?: string | null;
  pendingRazorpaySubscriptionStartsAt?: string | null;
  pendingRazorpaySubscriptionCheckoutUrl?: string | null;
  lastPlanChangeFailureReason?: string | null;
  lastPlanChangeFailureAt?: string | null;
  paymentFailedAt?: string | null;
  paymentGraceUntil?: string | null;
  /**
   * Set by a Whatching admin: nothing is sent for this workspace until it's
   * unpaused (sends answer 403). Not the same as a paused subscription.
   */
  pausedAt?: string | null;
  /** Pro paid up front until the new autopay takes over at this date. */
  prepaidUpgradeTier?: "pro" | null;
  prepaidUpgradeUntil?: string | null;
  trialPlanTier?: "basic" | "pro" | null;
  trialStartedAt?: string;
  trialEndsAt?: string;
  trialConsumedAt?: string;
  /** Why the trial is used up: taken, or replaced by free access. */
  trialConsumedReason?: "free_trial" | "complimentary_plan" | null;
  /** The latest free access from the Whatching team, kept after it ends. */
  complimentaryPlan?: {
    tier?: string | null;
    until?: string | null;
    grantedAt?: string | null;
  } | null;
  /**
   * A plan given free by the Whatching team, older grants with no
   * complimentaryPlan record included (the backend's billing-email rule).
   * Null when the plan is paid for or has ended. Missing from older API
   * answers: see getFreePlan.
   */
  freePlan?: { tier?: string | null; until?: string | null } | null;
  /**
   * The one plain billing line from the server, e.g. "Pro, renews on
   * 10 Jan." Missing from older API answers.
   */
  billingState?: {
    state:
      | "trial"
      | "active"
      | "ending"
      | "payment_problem"
      | "change_coming"
      | "none";
    headline: string;
    date?: string | null;
  } | null;
  trialStartedBy?: string | null;
  billingProfile?: OrganizationBillingProfile | null;
  storeAccess?: OrganizationStoreAccess;
  /**
   * After a cancelled plan is resumed: the Store add-on and contact packs
   * the cancel stopped, to offer back for 60 days. null: nothing to offer.
   */
  addOnsToRestore?: AddOnsToRestore | null;
  /**
   * "shopify": the plan, Store add-on and AI tokens are billed through the
   * Whatching app inside Shopify admin, so no Razorpay checkout may show.
   */
  billingProvider?: "razorpay" | "shopify";
  shopifyBilling?: OrganizationShopifyBilling | null;
  /** The plan in effect now (planTier is the same, from the backend). */
  effectivePlanTier?: string;
  metaConfig: OrganizationMetaConfig;
  messagingBilling?: OrganizationMessagingBilling | null;
  usage: OrganizationUsage;
  createdAt: string;
  updatedAt: string;
  __v?: number;
  /** From GET /my-organizations: the current user's role in this org. */
  myRole?: "owner" | "admin" | "agent";
  /** From GET /my-organizations: active WhatsApp numbers in this org. */
  activePhoneNumberCount?: number;
  /** From GET /my-organizations, after the backend deploy. */
  unreadConversationCount?: number;
  /** From GET /my-organizations: the first three active numbers, default first. */
  activePhoneNumbers?: {
    displayPhoneNumber?: string | null;
    verifiedName?: string | null;
  }[];
  /** From GET /my-organizations: the latest chat message, or null for none. */
  lastMessageAt?: string | null;
}

export interface IntegrationStatus {
  state: string;
  wabaId?: string;
  phoneNumberId?: string;
  businessAccountName?: string;
  displayPhoneNumber?: string;
  connectedAt?: string;
  webhookVerified?: boolean;
  webhookVerifiedAt?: string | null;
  lastHealthCheckAt?: string;
  lastTemplateSyncAt?: string | null;
}

interface OrganizationState {
  organizations: Organization[];
  activeOrganization: Organization | null;
  integration: IntegrationStatus | null;
  ownerUserId: string | null;
  hasHydrated: boolean;
  selectedWhatsAppPhoneNumberByOrg: Record<string, string>;
  setOrganizationOwner: (userId: string | null) => void;
  setOrganizations: (organizations: Organization[]) => void;
  addOrganization: (organization: Organization) => void;
  upsertOrganization: (organization: Organization) => void;
  setActiveOrganization: (organization: Organization | null) => void;
  setIntegration: (integration: IntegrationStatus | null) => void;
  setSelectedWhatsAppPhoneNumber: (
    organizationId: string,
    phoneNumberId: string
  ) => void;
  clearOrganizations: () => void;
  setHasHydrated: (hasHydrated: boolean) => void;
}

const readPersistedAuthUserId = (): string | null => {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem("whatching-auth");
    const id = raw ? JSON.parse(raw)?.state?.user?._id : null;
    return typeof id === "string" && id ? id : null;
  } catch {
    return null;
  }
};

export const useOrganizationStore = create<OrganizationState>()(
  persist(
    (set) => ({
      organizations: [],
      activeOrganization: null,
      integration: null,
      ownerUserId: null,
      hasHydrated: false,
      selectedWhatsAppPhoneNumberByOrg: {},
      setOrganizationOwner: (userId) => set({ ownerUserId: userId }),
      setOrganizations: (organizations) =>
        set((state) => {
          const activeOrganization = state.activeOrganization?._id
            ? organizations.find(
                (organization) =>
                  organization._id === state.activeOrganization?._id
              ) || null
            : null;

          if (typeof window !== "undefined" && !activeOrganization) {
            localStorage.removeItem("orgId");
          }

          return { organizations, activeOrganization };
        }),
      addOrganization: (organization) =>
        set((state) => ({
          organizations: [
            organization,
            ...state.organizations.filter((org) => org._id !== organization._id)
          ]
        })),
      upsertOrganization: (organization) =>
        set((state) => ({
          organizations: state.organizations.some(
            (org) => org._id === organization._id
          )
            ? state.organizations.map((org) =>
                org._id === organization._id ? organization : org
              )
            : [organization, ...state.organizations],
          activeOrganization:
            state.activeOrganization?._id === organization._id
              ? organization
              : state.activeOrganization
        })),
      setActiveOrganization: (organization) => {
        if (typeof window !== "undefined") {
          if (organization?._id) {
            localStorage.setItem("orgId", organization._id);
          } else {
            localStorage.removeItem("orgId");
          }
        }

        set({ activeOrganization: organization });
      },
      setIntegration: (integration) => set({ integration }),
      setSelectedWhatsAppPhoneNumber: (organizationId, phoneNumberId) =>
        set((state) => ({
          selectedWhatsAppPhoneNumberByOrg: {
            ...state.selectedWhatsAppPhoneNumberByOrg,
            [organizationId]: phoneNumberId
          }
        })),
      clearOrganizations: () => {
        if (typeof window !== "undefined") {
          localStorage.removeItem("orgId");
        }

        set({
          organizations: [],
          activeOrganization: null,
          integration: null,
          ownerUserId: null,
          selectedWhatsAppPhoneNumberByOrg: {}
        });
      },
      setHasHydrated: (hasHydrated) => set({ hasHydrated })
    }),
    {
      name: "whatching-organizations",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        organizations: state.organizations,
        activeOrganization: state.activeOrganization,
        integration: state.integration,
        ownerUserId: state.ownerUserId,
        selectedWhatsAppPhoneNumberByOrg: state.selectedWhatsAppPhoneNumberByOrg
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          // Saved organisations only belong to a known user. Older sessions
          // never stored an owner, which wiped the active organisation on
          // every full page load (and sent direct URLs to /workspaces).
          // Login already clears state that belonged to someone else, so the
          // signed-in user saved by the auth store is the right owner.
          if (
            !state.ownerUserId &&
            (state.activeOrganization || state.organizations.length)
          ) {
            const authUserId = readPersistedAuthUserId();
            if (authUserId) state.setOrganizationOwner(authUserId);
            else state.clearOrganizations();
          }

          // The active organisation is stored in the "orgId" key too (what
          // API requests send). If the persisted selection was lost but that
          // key and the list survived, pick it back up.
          if (!state.activeOrganization && typeof window !== "undefined") {
            const savedId = localStorage.getItem("orgId");
            const saved = savedId
              ? state.organizations.find((item) => item._id === savedId)
              : null;
            if (saved) state.setActiveOrganization(saved);
          }
        }

        state?.setHasHydrated(true);
      }
    }
  )
);
