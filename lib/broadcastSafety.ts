// Safe sending, step 2 (backend 81b1193): a broadcast pauses when Meta
// flags its template, or goes out in waves while the template is yellow.

import type {
  Broadcast,
  BroadcastAudience
} from "@/client-api/types/broadcasts.type";
import { formatCount } from "@/lib/displayFormat";

const clock = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true
});

/** "6:40 pm", in the viewer's time. */
const timeWords = (date: Date) => clock.format(date).toLowerCase();

export const isTemplatePaused = (broadcast: Pick<Broadcast, "status">) =>
  broadcast.status === "paused_template";

/** Slowed because Meta marked the template yellow (step 2). */
const isSlowed = (broadcast: Pick<Broadcast, "safety">) =>
  Boolean(broadcast.safety?.slow?.since);

/** People who never messaged, in waves (step 3). */
const hasColdWaves = (broadcast: Pick<Broadcast, "safety">) =>
  Boolean(broadcast.safety?.waves?.since);

/** Sending in waves, for either reason, while it's still going out. */
export const isSendingInWaves = (
  broadcast: Pick<Broadcast, "status" | "safety">
) =>
  (isSlowed(broadcast) || hasColdWaves(broadcast)) &&
  ["in_progress", "processing"].includes(broadcast.status);

const nextWave = (value: string | null | undefined, now: Date) => {
  const next = value ? new Date(value) : null;
  return next && !Number.isNaN(next.getTime()) && next > now
    ? ` · next wave at ${timeWords(next)}`
    : "";
};

/**
 * "Sending in waves to protect your number · next wave at 6:40 pm", with
 * "32 of 320 new contacts sent" for people who never messaged. A yellow
 * template's waves take over from those (step 2 over step 3).
 */
export const wavesLine = (
  broadcast: Pick<Broadcast, "safety">,
  now: Date = new Date()
) => {
  const base = "Sending in waves to protect your number";
  if (isSlowed(broadcast)) {
    return `${base}${nextWave(broadcast.safety?.slow?.nextWaveAt, now)}`;
  }
  const waves = broadcast.safety?.waves;
  const cold =
    typeof waves?.firstWave === "number" && typeof waves?.coldTotal === "number"
      ? ` · ${formatCount(waves.firstWave)} of ${formatCount(waves.coldTotal)} new contacts sent`
      : "";
  return `${base}${cold}${nextWave(waves?.nextWaveAt, now)}`;
};

/** Why it's in waves, when the server says (a yellow template). */
export const wavesReason = (broadcast: Pick<Broadcast, "safety">) =>
  (isSlowed(broadcast) && broadcast.safety?.slow?.reason) || "";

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

/**
 * "Send with another template" (owner, 9 Dec; backend 65a5879): the copy
 * goes only to the people the paused broadcast didn't reach, and sending it
 * cancels the paused one.
 */
export const withReachedLeftOut = (
  audience: BroadcastAudience,
  pausedBroadcastId?: string | null
): BroadcastAudience =>
  pausedBroadcastId
    ? { ...audience, excludeReachedByBroadcastId: pausedBroadcastId }
    : audience;

/** The wizard's note for that copy, with the server's count when it's in. */
export const anotherTemplateNote = (name: string, count?: number) => {
  const people =
    typeof count === "number"
      ? `the ${formatCount(count)} ${count === 1 ? "person who didn't" : "people who didn't"} get it yet`
      : "the people who didn't get it yet";
  return `Choose another template for “${name}”. This goes only to ${people}. “${name}” is cancelled when you send this.`;
};
