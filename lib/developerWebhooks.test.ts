import { describe, expect, it } from "vitest";

import type { DeveloperWebhook } from "@/client-api/types/developerWebhooks.type";

import {
  DISABLED_TEXT,
  deliveryAnswerText,
  eventDescription,
  testResultText,
  triesText,
  webhookEventsText,
  webhookStatusLine,
  webhookUrlProblem,
  settingsWebhookCount,
  webhookAddedByText
} from "./developerWebhooks";

const now = new Date("2026-12-14T12:00:00Z");
const hook = (changes: Partial<DeveloperWebhook> = {}): DeveloperWebhook => ({
  id: "w1",
  url: "https://example.com/hooks",
  events: ["message.received"],
  status: "active",
  disabledReason: null,
  lastSuccessAt: null,
  lastFailureAt: null,
  lastError: null,
  createdAt: "2026-12-01T10:00:00Z",
  ...changes
});
const events = [
  { name: "message.received", description: "A customer sent a message" },
  { name: "contact.created", description: "A new contact" }
];

describe("webhookStatusLine", () => {
  it("says nothing was sent yet, then the last success", () => {
    expect(webhookStatusLine(hook(), now)).toEqual({
      text: "Nothing sent yet.",
      tone: "muted"
    });
    expect(
      webhookStatusLine(hook({ lastSuccessAt: "2026-12-14T11:50:00Z" }), now)
    ).toEqual({ text: "Last delivered 10 min ago.", tone: "green" });
  });

  it("shows a newer problem with the server's words", () => {
    const line = webhookStatusLine(
      hook({
        lastSuccessAt: "2026-12-14T11:00:00Z",
        lastFailureAt: "2026-12-14T11:50:00Z",
        lastError: "Your server answered 500."
      }),
      now
    );
    expect(line.tone).toBe("red");
    expect(line.text).toBe(
      "Last delivery didn't arrive (10 min ago): Your server answered 500."
    );
  });

  it("explains paused and turned off by us", () => {
    expect(webhookStatusLine(hook({ status: "paused" }), now).text).toMatch(
      /^Paused/
    );
    expect(webhookStatusLine(hook({ status: "disabled" }), now)).toEqual({
      text: DISABLED_TEXT,
      tone: "red"
    });
  });
});

describe("events", () => {
  it("uses the plain words, or All events", () => {
    expect(webhookEventsText(["contact.created"], events)).toBe(
      "A new contact"
    );
    expect(
      webhookEventsText(["message.received", "contact.created"], events)
    ).toBe("All events");
    expect(eventDescription("ping", events)).toBe("Test");
  });
});

describe("results", () => {
  it("says how the server answered a test", () => {
    expect(testResultText({ ok: true, responseStatus: 200, error: null })).toBe(
      "Your server answered 200."
    );
    expect(
      testResultText({
        ok: false,
        responseStatus: 404,
        error: "Your server answered 404."
      })
    ).toBe("Your server answered 404.");
    expect(
      testResultText({ ok: false, responseStatus: null, error: "Timed out." })
    ).toBe("It didn't arrive: Timed out.");
  });

  it("describes a delivery's answer and tries", () => {
    expect(
      deliveryAnswerText({
        id: "d",
        event: "ping",
        status: "succeeded",
        attempts: 1,
        responseStatus: 200,
        error: null,
        createdAt: "",
        deliveredAt: ""
      })
    ).toBe("Your server answered 200");
    expect(triesText(1)).toBe("1 try");
    expect(triesText(3)).toBe("3 tries");
  });

  it("asks for a full https address", () => {
    expect(webhookUrlProblem("")).toBe("Enter your server's address.");
    expect(webhookUrlProblem("http://example.com")).toBe(
      "The address must start with https://"
    );
    expect(webhookUrlProblem("https://example.com/hooks")).toBeNull();
  });
});

describe("connected apps' webhooks", () => {
  it("count only Settings' own, treating a missing source as Settings", () => {
    expect(
      settingsWebhookCount([{}, { source: "settings" }, { source: "api" }])
    ).toBe(2);
  });

  it("say which app added them", () => {
    expect(webhookAddedByText({ label: "Zapier" })).toBe("Added by Zapier");
    expect(webhookAddedByText({ label: null })).toBe(
      "Added by a connected app"
    );
  });
});
