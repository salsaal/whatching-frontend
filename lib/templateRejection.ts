// Why WhatsApp rejected a template, or why a draft's send for review
// failed, in plain words. The server sends `rejection` ({ title, fix, note,
// detail }, backend dbcf0f1); older data falls back to its code
// (rejectionReason) and WhatsApp's own sentences (rejectionInfo).

import type {
  MessageTemplate,
  TemplateRejectionInfo
} from "@/client-api/types/templates.type";

export interface TemplateRejectionView {
  title: string;
  /** What to change. */
  fix: string;
  /** Our sentence from a send for review that failed. */
  detail: string | null;
  /** WhatsApp's own explanation. */
  note: string | null;
}

const CODE_TEXT: Record<string, string> = {
  INVALID_FORMAT:
    "The format isn't accepted, often the variables. Write them as {{1}}, {{2}}.",
  INCORRECT_CATEGORY:
    "WhatsApp thinks this template belongs in another category, usually Marketing."
};

// WhatsApp's codes are upper case with underscores; "NONE" means no reason.
const isRejectionCode = (value: string) =>
  /^[A-Z][A-Z0-9_]*$/.test(value) && value !== "NONE";

/** "TAG_CONTENT_MISMATCH" → "WhatsApp's reason: tag content mismatch". */
export const rejectionCodeText = (code: string) =>
  CODE_TEXT[code] ||
  `WhatsApp's reason: ${code.toLowerCase().replace(/_+/g, " ").trim()}`;

const clean = (value?: string | null) =>
  typeof value === "string" && value.trim() ? value.trim() : null;

const fromServer = (
  rejection: TemplateRejectionInfo
): TemplateRejectionView | null => {
  const title = clean(rejection.title);
  const fix = clean(rejection.fix);
  if (!title && !fix) return null;
  const detail = clean(rejection.detail);
  const note = clean(rejection.note);
  return {
    title: title || "WhatsApp didn't approve this template",
    fix: fix || "",
    detail: detail && detail !== fix ? detail : null,
    note
  };
};

/**
 * What to show for a rejected template, or a draft whose send for review
 * failed. Null when there's nothing to say (the generic status line stays).
 */
export const templateRejection = (
  template: Pick<
    MessageTemplate,
    "status" | "source" | "rejectionReason" | "rejectionInfo" | "rejection"
  >
): TemplateRejectionView | null => {
  if (template.rejection) return fromServer(template.rejection);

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
  const note =
    [
      clean(template.rejectionInfo?.reason),
      clean(template.rejectionInfo?.recommendation)
    ]
      .filter(Boolean)
      .join(" ") || null;
  if (!rejected) {
    // A draft: only a failed send for review has something to say.
    return codeText
      ? {
          title: "This couldn't be sent for review",
          fix: codeText,
          detail: null,
          note: null
        }
      : null;
  }
  if (!codeText && !note) return null;
  return {
    title: "WhatsApp didn't approve this template",
    fix: codeText || "Change the template and send it for review again.",
    detail: null,
    note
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
