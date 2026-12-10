import type { MessageTemplate } from "@/client-api/types/templates.type";

/** The template "Set up login codes" makes (backend LOGIN_CODE_TEMPLATE_NAME). */
export const LOGIN_CODE_TEMPLATE_NAME = "whatching_login_code";

export type LoginCodeState =
  | "none"
  | "waiting"
  | "ready"
  | "rejected"
  | "paused";

export const LOGIN_CODE_LABELS: Record<LoginCodeState, string> = {
  none: "Not set up",
  waiting: "Waiting for WhatsApp approval",
  ready: "Ready",
  rejected: "Rejected",
  paused: "Paused by WhatsApp"
};

/**
 * The login-code template's state, from the templates list. With several
 * (one per WhatsApp account or language), the best one counts.
 */
export const loginCodeState = (
  templates: Pick<MessageTemplate, "name" | "status">[]
): LoginCodeState => {
  const statuses = templates
    .filter((template) => template.name === LOGIN_CODE_TEMPLATE_NAME)
    .map((template) => String(template.status || "").toUpperCase());
  if (!statuses.length) return "none";
  if (statuses.some((status) => ["APPROVED", "REINSTATED"].includes(status))) {
    return "ready";
  }
  // Anything still in review, or a status we don't know, is waiting.
  if (
    statuses.some(
      (status) => !["REJECTED", "PAUSED", "DISABLED"].includes(status)
    )
  ) {
    return "waiting";
  }
  if (statuses.some((status) => ["PAUSED", "DISABLED"].includes(status))) {
    return "paused";
  }
  return "rejected";
};
