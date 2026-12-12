// Why Meta rejected a template (backend 0093e94), in plain words. Meta's own
// sentences (rejectionInfo) come first; without them, its code
// (rejectionReason) in words. On a draft, rejectionReason can also be the
// sentence from a submit that failed.

import type { MessageTemplate } from "@/client-api/types/templates.type";

export interface TemplateRejectionView {
  title: string;
  reason: string | null;
  recommendation: string | null;
}

const CODE_TEXT: Record<string, string> = {
  INVALID_FORMAT:
    "The format isn't accepted, often the variables. Write them as {{1}}, {{2}}.",
  INCORRECT_CATEGORY:
    "WhatsApp thinks this template belongs in another category, usually Marketing."
};

// Meta's codes are upper case with underscores; "NONE" means no reason.
const isRejectionCode = (value: string) =>
  /^[A-Z][A-Z0-9_]*$/.test(value) && value !== "NONE";

/** "TAG_CONTENT_MISMATCH" → "Meta's reason: tag content mismatch". */
export const rejectionCodeText = (code: string) =>
  CODE_TEXT[code] ||
  `WhatsApp's reason: ${code.toLowerCase().replace(/_+/g, " ").trim()}`;

const clean = (value?: string | null) =>
  typeof value === "string" && value.trim() ? value.trim() : null;

/**
 * What to show for a rejected template, or a draft whose submit failed.
 * Null when there's nothing to say (the generic status line stays).
 */
export const templateRejection = (
  template: Pick<
    MessageTemplate,
    "status" | "source" | "rejectionReason" | "rejectionInfo"
  >
): TemplateRejectionView | null => {
  const rejected = String(template.status || "").toUpperCase() === "REJECTED";
  const isDraft = template.source === "draft";
  if (!rejected && !isDraft) return null;

  const code = clean(template.rejectionReason);
  const codeText = code
    ? isRejectionCode(code)
      ? rejectionCodeText(code)
      : code === "NONE"
        ? null
        : code
    : null;
  const reason = clean(template.rejectionInfo?.reason) || codeText;
  const recommendation = clean(template.rejectionInfo?.recommendation);
  if (!reason && !recommendation) return null;
  return {
    title: rejected ? "Why WhatsApp rejected it" : "Why it wasn't submitted",
    reason,
    recommendation
  };
};

/**
 * Text split into plain parts and web links. A full stop or bracket at the
 * end of a link is the sentence's, not the link's.
 */
export const splitLinks = (text: string) => {
  const parts: Array<{ text: string; href?: string }> = [];
  let last = 0;
  for (const match of text.matchAll(/https?:\/\/[^\s<>"]+/g)) {
    let url = match[0];
    while (/[.,;:!?)\]'"]$/.test(url)) url = url.slice(0, -1);
    const start = match.index ?? 0;
    if (start > last) parts.push({ text: text.slice(last, start) });
    parts.push({ text: url, href: url });
    last = start + url.length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
};
