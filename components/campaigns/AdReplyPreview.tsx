import type { BotCanvasTrigger } from "@/client-api/types/bot.type";
import type { AdReplyDraft } from "@/lib/adReplies";

/**
 * What the person who tapped the ad gets back: the typed message as a
 * WhatsApp-style bubble, or a line saying what happens instead.
 */
export function AdReplyPreview({
  draft,
  flows
}: {
  draft: AdReplyDraft;
  flows: BotCanvasTrigger[];
}) {
  let body;
  if (draft.mode === "message") {
    body = draft.text.trim() ? (
      <div className="ml-auto max-w-[85%] rounded-lg rounded-tr-none bg-[#d9fdd3] px-3 py-2 text-sm whitespace-pre-wrap text-slate-900 shadow-xs [overflow-wrap:anywhere]">
        {draft.text.trim()}
      </div>
    ) : (
      <p className="text-sm text-muted-foreground">
        Type the message to see it here.
      </p>
    );
  } else if (draft.mode === "flow") {
    const name = flows.find(
      (flow) => flow.triggerKey === draft.triggerKey
    )?.name;
    body = (
      <p className="text-sm text-slate-700">
        {name
          ? `Your bot starts the flow "${name}".`
          : "Choose a flow to start."}
      </p>
    );
  } else {
    body = (
      <p className="text-sm text-slate-700">
        Your bot answers the way it answers any message.
      </p>
    );
  }
  return (
    <div className="rounded-lg bg-[#efeae2] p-3">
      <p className="mb-2 text-xs font-medium text-slate-600">
        What they get back
      </p>
      {body}
    </div>
  );
}
