import { describe, expect, it } from "vitest";

import {
  authCarryQuery,
  isFromShopify,
  isNotLinkedError,
  isShopifyPath,
  safeNextPath,
  shopifyFrameAncestors,
  whatchingOpenUrl,
  whatsAppConnectUrl
} from "@/lib/shopify";
import { phoneCountryFor } from "@/lib/phoneCountry";

describe("shopifyFrameAncestors", () => {
  it("allows the store's own admin and Shopify admin", () => {
    expect(shopifyFrameAncestors("whatching-test.myshopify.com")).toBe(
      "frame-ancestors https://whatching-test.myshopify.com https://admin.shopify.com;"
    );
  });

  it("allows only Shopify admin for a missing or unexpected shop", () => {
    const adminOnly = "frame-ancestors https://admin.shopify.com;";
    expect(shopifyFrameAncestors(null)).toBe(adminOnly);
    expect(shopifyFrameAncestors("")).toBe(adminOnly);
    expect(shopifyFrameAncestors("evil.com")).toBe(adminOnly);
    expect(shopifyFrameAncestors("shop.myshopify.com.evil.com")).toBe(
      adminOnly
    );
    expect(shopifyFrameAncestors("Shop.myshopify.com")).toBe(adminOnly);
    expect(shopifyFrameAncestors("-shop.myshopify.com")).toBe(adminOnly);
    expect(shopifyFrameAncestors("shop.myshopify.com https://evil.com")).toBe(
      adminOnly
    );
  });
});

describe("isShopifyPath", () => {
  it("matches the /shopify section only", () => {
    expect(isShopifyPath("/shopify")).toBe(true);
    expect(isShopifyPath("/shopify/anything")).toBe(true);
    expect(isShopifyPath("/shopifyish")).toBe(false);
    expect(isShopifyPath("/store")).toBe(false);
  });
});

describe("isNotLinkedError", () => {
  it("is a 409 with the not_linked code", () => {
    expect(
      isNotLinkedError({
        response: { status: 409, data: { code: "not_linked" } }
      })
    ).toBe(true);
    expect(
      isNotLinkedError({ response: { status: 409, data: { message: "x" } } })
    ).toBe(false);
    expect(isNotLinkedError(null)).toBe(false);
  });
});

describe("links from the Shopify app", () => {
  it("opens the WhatsApp step in the store's workspace, marked from Shopify", () => {
    expect(whatsAppConnectUrl("https://app.whatching.com/", "w1")).toBe(
      "https://app.whatching.com/overview?connectMeta=1&workspace=w1&from=shopify"
    );
    expect(whatsAppConnectUrl("https://app.whatching.com")).toBe(
      "https://app.whatching.com/overview?connectMeta=1&from=shopify"
    );
    expect(whatchingOpenUrl("https://app.whatching.com", "w1")).toBe(
      "https://app.whatching.com/overview?from=shopify&workspace=w1"
    );
  });

  it("goes on only to a page on this site after signing in", () => {
    expect(safeNextPath("/overview?connectMeta=1")).toBe(
      "/overview?connectMeta=1"
    );
    expect(safeNextPath(["/a", "/b"])).toBe("/a");
    expect(safeNextPath("//evil.example")).toBe(null);
    expect(safeNextPath("https://evil.example")).toBe(null);
    expect(safeNextPath(undefined)).toBe(null);
  });

  it("knows a page came from Shopify, itself or through next", () => {
    expect(isFromShopify({ from: "shopify" })).toBe(true);
    expect(
      isFromShopify({ next: "/overview?connectMeta=1&from=shopify" })
    ).toBe(true);
    expect(isFromShopify({ next: "/overview?connectMeta=1" })).toBe(false);
    expect(isFromShopify({ from: "login" })).toBe(false);
    expect(isFromShopify({})).toBe(false);
  });

  it("passes from and next on between the sign-in pages", () => {
    expect(
      authCarryQuery({ next: "/overview?from=shopify&workspace=w1" })
    ).toEqual({ from: "shopify", next: "/overview?from=shopify&workspace=w1" });
    expect(authCarryQuery({ from: "shopify" })).toEqual({ from: "shopify" });
    expect(authCarryQuery({ next: "//evil.example" })).toEqual({});
  });
});

describe("phoneCountryFor", () => {
  it("starts the phone field on the store's country", () => {
    expect(phoneCountryFor("US")).toEqual({
      countryIso: "US",
      countryCode: "+1"
    });
    expect(phoneCountryFor("gb")).toEqual({
      countryIso: "GB",
      countryCode: "+44"
    });
    expect(phoneCountryFor(null)).toBe(null);
    expect(phoneCountryFor("XX")).toBe(null);
  });
});
