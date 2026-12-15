import { describe, expect, it } from "vitest";

import { canOfferFreeTrial, neverHadPlan } from "./freeTrial";
import type { Organization } from "@/stores/organizationStore";

const org = (fields: Partial<Organization> = {}) =>
  ({
    _id: "o1",
    name: "Emma's Linen House",
    planTier: "none",
    ...fields
  }) as Organization;

describe("neverHadPlan", () => {
  it("is true for a new workspace", () => {
    expect(neverHadPlan(org({ subscriptionStatus: "" }))).toBe(true);
  });
  it("is false once there was a subscription or a trial", () => {
    expect(neverHadPlan(org({ subscriptionStatus: "canceled" }))).toBe(false);
    expect(neverHadPlan(org({ trialStartedBy: "u1" }))).toBe(false);
    expect(neverHadPlan(org({ trialEndsAt: "2026-12-22T00:00:00Z" }))).toBe(
      false
    );
    expect(neverHadPlan(org({ planTier: "pro" }))).toBe(false);
    expect(neverHadPlan(null)).toBe(false);
  });
});

describe("canOfferFreeTrial", () => {
  const base = {
    organization: org(),
    isOwner: true,
    hasUsedTrial: false,
    trialUnavailable: false
  };
  it("offers it to a new owner on no plan", () => {
    expect(canOfferFreeTrial(base)).toBe(true);
  });
  it("doesn't once a trial was used or the server says no", () => {
    expect(canOfferFreeTrial({ ...base, hasUsedTrial: true })).toBe(false);
    expect(canOfferFreeTrial({ ...base, trialUnavailable: true })).toBe(false);
    expect(
      canOfferFreeTrial({ ...base, organization: org({ trialStartedBy: "u" }) })
    ).toBe(false);
  });
  it("doesn't for members, a plan, or a Shopify workspace", () => {
    expect(canOfferFreeTrial({ ...base, isOwner: false })).toBe(false);
    expect(
      canOfferFreeTrial({ ...base, organization: org({ planTier: "basic" }) })
    ).toBe(false);
    expect(
      canOfferFreeTrial({
        ...base,
        organization: org({
          billingProvider: "shopify"
        } as Partial<Organization>)
      })
    ).toBe(false);
  });
});
