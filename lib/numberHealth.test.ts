import { describe, expect, it } from "vitest";

import type { WhatsAppNumberName } from "@/client-api/types/organizations.type";
import {
  nameFinishText,
  nameReviewText,
  numberHealthWarning
} from "@/lib/numberHealth";

const name = (overrides: Partial<WhatsAppNumberName>): WhatsAppNumberName => ({
  current: "Linen House",
  status: "APPROVED",
  statusText: "Approved",
  requested: null,
  requestedStatus: null,
  finishBy: null,
  finishExpired: false,
  canChange: true,
  cannotChangeText: null,
  ...overrides
});

describe("a number's health", () => {
  it("warns when WhatsApp limits or stops it, with Meta's first reason", () => {
    expect(
      numberHealthWarning({
        health: {
          state: "limited",
          text: "WhatsApp is limiting this number.",
          details: ["", "Too many people blocked your messages this week."]
        }
      })
    ).toEqual({
      isBlocked: false,
      text: "WhatsApp is limiting this number.",
      detail: "Too many people blocked your messages this week."
    });
    expect(
      numberHealthWarning({
        health: { state: "blocked", text: null, details: [] }
      })?.text
    ).toBe("WhatsApp has stopped this number from sending messages.");
  });

  it("says nothing while it's fine or not known", () => {
    expect(
      numberHealthWarning({ health: { state: "ok", text: null, details: [] } })
    ).toBeNull();
    expect(
      numberHealthWarning({
        health: { state: "unknown", text: null, details: [] }
      })
    ).toBeNull();
    expect(numberHealthWarning({})).toBeNull();
  });
});

describe("a number's display name", () => {
  it("asks to finish an approved name by its date", () => {
    expect(
      nameFinishText(
        name({
          requested: "Linen House India",
          requestedStatus: "APPROVED",
          finishBy: "2026-12-12T10:00:00.000Z"
        })
      )
    ).toBe(
      "WhatsApp approved your new name “Linen House India”. Finish by 12 Dec."
    );
    expect(nameFinishText(name({}))).toBe("");
  });

  it("says where a requested change stands", () => {
    expect(
      nameReviewText(
        name({ requested: "Linen", requestedStatus: "PENDING_REVIEW" })
      )
    ).toBe("“Linen” is waiting for WhatsApp's review.");
    expect(
      nameReviewText(name({ requested: "Linen", requestedStatus: "DECLINED" }))
    ).toBe("WhatsApp didn't approve “Linen”.");
    expect(
      nameReviewText(
        name({
          requested: "Linen",
          requestedStatus: "APPROVED",
          finishExpired: true
        })
      )
    ).toBe(
      "WhatsApp approved “Linen”, but the 14 days to finish have passed. Ask again."
    );
    expect(nameReviewText(name({}))).toBe("");
  });
});
