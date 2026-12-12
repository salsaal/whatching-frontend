import { describe, expect, it } from "vitest";

import { loginCodeRejectionReason, loginCodeState } from "@/lib/apiKeys";

const t = (status: string, rejectionReason: string | null = null) => ({
  status,
  rejectionReason
});

describe("the login codes status", () => {
  it("is Not set up without the message", () => {
    expect(loginCodeState([])).toBe("none");
    expect(loginCodeState([null])).toBe("none");
  });
  it("reads WhatsApp's review", () => {
    expect(loginCodeState([t("PENDING")])).toBe("waiting");
    expect(loginCodeState([t("APPROVED")])).toBe("ready");
    expect(loginCodeState([t("REJECTED")])).toBe("rejected");
    expect(loginCodeState([t("PAUSED")])).toBe("paused");
    expect(loginCodeState([t("IN_REVIEW")])).toBe("waiting");
    expect(loginCodeState([t("SOMETHING_NEW")])).toBe("waiting");
    expect(loginCodeState([t("REINSTATED")])).toBe("ready");
  });
  it("counts the best one when there are several sending accounts", () => {
    expect(loginCodeState([t("REJECTED"), t("APPROVED")])).toBe("ready");
    expect(loginCodeState([t("REJECTED"), t("PENDING")])).toBe("waiting");
  });
});

describe("why login codes were rejected", () => {
  it("puts WhatsApp's code in plain words", () => {
    expect(loginCodeRejectionReason([t("REJECTED", "INVALID_FORMAT")])).toBe(
      "The message's format wasn't accepted."
    );
    expect(loginCodeRejectionReason([t("REJECTED", "SCAM_RISK")])).toBe(
      "WhatsApp's reason: scam risk."
    );
  });
  it("never says Meta or template", () => {
    for (const code of ["INVALID_FORMAT", "INCORRECT_CATEGORY", "OTHER"]) {
      const text = loginCodeRejectionReason([t("REJECTED", code)]) || "";
      expect(text).not.toMatch(/meta|template/i);
    }
  });
  it("says nothing without a reason or when not rejected", () => {
    expect(loginCodeRejectionReason([t("REJECTED", "NONE")])).toBe(null);
    expect(loginCodeRejectionReason([t("REJECTED")])).toBe(null);
    expect(loginCodeRejectionReason([t("APPROVED", "INVALID_FORMAT")])).toBe(
      null
    );
  });
});
