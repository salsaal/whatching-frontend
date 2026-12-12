import { describe, expect, it } from "vitest";

import { businessAlertLines } from "@/lib/metaAlerts";

describe("the business account's WhatsApp warnings on Overview", () => {
  it("puts the serious ones first, with what to do", () => {
    const lines = businessAlertLines([
      {
        code: "META_ACCOUNT_OUTBOUND_RESTRICTED",
        severity: "warning",
        message:
          "Meta restricted sending for this account. Visit https://business.facebook.com/wa/manage to resolve this issue."
      },
      {
        code: "COEXISTENCE_DISCONNECTED",
        severity: "critical",
        message: "The WhatsApp Business app connection ended."
      },
      { code: "EMPTY", severity: "warning", message: " " }
    ]);
    expect(lines.map((line) => line.text)).toEqual([
      "The WhatsApp Business app connection ended.",
      "Meta restricted sending for this account."
    ]);
    expect(lines[0].action).toEqual({
      kind: "reconnect",
      label: "Connect again"
    });
    expect(lines[1].action).toEqual({
      kind: "link",
      href: "https://business.facebook.com/wa/manage",
      label: "Open in WhatsApp Manager"
    });
  });

  it("doesn't repeat what a number's card already says", () => {
    const alerts = [
      {
        code: "META_PAYMENT_METHOD_REQUIRED",
        severity: "critical",
        message: "Add a payment method."
      },
      {
        code: "PHONE_QUALITY_FLAGGED",
        severity: "warning",
        message: "Quality is low."
      }
    ];
    const numbers = [
      {
        activeAlerts: [
          {
            code: "PHONE_QUALITY_FLAGGED",
            severity: "warning" as const,
            message: "Quality is low."
          }
        ]
      }
    ];
    expect(
      businessAlertLines(alerts, numbers, () => true).map((line) => line.text)
    ).toEqual([]);
    expect(
      businessAlertLines(alerts, numbers, () => false).map((line) => line.text)
    ).toEqual([
      "WhatsApp won't send messages from this number until a payment method is added to your WhatsApp Business account."
    ]);
    expect(businessAlertLines(undefined)).toEqual([]);
  });
});
