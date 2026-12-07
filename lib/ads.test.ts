import { describe, expect, it } from "vitest";

import type { BotCanvasTrigger } from "@/client-api/types/bot.type";

import {
  adReplyBlockedByBotOff,
  adReplyLabel,
  effectiveAdReplyMode
} from "@/lib/adReplies";
import {
  adCampaignLine,
  canUseMetaName,
  hasGuessedName,
  isWaitingAd,
  metaStatusPresentation
} from "@/lib/ads";

const flows = [
  { triggerKey: "PRICE_LIST", name: "Price list", nodeId: "n1" }
] as BotCanvasTrigger[];

describe("Meta's ad status in plain words", () => {
  it("maps each status, and shows nothing when it's missing", () => {
    expect(metaStatusPresentation("ACTIVE")?.label).toBe("Running");
    for (const status of ["PAUSED", "CAMPAIGN_PAUSED", "ADSET_PAUSED"]) {
      expect(metaStatusPresentation(status)?.label).toBe("Paused");
    }
    for (const status of ["PENDING_REVIEW", "IN_PROCESS", "PREAPPROVED"]) {
      expect(metaStatusPresentation(status)?.label).toBe("In review");
    }
    expect(metaStatusPresentation("DISAPPROVED")?.label).toBe(
      "Rejected by Meta"
    );
    expect(metaStatusPresentation("WITH_ISSUES")?.label).toBe(
      "Needs attention in Ads Manager"
    );
    expect(metaStatusPresentation("PENDING_BILLING_INFO")?.label).toBe(
      "Needs attention in Ads Manager"
    );
    expect(metaStatusPresentation("ARCHIVED")?.label).toBe("Ended");
    expect(metaStatusPresentation("DELETED")?.label).toBe("Ended");
    expect(metaStatusPresentation(undefined)).toBe(null);
    expect(metaStatusPresentation("SOMETHING_NEW")).toBe(null);
  });
});

describe("an ad's reply in a few words", () => {
  it("says what each ad sends", () => {
    expect(
      adReplyLabel(
        { mode: "message", text: "Hi! Our winter collection is here" },
        flows
      )
    ).toBe("Message: Hi! Our winter collect…");
    expect(
      adReplyLabel({ mode: "flow", triggerKey: "PRICE_LIST" }, flows)
    ).toBe("Flow: Price list");
    expect(adReplyLabel({ mode: "flow", triggerKey: "GONE" }, flows)).toBe(
      "Flow (not live)"
    );
    expect(adReplyLabel({ mode: "off" }, flows)).toBe("Let the bot answer");
    expect(adReplyLabel(null, flows)).toBe("Same as all ads");
    expect(adReplyLabel(null, flows, { mode: "message", text: "x" })).toBe(
      "Same as all ads (now: Send a message)"
    );
    expect(adReplyLabel(null, flows, null)).toBe(
      "Same as all ads (now: Let the bot answer)"
    );
  });

  it("knows when the bot being off stops the reply", () => {
    expect(effectiveAdReplyMode({ mode: "default" }, { mode: "flow" })).toBe(
      "flow"
    );
    expect(effectiveAdReplyMode({ mode: "message" }, { mode: "flow" })).toBe(
      "message"
    );
    expect(effectiveAdReplyMode(null, null)).toBe("off");
    expect(adReplyBlockedByBotOff("flow", false)).toBe(true);
    expect(adReplyBlockedByBotOff("off", false)).toBe(true);
    // A typed message goes out with the bot off (backend 97508d5).
    expect(adReplyBlockedByBotOff("message", false)).toBe(false);
    expect(adReplyBlockedByBotOff("flow", true)).toBe(false);
    expect(adReplyBlockedByBotOff("flow", undefined)).toBe(false);
  });
});

describe("ad names", () => {
  it("knows guessed names, renames and new ads", () => {
    expect(hasGuessedName({ labelSource: "headline" })).toBe(true);
    expect(hasGuessedName({ labelSource: "meta_api" })).toBe(false);
    expect(
      canUseMetaName({ labelSource: "manual", campaignName: "Sale" })
    ).toBe(true);
    expect(canUseMetaName({ labelSource: "manual" })).toBe(false);
    expect(
      canUseMetaName({ labelSource: "meta_api", campaignName: "Sale" })
    ).toBe(false);
    expect(isWaitingAd({ touchCount: 0 })).toBe(true);
    expect(adCampaignLine({ label: "My ad", campaignName: "Sale" })).toBe(
      "Campaign: Sale"
    );
    expect(adCampaignLine({ label: "Sale · Reel", campaignName: "Sale" })).toBe(
      null
    );
  });
});
