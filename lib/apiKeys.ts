import type { LoginCodeTemplate } from "@/client-api/types/apiKeys.type";

// The login code message's state comes from GET /organizations/api-keys
// (data.loginCodeTemplates, one per sending account): it is no longer in
// the Templates list.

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
  rejected: "Rejected by WhatsApp",
  paused: "Paused by WhatsApp"
};

type LoginCodeLike = Pick<LoginCodeTemplate, "status"> &
  Partial<Pick<LoginCodeTemplate, "rejectionReason">>;

const present = <T>(items: Array<T | null | undefined>) =>
  items.filter((item): item is T => Boolean(item));

/**
 * The login code message's state. With several (one per sending account),
 * the best one counts.
 */
export const loginCodeState = (
  templates: Array<LoginCodeLike | null | undefined>
): LoginCodeState => {
  const statuses = present(templates).map((template) =>
    String(template.status || "").toUpperCase()
  );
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

const REASON_TEXT: Record<string, string> = {
  INVALID_FORMAT: "The message's format wasn't accepted.",
  INCORRECT_CATEGORY: "WhatsApp thinks it belongs in another category.",
  TAG_CONTENT_MISMATCH: "The message didn't match its category."
};

/** Why WhatsApp rejected the login code message, in plain words, if known. */
export const loginCodeRejectionReason = (
  templates: Array<LoginCodeLike | null | undefined>
): string | null => {
  for (const template of present(templates)) {
    if (String(template.status || "").toUpperCase() !== "REJECTED") continue;
    const code = String(template.rejectionReason || "").trim();
    if (!code || code === "NONE") continue;
    if (REASON_TEXT[code]) return REASON_TEXT[code];
    // A code: "SOME_REASON" → "WhatsApp's reason: some reason".
    if (/^[A-Z][A-Z0-9_]*$/.test(code)) {
      return `WhatsApp's reason: ${code.toLowerCase().replace(/_+/g, " ").trim()}.`;
    }
    return code;
  }
  return null;
};
