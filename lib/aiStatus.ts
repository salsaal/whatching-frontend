export type AiStatus = {
  text: string;
  tone: "ok" | "muted" | "warning";
  link?: { href: string; label: string };
  /** A button that fixes it here, instead of a link. */
  action?: "turnOnBot";
};

/** The one line under "AI replies": is it answering, and if not, why. */
export const getAiStatus = ({
  isAiOn,
  isBotOn,
  isNothingLive,
  readyCount
}: {
  isAiOn: boolean;
  isBotOn: boolean;
  isNothingLive: boolean;
  readyCount: number;
}): AiStatus => {
  if (!isAiOn) {
    return {
      text: "Off. People only get your flow's replies.",
      tone: "muted"
    };
  }
  if (!isBotOn) {
    return {
      text: "Paused while the bot is off. Nothing replies, AI included.",
      tone: "warning",
      action: "turnOnBot"
    };
  }
  if (isNothingLive) {
    return {
      text: "Paused. No flow is live yet.",
      tone: "warning",
      link: { href: "/bot/flows", label: "Go to Flows" }
    };
  }
  if (readyCount === 0) {
    return {
      text: "Add something for the AI to read first.",
      tone: "warning"
    };
  }
  return {
    text: `On. Answers from ${readyCount} source${readyCount === 1 ? "" : "s"} when your flow has no reply.`,
    tone: "ok"
  };
};
