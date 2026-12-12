import { describe, expect, it } from "vitest";

import type { Broadcast } from "@/client-api/types/broadcasts.type";
import { broadcastActionsFor } from "@/components/broadcasts/BroadcastActions";
import { attentionItems } from "@/lib/analyticsResults";
import {
  anotherTemplateNote,
  isSendingInWaves,
  isTemplatePaused,
  localizeUtcTimes,
  waitingLabel,
  wavesLine,
  wavesReason,
  withReachedLeftOut
} from "@/lib/broadcastSafety";
import { broadcastStatusPresentation } from "@/lib/statusPresentation";

const broadcast = (overrides: Partial<Broadcast> = {}): Broadcast =>
  ({
    _id: "b1",
    orgId: "org-1",
    name: "Diwali offer",
    status: "in_progress",
    template: {
      templateId: "t1",
      name: "diwali_offer",
      language: "en",
      category: "MARKETING"
    },
    audience: { mode: "all" },
    payload: { components: [] },
    stats: {
      totalRecipients: 1000,
      queuedRecipients: 0,
      deferredRecipients: 600,
      sentRecipients: 400,
      deliveredRecipients: 0,
      readRecipients: 0,
      failedRecipients: 0,
      skippedRecipients: 0,
      canceledRecipients: 0
    },
    createdAt: "",
    updatedAt: "",
    ...overrides
  }) as Broadcast;

describe("a broadcast paused for its template", () => {
  const paused = broadcast({
    status: "paused_template",
    safety: {
      templatePause: {
        at: "2026-12-08T12:00:00.000Z",
        reason:
          "Meta paused the template “Diwali offer” because many people blocked or reported it, so this broadcast is paused to protect your number.",
        state: "paused"
      }
    }
  });

  it("says it's paused for the template, and offers Resume and Cancel", () => {
    expect(isTemplatePaused(paused)).toBe(true);
    expect(broadcastStatusPresentation("paused_template").label).toBe(
      "Paused: template flagged"
    );
    const actions = broadcastActionsFor(paused);
    expect(actions.canResumeTemplate).toBe(true);
    expect(actions.canCancel).toBe(true);
    expect(actions.canDuplicate).toBe(false);
    expect(waitingLabel(paused)).toBe("Waiting until you resume");
  });

  it("says Meta's pause end in the viewer's time", () => {
    const now = new Date(Date.UTC(2026, 11, 8, 11, 0));
    const text = localizeUtcTimes(
      "Meta still has this template paused, until about 13:00 UTC. Resume after that, or send it with another template.",
      now
    );
    expect(text).not.toContain("UTC");
    expect(text).toMatch(
      /until about \d{1,2}:\d{2} (am|pm)\. Resume after that/
    );
    expect(localizeUtcTimes("No time here.", now)).toBe("No time here.");
  });
});

describe("a broadcast going out in waves", () => {
  const now = new Date(2026, 11, 8, 15, 0);
  const slowed = broadcast({
    safety: {
      slow: {
        since: "2026-12-08T09:00:00.000Z",
        reason:
          "Some people are blocking or reporting “Diwali offer”, so the rest goes out in smaller waves.",
        waveSize: 300,
        everyMinutes: 60,
        wave: 2,
        nextWaveAt: new Date(2026, 11, 8, 15, 40).toISOString()
      }
    }
  });

  it("names the next wave, and calls the held people waiting for it", () => {
    expect(isSendingInWaves(slowed)).toBe(true);
    expect(wavesLine(slowed, now)).toBe(
      "Sending in waves to protect your number · next wave at 3:40 pm"
    );
    expect(waitingLabel(slowed)).toBe("Waiting for the next wave");
  });

  it("drops the time once the last wave is out, and needs `since`", () => {
    expect(
      wavesLine(
        broadcast({ safety: { slow: { since: "x", nextWaveAt: null } } }),
        now
      )
    ).toBe("Sending in waves to protect your number");
    expect(
      isSendingInWaves(broadcast({ safety: { slow: { since: null } } }))
    ).toBe(false);
    expect(isSendingInWaves({ ...slowed, status: "completed" })).toBe(false);
    expect(waitingLabel(broadcast())).toBe("Waiting to retry");
  });
});

