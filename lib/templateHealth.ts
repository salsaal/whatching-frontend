// Safe sending, step 1: how Meta sees a template (backend 658d4b0). This
// only shows it; nothing about sending changes.

import type {
  MessageTemplate,
  TemplateHealth,
  TemplateHealthState
} from "@/client-api/types/templates.type";

// Always shown, so a template Meta hasn't rated yet says so (owner, 9 Dec).
export const TEMPLATE_HEALTH_DOTS: Record<
  TemplateHealthState,
  { dot: string; label: string }
> = {
  good: { dot: "bg-emerald-500", label: "Good" },
  low: { dot: "bg-amber-500", label: "Low" },
  very_low: { dot: "bg-red-500", label: "Very low" },
  paused: { dot: "bg-red-500", label: "Paused by WhatsApp" },
  disabled: { dot: "bg-red-500", label: "Turned off by WhatsApp" },
  unknown: { dot: "bg-muted-foreground/30", label: "Not rated yet" }
};

const clock = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true
});

/** "6:40 pm", or "tomorrow, 1:10 am", in the viewer's time. */
export const pausedUntilWords = (value: string, now: Date = new Date()) => {
  const until = new Date(value);
  if (Number.isNaN(until.getTime()) || until <= now) return "";
  const time = clock.format(until).toLowerCase();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (until.toDateString() === now.toDateString()) return time;
  if (until.toDateString() === tomorrow.toDateString()) {
    return `tomorrow, ${time}`;
  }
  return `${until.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, ${time}`;
};

/** The server's line, with when a pause should end; "" when there's none. */
export const templateHealthLine = (
  health?: TemplateHealth | null,
  now: Date = new Date()
) => {
  if (!health?.text) return "";
  const until = health.pausedUntil
    ? pausedUntilWords(health.pausedUntil, now)
    : "";
  return until ? `${health.text} Paused until about ${until}.` : health.text;
};

/** Worth a word before sending: people are blocking it, or it's paused. */
export const isTemplateHealthWarning = (health?: TemplateHealth | null) =>
  health?.state === "low" ||
  health?.state === "very_low" ||
  health?.state === "paused";

/** Amber while it's only low; red once Meta is close to acting or has. */
export const templateHealthTone = (health?: TemplateHealth | null) =>
  health?.state === "low"
    ? "border-amber-200 bg-amber-50 text-amber-900"
    : "border-red-200 bg-red-50 text-red-900";

/**
 * The dot for a template: its health, or the older quality field; grey
 * "Not rated yet" without either.
 */
export const templateHealthDot = (
  template: Pick<MessageTemplate, "health" | "qualityScore">
) => {
  if (template.health) return TEMPLATE_HEALTH_DOTS[template.health.state];
  const value = template.qualityScore;
  const raw =
    typeof value === "string"
      ? value
      : value && typeof value === "object"
        ? value.score || ""
        : "";
  const score = raw.toUpperCase();
  if (score.includes("GREEN") || score === "HIGH")
    return TEMPLATE_HEALTH_DOTS.good;
  if (score.includes("YELLOW") || score === "MEDIUM")
    return TEMPLATE_HEALTH_DOTS.low;
  if (score.includes("RED") || score === "LOW")
    return TEMPLATE_HEALTH_DOTS.very_low;
  return TEMPLATE_HEALTH_DOTS.unknown;
};
