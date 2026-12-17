import { describe, expect, it } from "vitest";

import type { MessageTemplate } from "@/client-api/types/templates.type";
import {
  defaultOnReply,
  describeWait,
  DRIP_WAITING_TEXT,
  dripExitText,
  dripJoinShort,
  dripStatePresentation,
  dripStatusPresentation,
  dripTimeline,
  fitIntoSendHours,
  formatDripTime,
  getDripState,
  offerNotes,
  onReplyOptions,
  rejoinText,
  roundLabel,
  sendHoursWords,
  spanWords,
  timeZoneWords,
  waitingForPeopleText,
  hasStopPromotionsButton,
  isDripTemplate,
  isStopPromotionsLabel,
  isAutomaticDrip,
  isTagDrip,
  joinedBreakdown,
  sendHoursProblem,
  waitFromMinutes,
  waitProblem,
  waitToMinutes
} from "./drips";

const template = (
  overrides: Partial<MessageTemplate> = {}
): MessageTemplate => ({
  _id: "t1",
  templateId: "meta-1",
  orgId: "org-1",
  name: "welcome_offer",
  language: "en_US",
  category: "MARKETING",
  status: "APPROVED",
  components: [{ type: "BODY", text: "Hi {{1}}" }],
  wabaId: "waba-1",
  createdAt: "",
  updatedAt: "",
  ...overrides
});

describe("drip waits", () => {
  it("reads minutes as days when they divide evenly, otherwise hours", () => {
    expect(waitFromMinutes(0)).toMatchObject({ immediate: true });
    expect(waitFromMinutes(2880)).toEqual({
      immediate: false,
      amount: "2",
      unit: "days"
    });
    expect(waitFromMinutes(180)).toEqual({
      immediate: false,
      amount: "3",
      unit: "hours"
    });
  });

  it("turns a wait back into minutes", () => {
    expect(waitToMinutes({ immediate: true, amount: "", unit: "days" })).toBe(
      0
    );
    expect(waitToMinutes({ immediate: false, amount: "2", unit: "days" })).toBe(
      2880
    );
    expect(
      waitToMinutes({ immediate: false, amount: "5", unit: "hours" })
    ).toBe(300);
    expect(
      waitToMinutes({ immediate: false, amount: "1.5", unit: "hours" })
    ).toBeNull();
    expect(
      waitToMinutes({ immediate: false, amount: "", unit: "hours" })
    ).toBeNull();
  });

  it("allows 1 hour to 60 days, and right away for the first message only", () => {
    const wait = (amount: string, unit: "hours" | "days") => ({
      immediate: false,
      amount,
      unit
    });
    expect(waitProblem(wait("1", "hours"), false)).toBe("");
    expect(waitProblem(wait("60", "days"), false)).toBe("");
    expect(waitProblem(wait("61", "days"), false)).toBe(
      "Wait at most 60 days."
    );
    expect(waitProblem(wait("0", "hours"), false)).toBe(
      "Enter a whole number."
    );
    expect(
      waitProblem({ immediate: true, amount: "1", unit: "days" }, true)
    ).toBe("");
  });

  it("describes a wait in words", () => {
    expect(describeWait(0)).toBe("right away");
    expect(describeWait(60)).toBe("1 hour");
    expect(describeWait(2880)).toBe("2 days");
  });
});

describe("Stop promotions button", () => {
  it("matches the labels the server treats as a stop tap", () => {
    expect(isStopPromotionsLabel("Stop promotions")).toBe(true);
    expect(isStopPromotionsLabel("STOP PROMOS!")).toBe(true);
    expect(isStopPromotionsLabel("Unsubscribe")).toBe(true);
    expect(isStopPromotionsLabel("Stop")).toBe(false);
    expect(isStopPromotionsLabel("Shop now")).toBe(false);
  });

  it("finds it among a template's quick replies", () => {
    expect(
      hasStopPromotionsButton([
        {
          type: "BUTTONS",
          buttons: [
            { type: "QUICK_REPLY", text: "Shop now" },
            { type: "QUICK_REPLY", text: "Stop promotions" }
          ]
        }
      ])
    ).toBe(true);
    expect(
      hasStopPromotionsButton([
        {
          type: "BUTTONS",
          buttons: [{ type: "URL", text: "Stop promotions", url: "x" }]
        }
      ])
    ).toBe(false);
  });
});

describe("templates a drip can use", () => {
  it("takes approved offers and updates from the number's account", () => {
    expect(isDripTemplate(template(), "waba-1")).toBe(true);
    expect(isDripTemplate(template({ category: "UTILITY" }), "waba-1")).toBe(
      true
    );
  });

  it("leaves out login codes, unapproved and other accounts' templates", () => {
    expect(
      isDripTemplate(template({ category: "AUTHENTICATION" }), "waba-1")
    ).toBe(false);
    expect(isDripTemplate(template({ status: "PENDING" }), "waba-1")).toBe(
      false
    );
    expect(isDripTemplate(template(), "waba-2")).toBe(false);
  });

  it("takes a template with a variable in a text header", () => {
    expect(
      isDripTemplate(
        template({
          components: [
            { type: "HEADER", format: "TEXT", text: "Hi {{1}}" },
            { type: "BODY", text: "Hello" }
          ]
        }),
        "waba-1"
      )
    ).toBe(true);
  });
});

