// WhatsApp lets an approved template be edited once in 24 hours and 10
// times in 30 days (rejected and paused ones without limit). The server
// keeps the times in approvedEditTimes and refuses with 429 and
// details.canEditAfter; this tells the app the same in advance.

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * When an approved template can next be edited, or null when it can be
 * edited now (or isn't approved).
 */
export const nextEditAfter = (
  template: { status?: string; approvedEditTimes?: string[] } | null,
  now = Date.now()
): Date | null => {
  if (!template || String(template.status || "").toUpperCase() !== "APPROVED")
    return null;
  const edits = (template.approvedEditTimes || [])
    .map((at) => new Date(at).getTime())
    .filter((at) => Number.isFinite(at) && now - at < 30 * DAY_MS)
    .sort((a, b) => a - b);
  if (!edits.length) return null;
  const candidates = [edits[edits.length - 1] + DAY_MS];
  if (edits.length >= 10)
    candidates.push(edits[edits.length - 10] + 30 * DAY_MS);
  const after = Math.max(...candidates);
  return after > now ? new Date(after) : null;
};

/** "13 Dec, 2:15 pm", as the server words it. */
export const editTimeText = (date: Date) =>
  date
    .toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true
    })
    .replace(/\b(AM|PM)\b/, (part) => part.toLowerCase());
