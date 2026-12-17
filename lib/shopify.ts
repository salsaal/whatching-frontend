// Helpers for the screens inside Shopify admin (/shopify). No browser or
// React imports: middleware.ts uses this file too.

import type { AxiosError } from "axios";

export const SHOPIFY_ADMIN_ORIGIN = "https://admin.shopify.com";

// The shop as Shopify sends it: the full name.myshopify.com domain.
const SHOP_DOMAIN = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/;

export const isShopifyPath = (pathname: string) =>
  pathname === "/shopify" || pathname.startsWith("/shopify/");

/**
 * The frame-ancestors policy for a /shopify page: the store's own admin
 * domain when `shop` is a real one, and always Shopify admin.
 */
export const shopifyFrameAncestors = (shop?: string | null) => {
  const ancestors =
    shop && SHOP_DOMAIN.test(shop)
      ? `https://${shop} ${SHOPIFY_ADMIN_ORIGIN}`
      : SHOPIFY_ADMIN_ORIGIN;
  return `frame-ancestors ${ancestors};`;
};

/** Store calls answer 409 not_linked once the store isn't linked any more. */
export const isNotLinkedError = (error: unknown) => {
  const response = (error as AxiosError<{ code?: string }> | null)?.response;
  return response?.status === 409 && response.data?.code === "not_linked";
};

/** Shopify Help Center: the customer contact method at checkout. */
export const SHOPIFY_CHECKOUT_CONTACT_HELP_URL =
  "https://help.shopify.com/en/manual/checkout-settings/checkout-form-options#customer-contact-method";

/** The sign-up's agreement line (Shopify's protected customer data review). */
export const WHATCHING_TERMS_URL = "https://www.whatching.com/terms";
export const WHATCHING_PRIVACY_URL = "https://www.whatching.com/privacy-policy";

/** Links from the Shopify screens to the Whatching website carry this. */
export const FROM_SHOPIFY = "shopify";

const whatchingPage = (
  whatchingUrl: string,
  params: Record<string, string | undefined>
) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) query.set(key, value);
  }
  return `${whatchingUrl.replace(/\/+$/, "")}/overview?${query.toString()}`;
};

/**
 * Connecting WhatsApp happens on Whatching (Meta's own sign-up): straight
 * to the connection in this store's workspace, never the Billing or Plans
 * page. from=shopify keeps sign-up links off the sign-in page.
 */
export const whatsAppConnectUrl = (
  whatchingUrl: string,
  workspaceId?: string
) =>
  whatchingPage(whatchingUrl, {
    connectMeta: "1",
    workspace: workspaceId,
    from: FROM_SHOPIFY
  });

/** "Open Whatching": Overview in this store's workspace. */
export const whatchingOpenUrl = (whatchingUrl: string, workspaceId?: string) =>
  whatchingPage(whatchingUrl, { from: FROM_SHOPIFY, workspace: workspaceId });

type QueryValue = string | string[] | undefined;
type Query = Record<string, QueryValue>;

const first = (value: QueryValue) => (Array.isArray(value) ? value[0] : value);

/**
 * A path on this site to go to after signing in: only "/something", never
 * "//other.site" or a full address.
 */
export const safeNextPath = (value: QueryValue) => {
  const next = first(value);
  return next && next.startsWith("/") && !next.startsWith("//") ? next : null;
};

/**
 * Came from the Shopify app: from=shopify on the page, or on the page it
 * goes to after signing in. Such pages offer no sign-up (App Store rule).
 */
export const isFromShopify = (query: Query) => {
  if (first(query.from) === FROM_SHOPIFY) return true;
  const next = safeNextPath(query.next);
  if (!next) return false;
  return (
    new URLSearchParams(next.split("?")[1] || "").get("from") === FROM_SHOPIFY
  );
};

/** What the sign-in pages pass on to each other: from=shopify and next. */
export const authCarryQuery = (query: Query) => {
  const next = safeNextPath(query.next);
  return {
    ...(isFromShopify(query) ? { from: FROM_SHOPIFY } : {}),
    ...(next ? { next } : {})
  };
};