describe("drip settings and status", () => {
  it("needs sending hours at least 2 hours long", () => {
    expect(sendHoursProblem(10, 20)).toBe("");
    expect(sendHoursProblem(10, 11)).toBe(
      "Sending hours must be at least 2 hours long, within one day."
    );
  });

  it("names each status in plain words", () => {
    expect(dripStatusPresentation("active")).toMatchObject({
      label: "Running",
      live: true
    });
    expect(dripStatusPresentation("draft").label).toBe("Draft");
    expect(dripStatusPresentation("paused").label).toBe("Paused");
    expect(dripStatusPresentation("archived").label).toBe("Ended");
  });
});

describe("where a drip is (its state)", () => {
  it("names each state in plain words", () => {
    expect(dripStatePresentation("scheduled").label).toBe("Scheduled");
    expect(dripStatePresentation("waiting_for_people").label).toBe(
      "Waiting for people"
    );
    expect(dripStatePresentation("done").label).toBe("Done");
    expect(dripStatePresentation("needs_fix")).toMatchObject({
      label: "Needs a fix",
      tone: "red"
    });
    expect(dripStatePresentation("ended").label).toBe("Ended");
  });

  it("uses the server's state, or works it out from an older server's status", () => {
    expect(
      getDripState({ status: "active", state: "done", pausedBy: null })
    ).toBe("done");
    expect(getDripState({ status: "paused", pausedBy: "system" })).toBe(
      "needs_fix"
    );
    expect(getDripState({ status: "paused", pausedBy: "user" })).toBe("paused");
    expect(getDripState({ status: "archived", pausedBy: null })).toBe("ended");
    expect(getDripState({ status: "active", pausedBy: null })).toBe("running");
  });

  it("says how to get the first person into an automatic drip", () => {
    expect(waitingForPeopleText({ type: "tag_added", tag: "New Lead" })).toBe(
      "Nobody yet. Add the tag “New Lead” to a contact to test it."
    );
    expect(waitingForPeopleText({ type: "order_placed" })).toBe(
      "Nobody yet. People join when they place an order in your store."
    );
  });

  it("says how people join in the list", () => {
    expect(dripJoinShort({ type: "tag_added", tag: "VIP" })).toBe("Tag “VIP”");
    expect(dripJoinShort({ type: "manual" })).toBe("People you choose");
    expect(dripJoinShort({ type: "order_placed" })).toBe("After an order");
  });
});

describe("times in words, in the drip's time zone", () => {
  const india = { startHour: 10, endHour: 20, timezone: "Asia/Kolkata" };

  it("says sending hours and zones in words", () => {
    expect(sendHoursWords(india)).toBe("10 am – 8 pm, India time");
    // 0–24 is "no sending hours".
    expect(sendHoursWords({ startHour: 0, endHour: 24, timezone: "UTC" })).toBe(
      "Any time"
    );
    expect(sendHoursWords({ startHour: 0, endHour: 23, timezone: "UTC" })).toBe(
      "12 am – 11 pm, UTC"
    );
    expect(timeZoneWords("Asia/Dubai")).toBe("Dubai time");
    expect(timeZoneWords("America/New_York")).toBe("New York time");
  });

  it("holds a time outside sending hours for the next start", () => {
    // 9:30 pm in India: the next morning at 10.
    expect(
      fitIntoSendHours(new Date("2026-12-08T16:00:00Z"), india).toISOString()
    ).toBe("2026-12-09T04:30:00.000Z");
    // 8 am in India: 10 am the same day.
    expect(
      fitIntoSendHours(new Date("2026-12-08T02:30:00Z"), india).toISOString()
    ).toBe("2026-12-08T04:30:00.000Z");
    // Inside the hours: unchanged.
    expect(
      fitIntoSendHours(new Date("2026-12-08T09:30:00Z"), india).toISOString()
    ).toBe("2026-12-08T09:30:00.000Z");
  });

  it("formats a time as people read it", () => {
    expect(formatDripTime("2026-12-10T04:30:00Z", "Asia/Kolkata")).toBe(
      "Thu 10 Dec, 10 am"
    );
    expect(formatDripTime("2026-12-08T09:45:00Z", "Asia/Kolkata")).toBe(
      "Tue 8 Dec, 3:15 pm"
    );
  });

  it("works out when each message goes out", () => {
    // Joins Tue 8 Dec, 3 pm India time.
    const timeline = dripTimeline(
      [
        { delayMinutes: 0, isOffer: true },
        { delayMinutes: 6 * 60, isOffer: false },
        { delayMinutes: 2 * 60, isOffer: true }
      ],
      india,
      new Date("2026-12-08T09:30:00Z")
    );
    expect(
      timeline.map((entry) => formatDripTime(entry.at, india.timezone))
    ).toEqual([
      "Tue 8 Dec, 3 pm",
      // 9 pm is after 8 pm: the next morning.
      "Wed 9 Dec, 10 am",
      // An offer a day after the last offer.
      "Wed 9 Dec, 3 pm"
    ]);
    expect(timeline[1].heldForHours).toBe(true);
    expect(timeline[2].heldForOffer).toBe(true);
  });

  it("notes offers less than a day apart, as the server does", () => {
    expect(
      offerNotes([
        { delayMinutes: 0, isOffer: true },
        { delayMinutes: 120, isOffer: false },
        { delayMinutes: 60, isOffer: true }
      ])
    ).toEqual([
      "Message 3 is an offer less than a day after message 1, so it waits until a full day has passed."
    ]);
    expect(
      offerNotes([
        { delayMinutes: 0, isOffer: true },
        { delayMinutes: 1440, isOffer: true }
      ])
    ).toEqual([]);
  });

  it("says how long a drip runs", () => {
    expect(spanWords(7 * 1440)).toBe("over 7 days");
    expect(spanWords(300)).toBe("over 5 hours");
  });
});

