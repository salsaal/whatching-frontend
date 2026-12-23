import type {
  DeveloperWebhook,
  DeveloperWebhookDelivery,
  DeveloperWebhookEvent
} from "@/client-api/types/developerWebhooks.type";
import { formatWhen } from "@/lib/displayFormat";

// Settings → Webhooks: the plain words for a webhook's state, its events
// and its deliveries. The server's rules are in backend
// developerWebhookService.ts (5 at most, https only, off after 50 failures).

export const MAX_WEBHOOKS = 5;

export const DISABLED_TEXT =
  "We turned this off after 50 deliveries in a row didn't arrive. Fix your server, then turn it back on.";

export type WebhookTone = "muted" | "green" | "red" | "amber";

/** The line under a webhook: the last result, paused, or turned off by us. */
export const webhookStatusLine = (
  hook: DeveloperWebhook,
  now: Date = new Date()
): { text: string; tone: WebhookTone } => {
  if (hook.status === "disabled") return { text: DISABLED_TEXT, tone: "red" };
  if (hook.status === "paused") {
    return {
      text: "Paused. Nothing is sent until you turn it back on.",
      tone: "muted"
    };
  }
  const success = hook.lastSuccessAt ? Date.parse(hook.lastSuccessAt) : NaN;
  const failure = hook.lastFailureAt ? Date.parse(hook.lastFailureAt) : NaN;
  if (Number.isFinite(failure) && !(success >= failure)) {
    return {
      text: `Last delivery didn't arrive (${formatWhen(hook.lastFailureAt, now)})${
        hook.lastError ? `: ${hook.lastError}` : "."
      }`,
      tone: "red"
    };
  }
  if (Number.isFinite(success)) {
    return {
      text: `Last delivered ${formatWhen(hook.lastSuccessAt, now)}.`,
      tone: "green"
    };
  }
  return { text: "Nothing sent yet.", tone: "muted" };
};

/** The event's plain words; "Test" for Send test's ping. */
export const eventDescription = (
  name: string,
  events: DeveloperWebhookEvent[]
) =>
  name === "ping"
    ? "Test"
    : events.find((event) => event.name === name)?.description || name;

/** "All events", or the chosen events' plain words. */
export const webhookEventsText = (
  chosen: string[],
  events: DeveloperWebhookEvent[]
) => {
  if (
    events.length > 0 &&
    events.every((event) => chosen.includes(event.name))
  ) {
    return "All events";
  }
  return chosen.map((name) => eventDescription(name, events)).join(" · ");
};

/** Send test's result. */
export const testResultText = (result: {
  ok: boolean;
  responseStatus: number | null;
  error: string | null;
}) => {
  if (result.ok) {
    return result.responseStatus
      ? `Your server answered ${result.responseStatus}.`
      : "It arrived.";
  }
  const answer = result.responseStatus
    ? `Your server answered ${result.responseStatus}`
    : "It didn't arrive";
  return result.error && !/^Your server answered/.test(result.error)
    ? `${answer}: ${result.error}`
    : `${answer}.`;
};

export const DELIVERY_STATUS: Record<
  DeveloperWebhookDelivery["status"],
  { label: string; tone: WebhookTone }
> = {
  succeeded: { label: "Delivered", tone: "green" },
  failed: { label: "Failed", tone: "red" },
  pending: { label: "Trying", tone: "muted" }
};

/** The server's own words for a problem, else how your server answered. */
export const deliveryAnswerText = (delivery: DeveloperWebhookDelivery) => {
  if (delivery.status !== "succeeded" && delivery.error) return delivery.error;
  if (delivery.responseStatus) {
    return `Your server answered ${delivery.responseStatus}`;
  }
  return delivery.status === "pending" ? "Not sent yet" : "No answer";
};

export const triesText = (attempts: number) =>
  `${attempts} ${attempts === 1 ? "try" : "tries"}`;

/** A webhook address the server will take: a full https:// address. */
export const webhookUrlProblem = (url: string) => {
  const trimmed = url.trim();
  if (!trimmed) return "Enter your server's address.";
  if (!/^https:\/\//i.test(trimmed))
    return "The address must start with https://";
  try {
    new URL(trimmed);
  } catch {
    return "Enter a full web address starting with https://";
  }
  return null;
};

/** Added by a connected app (Zapier, Make, Pabbly), not in Settings. */
export const isConnectedAppWebhook = (hook: Pick<DeveloperWebhook, "source">) =>
  hook.source === "api";

/** Only webhooks made in Settings count towards MAX_WEBHOOKS. */
export const settingsWebhookCount = (
  hooks: Array<Pick<DeveloperWebhook, "source">>
) => hooks.filter((hook) => !isConnectedAppWebhook(hook)).length;

/** "Added by Zapier", or "Added by a connected app" without a name. */
export const webhookAddedByText = (hook: Pick<DeveloperWebhook, "label">) =>
  `Added by ${hook.label?.trim() || "a connected app"}`;
