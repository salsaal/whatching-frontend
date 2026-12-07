import { describe, expect, it } from "vitest";

import type { WhatsAppPhoneNumber } from "@/client-api/types/organizations.type";
import {
  isTemplateForAccount,
  templateNumberChoices,
  templatesQueryKey
} from "@/lib/templateNumbers";

const number = (extra: Partial<WhatsAppPhoneNumber>) =>
  ({
    id: extra.phoneNumberId,
    status: "active",
    connectionStatus: "ready",
    wabaId: "waba-a",
    ...extra
  }) as WhatsAppPhoneNumber;

describe("templates with two or more WhatsApp accounts", () => {
  it("offers a number picker only when the numbers are on different accounts", () => {
    const sameAccount = [
      number({ phoneNumberId: "1" }),
      number({ phoneNumberId: "2" })
    ];
    expect(templateNumberChoices(sameAccount)).toEqual([]);

    const twoAccounts = [
      number({ phoneNumberId: "1" }),
      number({ phoneNumberId: "2", wabaId: "waba-b" }),
      number({ phoneNumberId: "3", wabaId: "waba-b", status: "archived" })
    ];
    expect(
      templateNumberChoices(twoAccounts).map((item) => item.phoneNumberId)
    ).toEqual(["1", "2"]);
  });

  it("lets a number use only its own account's templates", () => {
    expect(isTemplateForAccount({ wabaId: "waba-a" }, "waba-a")).toBe(true);
    expect(isTemplateForAccount({ wabaId: "waba-b" }, "waba-a")).toBe(false);
    // Unknown on either side: keep it rather than empty the list.
    expect(isTemplateForAccount({}, "waba-a")).toBe(true);
    expect(isTemplateForAccount({ wabaId: "waba-b" }, undefined)).toBe(true);
  });

  it("keeps the shared key with one account and a key per number otherwise", () => {
    expect(templatesQueryKey("org")).toEqual(["templates", "org"]);
    expect(templatesQueryKey("org", "2")).toEqual(["templates", "org", "2"]);
  });
});