describe("what a reply does and what ends a drip", () => {
  it("recommends stop for people you choose and waiting for automatic drips", () => {
    expect(onReplyOptions("manual").map((option) => option.label)).toEqual([
      "Stop sending to them (recommended)",
      "Wait until the chat is quiet for a day",
      "Keep sending"
    ]);
    expect(onReplyOptions("tag_added").map((option) => option.label)).toEqual([
      "Stop sending to them",
      "Wait until the chat is quiet for a day (recommended)",
      "Keep sending"
    ]);
  });

  it("lists what ends it early", () => {
    expect(
      dripExitText({
        onReply: "stop",
        stopTags: ["Customer"],
        stopOnOrder: true,
        hasOffer: true
      })
    ).toEqual([
      "They stop getting messages if they reply (you'll see them in Conversations), get the tag “Customer”, place an order or turn off offers."
    ]);
    expect(
      dripExitText({
        onReply: "pause",
        stopTags: [],
        stopOnOrder: false,
        hasOffer: false
      })
    ).toEqual([
      "If they write to you, the next message waits until the chat has been quiet for a day."
    ]);
  });

  it("names a second time through and why it can happen", () => {
    expect(roundLabel(2)).toBe("2nd time");
    expect(roundLabel(3)).toBe("3rd time");
    expect(roundLabel(11)).toBe("11th time");
    expect(rejoinText(30)).toBe(
      "Automatic drips let people join again 30 days after they finish. People you removed never rejoin."
    );
  });
});

describe("automatic drips", () => {
  it("pauses on a reply for tag drips and stops for drips you fill", () => {
    expect(defaultOnReply("tag_added")).toBe("pause");
    expect(defaultOnReply("manual")).toBe("stop");
  });

  it("knows a tag drip by its trigger and tag", () => {
    expect(isTagDrip({ trigger: { type: "tag_added", tag: "Lead" } })).toBe(
      true
    );
    expect(isTagDrip({ trigger: { type: "tag_added", tag: null } })).toBe(
      false
    );
    expect(isTagDrip({ trigger: { type: "manual", tag: null } })).toBe(false);
    expect(isTagDrip(null)).toBe(false);
  });

  it("says why someone is waiting while they chat", () => {
    expect(DRIP_WAITING_TEXT.chatting).toBe(
      "Waiting until their chat has been quiet for a day."
    );
  });

  it("says when a paused workspace is holding someone", () => {
    expect(DRIP_WAITING_TEXT.workspace_paused).toBe(
      "Waiting: this workspace is paused."
    );
  });
});

describe("more ways to start", () => {
  it("pauses on a reply for every automatic start", () => {
    expect(defaultOnReply("ad_lead")).toBe("pause");
    expect(defaultOnReply("first_message")).toBe("pause");
    expect(defaultOnReply("order_placed")).toBe("pause");
  });

  it("treats everything but 'I add people' as automatic", () => {
    expect(isAutomaticDrip({ trigger: { type: "ad_lead" } })).toBe(true);
    expect(isAutomaticDrip({ trigger: { type: "order_placed" } })).toBe(true);
    expect(isAutomaticDrip({ trigger: { type: "manual" } })).toBe(false);
    expect(isAutomaticDrip({})).toBe(false);
  });

  it("words how people joined, leaving out 'added by you' at 0", () => {
    const tag = { trigger: { type: "tag_added" as const, tag: "Lead" } };
    const ad = { trigger: { type: "ad_lead" as const } };
    expect(joinedBreakdown(tag, { byHand: 3, byTag: 5 })).toBe(
      "5 by tag, 3 added by you"
    );
    expect(joinedBreakdown(tag, { byHand: 0, byTag: 5 })).toBe("5 by tag");
    expect(joinedBreakdown(ad, { byHand: 2, byTag: 0, automatic: 1200 })).toBe(
      "1,200 automatically, 2 added by you"
    );
    expect(
      joinedBreakdown({ trigger: { type: "manual" } }, { byHand: 4, byTag: 0 })
    ).toBe("");
  });
});
