import { describe, expect, it } from "vitest";

import {
  commentRuleProblem,
  connectErrorText,
  connectWarningText,
  loginErrorText,
  mediaShortLabel,
  mediaTypeLabel
} from "@/lib/instagram";

const rule = {
  name: "Linen Shirt price",
  scope: "all_media" as const,
  keywords: ["price"],
  sendPublicReply: true,
  sendPrivateReply: true,
  publicReplyText: "Sent you a DM!",
  privateReplyText: "The Linen Shirt is ₹2,499."
};

describe("Instagram plain words", () => {
  it("names posts the way people do", () => {
    expect(mediaTypeLabel({ mediaType: "IMAGE" })).toBe("Photo");
    expect(mediaTypeLabel({ mediaType: "CAROUSEL_ALBUM" })).toBe("Carousel");
    expect(mediaTypeLabel({ mediaType: "VIDEO" })).toBe("Video");
    expect(
      mediaTypeLabel({ mediaType: "VIDEO", mediaProductType: "REELS" })
    ).toBe("Reel");
    expect(mediaTypeLabel({})).toBe("Post");
    expect(mediaShortLabel({ caption: " Summer dress " })).toBe("Summer dress");
    expect(mediaShortLabel(undefined)).toBe("A post");
  });

  it("shows the server's plain connect errors, never Meta's", () => {
    expect(
      connectErrorText({
        response: {
          status: 409,
          data: {
            message:
              "This Instagram business account is already connected to another workspace."
          }
        }
      })
    ).toBe(
      "This Instagram business account is already connected to another workspace."
    );
    expect(
      connectErrorText({
        response: {
          status: 400,
          data: { message: "Error validating verification code (#100)" }
        }
      })
    ).toBe("Instagram didn't accept the sign-in. Please try connecting again.");
    expect(connectErrorText(new Error("Network Error"))).toBe(
      "Instagram didn't accept the sign-in. Please try connecting again."
    );
    expect(connectWarningText("instagram_login_profile_lookup_failed")).toMatch(
      /^Connected\. Instagram didn't send your profile details yet/
    );
    expect(connectWarningText("something_new")).toMatch(/^Connected, but/);
    expect(loginErrorText("access_denied")).toBe(
      "Instagram sign-in was cancelled."
    );
  });

  it("won't save a reply that's switched on with nothing to send", () => {
    expect(commentRuleProblem(rule)).toBe("");
    expect(commentRuleProblem({ ...rule, publicReplyText: "  " })).toBe(
      "Write the reply that goes under the comment, or switch it off."
    );
    expect(commentRuleProblem({ ...rule, privateReplyText: "" })).toBe(
      "Write the DM, or switch it off."
    );
    // A switched-off reply needs no text.
    expect(
      commentRuleProblem({
        ...rule,
        sendPublicReply: false,
        publicReplyText: ""
      })
    ).toBe("");
    expect(
      commentRuleProblem({
        ...rule,
        sendPublicReply: false,
        sendPrivateReply: false
      })
    ).toBe("Turn on the public reply, the DM, or both.");
    expect(
      commentRuleProblem({ ...rule, scope: "specific_media", mediaIds: [] })
    ).toBe("Choose at least one post.");
  });
});

