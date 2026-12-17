import { describe, expect, it } from "vitest";

import type { WhatsAppPhoneNumber } from "@/client-api/types/organizations.type";
import { newChatSenderId } from "@/components/whatsapp/WhatsAppNumberSwitcher";

const number = (
  phoneNumberId: string,
  extra: Partial<WhatsAppPhoneNumber> = {}
) =>
  ({
    phoneNumberId,
    status: "active",
    connectionStatus: "ready",
    ...extra
  }) as WhatsAppPhoneNumber;

describe("which number starts a new chat", () => {
  const numbers = [number("a"), number("b", { isDefault: true })];

  it("uses the default under All numbers, instead of nothing", () => {
    expect(newChatSenderId(numbers, "all")).toBe("b");
  });

  it("uses the number picked at the top when it can send", () => {
    expect(newChatSenderId(numbers, "a")).toBe("a");
    expect(
      newChatSenderId(
        [number("a", { connectionStatus: "disconnected" }), number("b")],
        "a"
      )
    ).toBe("b");
  });

  it("is empty with no number that can send", () => {
    expect(newChatSenderId([], "all")).toBeUndefined();
  });
});