describe("Meta's template alerts", () => {
  it("link to Templates, and a paused broadcast says how to go on", () => {
    const items = attentionItems({
      alerts: [
        {
          code: "TEMPLATE_PAUSED_BY_META",
          severity: "critical",
          message:
            "Meta stopped or flagged “Diwali offer”. Broadcasts and drips using it are paused to protect your number."
        },
        {
          code: "TEMPLATE_QUALITY_LOW",
          severity: "warning",
          message:
            "Some people are blocking or reporting “Summer sale”. Broadcasts using it go out in smaller waves."
        }
      ],
      broadcasts: [
        {
          id: "b1",
          name: "Diwali offer",
          status: "paused_template",
          templateName: "diwali_offer",
          displayPhoneNumber: null,
          createdAt: ""
        } as never
      ]
    });
    expect(items.map((item) => item.action?.href)).toEqual([
      "/templates",
      "/templates",
      "/broadcasts/b1"
    ]);
    expect(items[2].text).toBe(
      "Paused because WhatsApp flagged its template. Resume it, or send it with another template."
    );
  });
});

describe("people who never messaged, in waves (step 3)", () => {
  const now = new Date(2026, 11, 8, 15, 0);
  const cold = broadcast({
    safety: {
      waves: {
        kind: "cold",
        since: "2026-12-08T09:00:00.000Z",
        coldTotal: 320,
        firstWave: 32,
        nextWaveAt: new Date(2026, 11, 8, 15, 55).toISOString()
      }
    }
  });

  it("says how many new contacts went first, and when the rest go", () => {
    expect(isSendingInWaves(cold)).toBe(true);
    expect(wavesLine(cold, now)).toBe(
      "Sending in waves to protect your number · 32 of 320 new contacts sent · next wave at 3:55 pm"
    );
    expect(waitingLabel(cold)).toBe("Waiting for the next wave");
    expect(wavesReason(cold)).toBe("");
  });

  it("drops the time once the rest is released", () => {
    expect(
      wavesLine(
        broadcast({
          safety: {
            waves: {
              since: "x",
              coldTotal: 320,
              firstWave: 32,
              nextWaveAt: null
            }
          }
        }),
        now
      )
    ).toBe(
      "Sending in waves to protect your number · 32 of 320 new contacts sent"
    );
  });

  it("lets a yellow template's waves take over", () => {
    const both = broadcast({
      safety: {
        waves: { since: "x", coldTotal: 320, firstWave: 32 },
        slow: {
          since: "y",
          reason: "Some people are blocking or reporting “Summer sale”.",
          nextWaveAt: new Date(2026, 11, 8, 15, 30).toISOString()
        }
      }
    });
    expect(wavesLine(both, now)).toBe(
      "Sending in waves to protect your number · next wave at 3:30 pm"
    );
    expect(wavesReason(both)).toBe(
      "Some people are blocking or reporting “Summer sale”."
    );
  });
});

describe("send with another template (backend 65a5879)", () => {
  it("leaves out the people the paused broadcast reached", () => {
    const audience = { mode: "tags" as const, tags: ["VIP"] };
    expect(withReachedLeftOut(audience, "b1")).toEqual({
      mode: "tags",
      tags: ["VIP"],
      excludeReachedByBroadcastId: "b1"
    });
    expect(withReachedLeftOut(audience, null)).toBe(audience);
  });

  it("says who it goes to and that the paused one is cancelled", () => {
    expect(anotherTemplateNote("Diwali offer", 1240)).toBe(
      "Choose another template for “Diwali offer”. This goes only to the 1,240 people who didn't get it yet. “Diwali offer” is cancelled when you send this."
    );
    expect(anotherTemplateNote("Diwali offer", 1)).toBe(
      "Choose another template for “Diwali offer”. This goes only to the 1 person who didn't get it yet. “Diwali offer” is cancelled when you send this."
    );
    expect(anotherTemplateNote("Diwali offer")).toBe(
      "Choose another template for “Diwali offer”. This goes only to the people who didn't get it yet. “Diwali offer” is cancelled when you send this."
    );
  });
});