describe("Instagram Home and comment replies", () => {
  it("reads health from the server, or from the status for older answers", async () => {
    const { instagramHealthOf } = await import("@/lib/instagram");
    expect(
      instagramHealthOf({ status: "ready", health: "needs_reconnect" })
    ).toBe("needs_reconnect");
    expect(instagramHealthOf({ status: "ready" })).toBe("working");
    expect(instagramHealthOf({ status: "disconnected" })).toBe("not_connected");
  });

  it("offers three ways to answer the same person, keeping an older wait", async () => {
    const { answerSamePersonOptions } = await import("@/lib/instagram");
    expect(
      answerSamePersonOptions(86_400).map((option) => option.label)
    ).toEqual(["Every time they comment", "Once a day", "Only once"]);
    expect(answerSamePersonOptions(3_600).at(-1)?.label).toBe(
      "At most once every hour"
    );
    expect(answerSamePersonOptions(7_200).at(-1)?.label).toBe(
      "At most once every 2 hours"
    );
  });

  it("sums up a rule's week", async () => {
    const { ruleStatsLine } = await import("@/lib/instagram");
    expect(
      ruleStatsLine({
        repliesThisWeek: 1,
        failedThisWeek: 0,
        lastRepliedAt: null
      })
    ).toBe("1 reply this week");
    expect(
      ruleStatsLine({
        repliesThisWeek: 1240,
        failedThisWeek: 2,
        lastRepliedAt: null
      })
    ).toBe("1,240 replies this week · 2 didn't go out");
    expect(
      ruleStatsLine({
        repliesThisWeek: 0,
        failedThisWeek: 0,
        lastRepliedAt: null
      })
    ).toBe("No replies yet this week");
    expect(ruleStatsLine(undefined)).toBe("");
  });

  it("warns only about switched-on rules that answer the same comments", async () => {
    const { overlappingRules } = await import("@/lib/instagram");
    const base = {
      status: "enabled" as const,
      keywordMode: "any" as const,
      sendPublicReply: true,
      sendPrivateReply: true,
      cooldownSeconds: 0
    };
    const rules = [
      {
        ...base,
        _id: "a",
        name: "Price",
        scope: "all_media" as const,
        mediaIds: [],
        keywords: ["price"]
      },
      {
        ...base,
        _id: "b",
        name: "Shirt only",
        scope: "specific_media" as const,
        mediaIds: ["m1"],
        keywords: ["size"]
      },
      {
        ...base,
        _id: "c",
        name: "Off",
        status: "disabled" as const,
        scope: "all_media" as const,
        mediaIds: [],
        keywords: ["price"]
      },
      {
        ...base,
        _id: "d",
        name: "Everything",
        scope: "all_media" as const,
        mediaIds: [],
        keywords: []
      }
    ];
    const names = (
      draft: Parameters<typeof overlappingRules>[0],
      editing?: string
    ) => overlappingRules(draft, rules, editing).map((item) => item.rule.name);
    expect(names({ scope: "all_media", keywords: ["PRICE"] })).toEqual([
      "Price"
    ]);
    expect(
      names({ scope: "specific_media", mediaIds: ["m2"], keywords: ["size"] })
    ).toEqual([]);
    expect(
      names({ scope: "specific_media", mediaIds: ["m1"], keywords: ["size"] })
    ).toEqual(["Shirt only"]);
    expect(names({ scope: "all_media", keywords: [] })).toEqual(["Everything"]);
    expect(names({ scope: "all_media", keywords: ["price"] }, "a")).toEqual([]);
  });

  it("finds a comment reply's private message", async () => {
    const { commentReplyOf } = await import("@/lib/instagram");
    expect(
      commentReplyOf({ commentReply: { ruleName: "Price" } })?.ruleName
    ).toBe("Price");
    expect(commentReplyOf({ text: "hi" })).toBeNull();
  });
});

describe("a rule's last reply", () => {
  it("reads naturally", async () => {
    const { ruleStatsLine } = await import("@/lib/instagram");
    const now = new Date();
    const today = new Date(now.getTime() - 2 * 3_600_000);
    const line = ruleStatsLine({
      repliesThisWeek: 3,
      failedThisWeek: 0,
      lastRepliedAt: today.toISOString()
    });
    expect(line).toMatch(
      /^3 replies this week · last reply (today|yesterday|\d)/
    );
  });
});

