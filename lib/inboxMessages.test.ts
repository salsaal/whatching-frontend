import { describe, expect, it } from "vitest";

import type { ChatMessage } from "@/client-api/types/chat.type";
import {
  notDeliveredLine,
  outboundSenderLabel,
  senderLabelsForThread
} from "@/lib/inboxMessages";

const sent = (
  id: string,
  overrides: Partial<ChatMessage> = {},
  at = "2026-12-09T10:00:00.000Z"
) =>
  ({
    _id: id,
    direction: "outbound",
    source: "agent",
    payload: {},
    sentAt: at,
    createdAt: at,
    ...overrides
  }) as ChatMessage;

const zaki = { _id: "u1", name: "Zaki", email: "z@test.in" };
const asha = { _id: "u2", name: "Asha", email: "a@test.in" };

describe("who sent a message", () => {
  it("names the sender in plain words", () => {
    expect(outboundSenderLabel(sent("1", { senderUserId: zaki }), "u1")).toBe(
      "You"
    );
    expect(outboundSenderLabel(sent("1", { senderUserId: asha }), "u1")).toBe(
      "Asha"
    );
    expect(outboundSenderLabel(sent("1"), "u1")).toBe("Your team");
    expect(outboundSenderLabel(sent("1", { source: "bot" }))).toBe("Bot");
    expect(
      outboundSenderLabel(
        sent("1", {
          source: "broadcast",
          payload: { broadcastName: "Diwali sale" }
        })
      )
    ).toBe("Broadcast · Diwali sale");
    expect(
      outboundSenderLabel(
        sent("1", {
          source: "bot",
          payload: { drip: { campaignName: "Welcome", step: 1 } }
        })
      )
    ).toBe("Drip · Welcome");
  });

  it("says nothing where the message already does, or for customers", () => {
    expect(
      outboundSenderLabel(
        sent("1", {
          source: "bot",
          payload: { storeOrder: { orderNumber: "7" } }
        })
      )
    ).toBeNull();
    expect(
      outboundSenderLabel(
        sent("1", { payload: { sentFromWhatsAppBusinessApp: true } })
      )
    ).toBeNull();
    expect(outboundSenderLabel(sent("1", { direction: "inbound" }))).toBeNull();
  });

  it("labels only the first of a run from the same sender, each day", () => {
    const thread = [
      sent("1", { senderUserId: zaki }),
      sent("2", { senderUserId: zaki }),
      sent("3", { source: "bot" }),
      sent("4", { direction: "inbound", source: "customer" }),
      sent("5", { source: "bot" }),
      sent("6", { source: "bot" }, "2026-12-10T10:00:00.000Z")
    ];
    expect(Object.fromEntries(senderLabelsForThread(thread, "u1"))).toEqual({
      "1": "You",
      "3": "Bot",
      "5": "Bot",
      "6": "Bot"
    });
  });
});

describe("a message that wasn't delivered", () => {
  it("says why, in the server's words", () => {
    expect(
      notDeliveredLine(
        sent("1", {
          status: "failed",
          deliveryState: {
            state: "failed",
            failureText:
              "It's been more than 24 hours since they last wrote. Send a template to message them."
          }
        })
      )
    ).toBe(
      "Not delivered: It's been more than 24 hours since they last wrote. Send a template to message them."
    );
  });

  it("falls back for older servers, and says nothing otherwise", () => {
    expect(
      notDeliveredLine(
        sent("1", {
          status: "failed",
          errorCategory: "payment",
          errorMessage: "Add a payment method in Meta."
        })
      )
    ).toBe("Add a payment method in Meta.");
    expect(notDeliveredLine(sent("1", { status: "failed" }))).toBe(
      "Not delivered."
    );
    expect(notDeliveredLine(sent("1", { status: "delivered" }))).toBeNull();
    expect(
      notDeliveredLine(sent("1", { status: "failed", direction: "inbound" }))
    ).toBeNull();
  });
});
