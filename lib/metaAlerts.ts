// Meta's warnings for the whole WhatsApp business account
// (organization.metaConfig.activeAlerts): the connection ending, a payment
// method missing, sending restricted. Analytics lists them under Needs
// attention; Overview shows them above the numbers (owner, 9 Dec), without
// repeating what a number's own card already says.

import type { WhatsAppPhoneNumber } from "@/client-api/types/organizations.type";
import { describeHealthAlert } from "@/lib/analyticsFormat";

export interface MetaAlertInput {
  code?: string;
  severity?: string;
  message?: string;
}

/** The WhatsApp Business app connection ended: connect again. */
const RECONNECT_CODES = new Set(["COEXISTENCE_DISCONNECTED"]);
const PAYMENT_CODES = new Set([
  "META_PAYMENT_BLOCKED",
  "META_PAYMENT_METHOD_REQUIRED"
]);

export interface BusinessAlertLine {
  key: string;
  text: string;
  isCritical: boolean;
  action?:
    | { kind: "reconnect"; label: string }
    | { kind: "link"; href: string; label: string };
}

/**
 * The business account's warnings for Overview, most serious first. Skips
 * the ones a number card already shows: its first warning, or its payment
 * note.
 */
export const businessAlertLines = <
  N extends Pick<WhatsAppPhoneNumber, "activeAlerts" | "outboundReadiness">
>(
  alerts: MetaAlertInput[] | null | undefined,
  numbers: N[] = [],
  isPaymentShownOnNumber: (number: N) => boolean = () => false
): BusinessAlertLine[] => {
  const onCards = new Set(
    numbers
      .map((number) => number.activeAlerts?.[0]?.code)
      .filter((code): code is string => Boolean(code))
  );
  const paymentOnCards = numbers.some(isPaymentShownOnNumber);
  return (alerts || [])
    .filter((alert) => alert.message?.trim())
    .filter((alert) => !(alert.code && onCards.has(alert.code)))
    .filter(
      (alert) =>
        !(paymentOnCards && alert.code && PAYMENT_CODES.has(alert.code))
    )
    .map((alert, index) => {
      const described = describeHealthAlert(alert);
      const action: BusinessAlertLine["action"] =
        alert.code && RECONNECT_CODES.has(alert.code)
          ? { kind: "reconnect", label: "Connect again" }
          : described.actionUrl
            ? {
                kind: "link",
                href: described.actionUrl,
                label: described.actionLabel || "Open in WhatsApp Manager"
              }
            : undefined;
      return {
        key: `${alert.code || "meta"}-${index}`,
        text: described.text,
        isCritical: alert.severity === "critical",
        action
      };
    })
    .sort((a, b) => Number(b.isCritical) - Number(a.isCritical));
};