describe("Instagram pages and the DM switch", () => {
  it("moves old ?tab= links to their own page", async () => {
    const { oldInstagramTabHref } = await import("@/lib/instagram");
    expect(oldInstagramTabHref("rules")).toBe("/instagram/comments");
    expect(oldInstagramTabHref("media")).toBe("/instagram/comments");
    expect(oldInstagramTabHref(["canvas"])).toBe("/instagram/dms");
    expect(oldInstagramTabHref("settings")).toBe("/instagram/settings");
    expect(oldInstagramTabHref("home")).toBeNull();
    expect(oldInstagramTabHref(undefined)).toBeNull();
  });

  it("finds the flow answering DMs: on and applied", async () => {
    const { answeringInstagramFlow } = await import("@/lib/instagram");
    expect(
      answeringInstagramFlow([
        { _id: "a", status: "active", hasLiveVersion: false },
        { _id: "b", status: "inactive", hasLiveVersion: true },
        { _id: "c", status: "active", latestPublishedVersionId: "v1" }
      ])?._id
    ).toBe("c");
    expect(answeringInstagramFlow([])).toBeNull();
  });

  it("ticks the start steps and hides them once a flow and a comment reply are on", async () => {
    const { instagramStartSteps, showInstagramStartSteps } = await import(
      "@/lib/instagram"
    );
    const steps = instagramStartSteps({
      hasFlow: true,
      hasAnsweringFlow: false,
      hasCommentReply: false,
      isAiOn: true
    });
    expect(steps.map((step) => step.title)).toEqual([
      "Build a DM flow",
      "Switch it on",
      "Add a comment reply",
      "Turn on AI replies"
    ]);
    expect(steps.map((step) => step.done)).toEqual([true, false, false, true]);
    expect(
      showInstagramStartSteps({
        hasAnsweringFlow: true,
        hasCommentReply: false
      })
    ).toBe(true);
    expect(
      showInstagramStartSteps({ hasAnsweringFlow: true, hasCommentReply: true })
    ).toBe(false);
  });

  it("asks before the DMs stop", async () => {
    const { DM_SWITCH_TEXT, FLOW_OFF_TEXT } = await import("@/lib/instagram");
    expect(DM_SWITCH_TEXT.confirmTitle("linenandco")).toBe(
      "Stop answering @linenandco?"
    );
    expect(FLOW_OFF_TEXT.description).toBe(
      "Nothing replies to DMs until a flow is switched on."
    );
  });
});

describe("Instagram AI replies line", () => {
  it("says why the AI isn't answering, in order", async () => {
    const { getInstagramAiStatus, knowledgeSummary } = await import(
      "@/lib/instagram"
    );
    const on = {
      isAiOn: true,
      isDmsOn: true,
      hasAnsweringFlow: true,
      readyCount: 2
    };
    expect(getInstagramAiStatus({ ...on, isAiOn: false }).tone).toBe("muted");
    expect(getInstagramAiStatus({ ...on, isDmsOn: false }).action).toBe(
      "turnOnDms"
    );
    expect(getInstagramAiStatus({ ...on, hasAnsweringFlow: false })).toEqual(
      expect.objectContaining({
        text: "On, but no flow is switched on.",
        link: { href: "/instagram/dms", label: "Go to DMs" }
      })
    );
    expect(getInstagramAiStatus({ ...on, readyCount: 0 }).text).toBe(
      "Add something for the AI to read first."
    );
    expect(getInstagramAiStatus(on).text).toBe(
      "On. Answers from 2 sources when your flow has no reply."
    );
    expect(getInstagramAiStatus({ ...on, readyCount: null }).tone).toBe("ok");
    expect(knowledgeSummary(1)).toBe("1 source, shared with WhatsApp");
  });
});

describe("Instagram pass, batch 2 words", () => {
  it("labels a reply that will be tried again", async () => {
    const { ACTIVITY_STATUS_LABELS } = await import("@/lib/instagram");
    expect(ACTIVITY_STATUS_LABELS.waiting?.label).toBe("Waiting to try again");
  });

  it("names the plan you're on, with free from Whatching", async () => {
    const { instagramPlanLine } = await import("@/lib/instagram");
    const now = Date.parse("2026-12-18T00:00:00.000Z");
    expect(
      instagramPlanLine(
        { planTier: "basic", subscriptionStatus: "active" } as never,
        now
      )
    ).toContain("Basic");
    expect(
      instagramPlanLine(
        {
          planTier: "basic",
          subscriptionStatus: "active",
          freePlan: { tier: "basic", until: "2027-01-31T00:00:00.000Z" }
        } as never,
        now
      )
    ).toMatch(/^Your Basic plan is free from Whatching until/);
    expect(instagramPlanLine({ planTier: "none" } as never, now)).toBe(
      "Choose the Pro plan to reply to comments and DMs."
    );
  });

  it("says why the flow answering DMs can't be deleted", async () => {
    const { instagramDeleteBlockedText, commentRuleOffTitle } = await import(
      "@/lib/instagram"
    );
    expect(instagramDeleteBlockedText("Shop assistant")).toContain(
      "“Shop assistant” is answering your DMs."
    );
    expect(commentRuleOffTitle("Linen Shirt price")).toBe(
      "Stop replying to comments for “Linen Shirt price”?"
    );
  });
});
