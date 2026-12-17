// The screens inside Shopify admin (/shopify). Shapes follow the backend's
// /api/v1/shopify routes; see docs/SHOPIFY_EMBEDDED_FRONTEND_SPEC.md in the
// backend repo.

import type { OrganizationStoreAccess } from "@/stores/organizationStore";

import type {
  StoreResponse,
  StoreTemplateChoice,
  UpdateStoreSettingsPayload
} from "./stores.type";

export interface ShopifyShopInfo {
  domain: string;
  name: string;
  /** The store address's two-letter country ("US"), or null. */
  country?: string | null;
}

export interface ShopifyLinkInfo {
  workspaceName: string;
  linkedAt?: string | null;
}

export interface ShopifySession {
  shop: ShopifyShopInfo;
  /** null until the store is linked to a Whatching workspace. */
  link: ShopifyLinkInfo | null;
  /** The shop owner's email and name from Shopify, while not linked. */
  signupPrefill?: { email: string | null; name: string | null } | null;
}

/**
 * Unlinking a store (inside Shopify admin or from the Store page) cancels
 * its Shopify subscription; what was paid runs to paidUntil.
 */
export interface ShopifyUnlinkBilling {
  cancelled: boolean;
  paidUntil: string | null;
}

export interface ShopifySessionResponse {
  status: string;
  /** shopifyBilling: only in the Unlink response. */
  data: ShopifySession & { shopifyBilling?: ShopifyUnlinkBilling };
}

export interface ShopifyLinkPayload {
  email: string;
  password: string;
  optInConfirmed: true;
  workspaceId?: string;
  /** After "Connect this store instead?": move the workspace to this store. */
  replaceStore?: true;
}

export interface ShopifyWorkspaceChoice {
  id: string;
  name: string;
}

export interface ShopifyLinkResponse {
  status: string;
  /**
   * Linked (shop + link), or, for someone in several workspaces, the list
   * to choose from; the same request then goes again with `workspaceId`.
   */
  data:
    | (ShopifySession & { needsWorkspace?: false; needsStoreSwitch?: false })
    | {
        needsWorkspace: true;
        needsStoreSwitch?: false;
        workspaces: ShopifyWorkspaceChoice[];
      }
    | {
        /** The workspace already has another Shopify store. */
        needsStoreSwitch: true;
        needsWorkspace?: false;
        workspace: ShopifyWorkspaceChoice;
        currentStore: { name: string; billedThere: boolean };
      };
}

/** The Store page's data, plus what the setup checklist needs. */
export type ShopifyStoreData = StoreResponse["data"] & {
  workspace: { id?: string; name: string };
  /**
   * The Whatching account to sign in with on the website: whoever linked
   * the store, or the workspace owner. null when there isn't one.
   */
  account?: { email: string; emailConfirmed: boolean } | null;
  whatsappConnected: boolean;
  /** A message for one of this store's orders has gone out on WhatsApp. */
  orderMessageSent?: boolean;
  /** The Whatching website, for things that happen there. */
  whatchingUrl: string;
  /** Approved and in-review templates, for the message pickers. */
  templates: StoreTemplateChoice[];
};

export interface ShopifyStoreResponse {
  status: string;
  data: ShopifyStoreData;
}

export type ShopifyStoreSettingsPayload = UpdateStoreSettingsPayload;

/** "I'm new to Whatching": an account and workspace made inside Shopify. */
export interface ShopifySignupPayload {
  name: string;
  email: string;
  phoneNumber: string;
  countryIso?: string;
  password: string;
  /** Optional; if sent, it must match. */
  passwordConfirm?: string;
  businessName: string;
  optInConfirmed: true;
}

export interface ShopifySignupResponse {
  status: string;
  message?: string;
  data: ShopifySession;
}

export type ShopifyProductKey = "basic_store" | "pro_store" | "store_addon";

export interface ShopifyBillingProduct {
  key: ShopifyProductKey;
  name: string;
  priceMonthly: number;
  /** What Shopify charges the store in: INR, or USD for everyone else. */
  currency: string;
  trialDays: number;
}

export interface ShopifyAiTokenPack {
  id: "1m" | "3m" | "5m" | "10m";
  label: string;
  tokens: number;
  price: number;
  currency: string;
}

/** GET /shopify/billing and POST /shopify/billing/sync. */
export interface ShopifyBilling {
  /** bundle: plan + store through Shopify; addon: only the Store add-on. */
  path: "bundle" | "addon" | "none";
  billedBy: "shopify" | "whatching";
  products: ShopifyBillingProduct[];
  current: {
    product: ShopifyProductKey | null;
    status: string | null;
    trialEndsAt: string | null;
    currentPeriodEnd: string | null;
  };
  plan: { tier: string; status?: string; periodEnd?: string | null };
  storeAccess?: OrganizationStoreAccess;
  aiTokenPacks: ShopifyAiTokenPack[];
}

export interface ShopifyBillingResponse {
  status: string;
  data: ShopifyBilling;
}

/** Shopify's approval page, opened top-level. */
export interface ShopifyConfirmationResponse {
  status: string;
  data: { confirmationUrl: string };
}
