import {
  AdReplySetting,
  AdSourceReplySetting
} from "@/client-api/types/campaigns.type";
import {
  BotCanvasTrigger,
  BotCanvasTriggerSummary
} from "@/client-api/types/bot.type";

// Ad replies: what we answer to the first message someone sends after
// tapping a Click-to-WhatsApp ad. One setting for all ads (bot settings),
// and each ad can set its own (the ad's `reply`).

export const AD_REPLY_TEXT_MAX = 1024;

/** The subscribe and unsubscribe flows can't be an ad reply. */
const HIDDEN_TRIGGER_KEYS = new Set(["OPT_IN", "OPT_OUT"]);

export type AdReplyChoiceMode = AdSourceReplySetting["mode"];

export interface AdReplyDraft {
  mode: AdReplyChoiceMode;
  text: string;
  triggerKey: string;
}

export const AD_REPLY_OPTIONS: Array<{
  value: AdReplyChoiceMode;
  label: string;
  help: string;
}> = [
  {
    value: "default",
    label: "Same as all ads",
    help: "Use the reply for all ads, set at the top of this page."
  },
  {
    value: "off",
    label: "Let the bot answer",
    help: "Your bot answers the way it answers any message."
  },
  {
    value: "message",
    label: "Send a message",
    help: "Answer with a message you type. It goes out even when the bot is off."
  },
  {
    value: "flow",
    label: "Start a flow",
    help: "Answer with one of your bot flows."
  }
];

export const adReplyFlowChoices = (triggers: BotCanvasTrigger[] = []) =>
  triggers.filter(
    (trigger) => !HIDDEN_TRIGGER_KEYS.has(trigger.triggerKey.toUpperCase())
  );

export interface AdReplyFlowGroup {
  canvasId: string;
  name: string;
  flows: BotCanvasTrigger[];
}

/**
 * The blocks an ad reply may start, grouped by the flow they're in: the
 * flows answering on the workspace's numbers (answeringFlows), main flow
 * first. Older answers without it: the one published flow's blocks.
 * A block key in two flows is offered once, under the first.
 */
export const adReplyFlowGroups = (
  summary?: Pick<BotCanvasTriggerSummary, "triggers" | "answeringFlows">
): AdReplyFlowGroup[] => {
  if (!summary?.answeringFlows) {
    const flows = adReplyFlowChoices(summary?.triggers);
    return flows.length ? [{ canvasId: "", name: "", flows }] : [];
  }
  const seen = new Set<string>();
  return [...summary.answeringFlows]
    .sort((a, b) => Number(b.isMain) - Number(a.isMain))
    .map((flow) => ({
      canvasId: String(flow.canvasId),
      name: flow.name,
      flows: adReplyFlowChoices(flow.triggers).filter((trigger) => {
        if (seen.has(trigger.triggerKey)) return false;
        seen.add(trigger.triggerKey);
        return true;
      })
    }))
    .filter((group) => group.flows.length > 0);
};

/** The all-ads setting as a draft. Missing means the normal bot reply. */
export const draftFromAllAds = (
  setting?: Partial<AdReplySetting> | null
): AdReplyDraft => ({
  mode: setting?.mode || "off",
  text: setting?.text || "",
  triggerKey: setting?.triggerKey || ""
});

/** One ad's setting as a draft. Missing means "same as all ads". */
export const draftFromAd = (
  setting?: Partial<AdSourceReplySetting> | null
): AdReplyDraft => ({
  mode: setting?.mode || "default",
  text: setting?.text || "",
  triggerKey: setting?.triggerKey || ""
});

/** Only the field the mode needs, like the backend keeps it. */
export const draftToSetting = (draft: AdReplyDraft) => ({
  mode: draft.mode,
  ...(draft.mode === "message" ? { text: draft.text.trim() } : {}),
  ...(draft.mode === "flow" ? { triggerKey: draft.triggerKey } : {})
});

export const sameDraft = (a: AdReplyDraft, b: AdReplyDraft) =>
  JSON.stringify(draftToSetting(a)) === JSON.stringify(draftToSetting(b));

/** Same wording as the backend's 400s, caught before saving. */
export const adReplyProblem = (draft: AdReplyDraft) => {
  if (draft.mode === "message" && !draft.text.trim()) {
    return "Type the message to send.";
  }
  if (draft.mode === "flow" && !draft.triggerKey) {
    return "Choose the flow to start.";
  }
  return "";
};

const flowName = (triggerKey: string | undefined, flows: BotCanvasTrigger[]) =>
  flows.find((flow) => flow.triggerKey === triggerKey)?.name || "";

/** "Hi! Thanks for…": the start of a typed reply, for a row. */
const textPreview = (text: string | undefined, max = 22) => {
  const clean = (text || "").replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max).trimEnd()}…` : clean;
};

/** The all-ads reply in a few words: "Send a message", "Flow: Price list". */
const allAdsSummary = (
  allAds: Partial<AdReplySetting> | null | undefined,
  flows: BotCanvasTrigger[]
) => {
  const mode = allAds?.mode || "off";
  if (mode === "message") return "Send a message";
  if (mode === "flow") {
    const name = flowName(allAds?.triggerKey, flows);
    return name ? `Flow: ${name}` : "a flow that isn't live";
  }
  return "Let the bot answer";
};

/**
 * The short label on an ad row's Reply control: "Message: Hi! Our…",
 * "Flow: Price list", "Let the bot answer", or "Same as all ads (now: …)"
 * when the all-ads setting is known.
 */
export const adReplyLabel = (
  setting: Partial<AdSourceReplySetting> | null | undefined,
  flows: BotCanvasTrigger[],
  allAds?: Partial<AdReplySetting> | null
) => {
  const mode = setting?.mode || "default";
  if (mode === "message") return `Message: ${textPreview(setting?.text)}`;
  if (mode === "off") return "Let the bot answer";
  if (mode === "flow") {
    const name = flowName(setting?.triggerKey, flows);
    return name ? `Flow: ${name}` : "Flow (not live)";
  }
  return allAds === undefined
    ? "Same as all ads"
    : `Same as all ads (now: ${allAdsSummary(allAds, flows)})`;
};

/** What an ad really sends: its own reply, or the all-ads one. */
export const effectiveAdReplyMode = (
  setting: Partial<AdSourceReplySetting> | null | undefined,
  allAds: Partial<AdReplySetting> | null | undefined
): AdReplySetting["mode"] => {
  const own = setting?.mode;
  if (own && own !== "default") return own;
  return allAds?.mode || "off";
};

export const AD_REPLY_BOT_OFF_WARNING =
  "Your bot is off, so this reply won't be sent. Choose 'Send a message', or turn the bot on in Bot settings.";

/**
 * Since backend 97508d5 a typed message goes out with the bot off; a flow or
 * "let the bot answer" doesn't. True when the chosen reply won't be sent.
 */
export const adReplyBlockedByBotOff = (
  mode: AdReplySetting["mode"],
  isBotEnabled: boolean | undefined
) => isBotEnabled === false && mode !== "message";
