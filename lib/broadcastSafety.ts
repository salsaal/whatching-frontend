// Safe sending, step 2 (backend 81b1193): a broadcast pauses when Meta
// flags its template, or goes out in waves while the template is yellow.

import type { Broadcast } from "@/client-api/types/broadcasts.type";

const clock = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true
});

/** "6:40 pm", in the viewer's time. */
const timeWords = (date: Date) => clock.format(date).toLowerCase();

export const isTemplatePaused = (broadcast: Pick<Broadcast, "status">) =>
  broadcast.status === "paused_template";

/** Sending in waves: `safety.slow.since` is set and it's still going out. */
export const isSendingInWaves = (
  broadcast: Pick<Broadcast, "status" | "safety">
) =>
  Boolean(broadcast.safety?.slow?.since) &&
  ["in_progress", "processing"].includes(broadcast.status);

/** "Sending in waves to protect your number · next wave at 6:40 pm". */
export const wavesLine = (
  broadcast: Pick<Broadcast, "safety">,
  now: Date = new Date()
) => {
  const next = broadcast.safety?.slow?.nextWaveAt
    ? new Date(broadcast.safety.slow.nextWaveAt)
    : null;
  return next && !Number.isNaN(next.getTime()) && next > now
    ? `Sending in waves to protect your number · next wave at ${timeWords(next)}`
    : "Sending in waves to protect your number";
};

/** What the people still to get it are waiting for. */
export const waitingLabel = (
  broadcast: Pick<Broadcast, "status" | "safety">
) =>
  isTemplatePaused(broadcast)
    ? "Waiting until you resume"
    : isSendingInWaves(broadcast)
      ? "Waiting for the next wave"
      : "Waiting to retry";

export const waitingSub = (broadcast: Pick<Broadcast, "status" | "safety">) =>
  isTemplatePaused(broadcast)
    ? "They get it if you resume"
    : isSendingInWaves(broadcast)
      ? "Sent in the next waves"
      : "Retried automatically";

/**
 * The server says Meta's pause ends "until about 13:00 UTC"; say it in the
 * viewer's time. The rest of the sentence is left as the server wrote it.
 */
export const localizeUtcTimes = (text: string, now: Date = new Date()) =>
  text.replace(/(\d{1,2}):(\d{2}) UTC/g, (match, hours, minutes) => {
    const at = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
        Number(hours),
        Number(minutes)
      )
    );
    // A time already past today is tomorrow's.
    if (at.getTime() < now.getTime() - 60 * 60 * 1000) {
      at.setUTCDate(at.getUTCDate() + 1);
    }
    return Number.isNaN(at.getTime()) ? match : timeWords(at);
  });

/** The template alerts that link to Templates (safe sending, step 2). */
export const TEMPLATE_ALERT_CODES = new Set([
  "TEMPLATE_PAUSED_BY_META",
  "TEMPLATE_QUALITY_LOW"
]);
