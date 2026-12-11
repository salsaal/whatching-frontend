import type {
  WhatsAppOutboundReadinessStatus,
  WhatsAppPhoneNumber
} from "@/client-api/types/organizations.type";

/** A number's state in plain words, instead of the stored value. */
export const NUMBER_STATUS_LABELS: Record<
  WhatsAppPhoneNumber["status"],
  string
> = {
  active: "Active",
  inactive: "Turned off",
  plan_locked: "Over your plan's limit",
  archived: "Removed"
};

export const numberStatusLabel = (status: WhatsAppPhoneNumber["status"]) =>
  NUMBER_STATUS_LABELS[status] || "Unknown";

export const CONNECTION_LABELS: Record<
  WhatsAppPhoneNumber["connectionStatus"],
  string
> = {
  pending: "Setting up",
  ready: "Ready",
  disconnected: "Disconnected"
};

export const connectionLabel = (
  status: WhatsAppPhoneNumber["connectionStatus"]
) => CONNECTION_LABELS[status] || "Unknown";

/** Where the test message that turns on broadcasts has got to. */
export const READINESS_LABELS: Record<WhatsAppOutboundReadinessStatus, string> =
  {
    not_tested: "Test message not sent yet",
    template_pending: "Getting the test message ready",
    testing: "Test message sent, waiting for delivery",
    ready: "Broadcasts are ready",
    failed: "Test message didn't arrive",
    inconclusive: "Couldn't tell if the test message arrived"
  };

export const readinessLabel = (status?: string | null) =>
  READINESS_LABELS[
    (status || "not_tested") as WhatsAppOutboundReadinessStatus
  ] || READINESS_LABELS.not_tested;

/** The number itself, else its name; never the internal id. */
export const numberTitle = (number: WhatsAppPhoneNumber) =>
  number.displayPhoneNumber ||
  number.name?.current ||
  number.verifiedName ||
  "WhatsApp number";

/** The name under the number; empty when there's nothing better to show. */
export const numberSubtitle = (number: WhatsAppPhoneNumber) =>
  number.name?.current ||
  number.verifiedName ||
  number.businessAccountName ||
  "";

/** Messages for connecting a number through the Facebook window. */
export const CONNECT_WORDS = {
  failed: "Couldn't connect your WhatsApp number. Please try again.",
  notAvailable:
    "Connecting a WhatsApp number isn't available right now. Please try again later.",
  stillLoading: "The Facebook window is still loading. Try again in a moment.",
  closed:
    "The Facebook window was closed before connecting finished. Nothing was changed.",
  noPhoneNumber:
    "We didn't get the phone number from the Facebook window. Please try connecting again.",
  notFinished:
    "Connecting didn't finish in the Facebook window. Please try again.",
  unreadable:
    "We couldn't read the answer from the Facebook window. Please try connecting again."
};
