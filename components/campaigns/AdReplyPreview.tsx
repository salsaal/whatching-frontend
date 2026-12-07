import { CheckCheck } from "lucide-react";
import { Fragment, type ReactNode, useMemo } from "react";

import type { BotCanvasTrigger } from "@/client-api/types/bot.type";
import type { AdReplyDraft } from "@/lib/adReplies";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

const SAMPLE_FIRST_MESSAGE = "Hi! Can I get more info on this?";

const timeFormat = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true
});

// WhatsApp's *bold*, _italic_ and ~strike~: the marks hug the words and
// sit at word edges, so snake_case_names stay as typed.
const FORMAT =
  /(?<![\p{L}\p{N}])([*_~])([^\s*_~](?:[^\n]*?[^\s])?)\1(?![\p{L}\p{N}])/gu;

/** A typed reply as WhatsApp shows it: line breaks kept, *bold*, _italic_. */
export const formatWhatsAppText = (text: string): ReactNode[] => {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(FORMAT)) {
    const [whole, mark, inner] = match;
    const index = match.index ?? 0;
    if (index > last) parts.push(text.slice(last, index));
    const key = `${index}-${mark}`;
    parts.push(
      mark === "*" ? (
        <strong key={key} className="font-semibold">
          {inner}
        </strong>
      ) : mark === "_" ? (
        <em key={key}>{inner}</em>
      ) : (
        <s key={key}>{inner}</s>
      )
    );
    last = index + whole.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
};

function Ticks({ time }: { time: string }) {
  return (
    <span className="float-right mt-1.5 ml-2 inline-flex translate-y-0.5 items-center gap-0.5 text-[11px] leading-none text-slate-500">
      {time}
      <CheckCheck className="size-3.5 text-[#53bdeb]" aria-label="Read" />
    </span>
  );
}

function OutgoingBubble({
  children,
  time,
  muted = false,
  dashed = false
}: {
  children: ReactNode;
  time: string;
  muted?: boolean;
  dashed?: boolean;
}) {
  return (
    <div className="flex justify-end">
      <div
        className={cn(
          "max-w-[85%] rounded-lg rounded-tr-none px-2.5 py-1.5 text-sm leading-snug shadow-xs [overflow-wrap:anywhere]",
          dashed
            ? "border border-dashed border-slate-400 bg-white/60 text-slate-500"
            : muted
              ? "bg-[#e9edef] text-slate-500 italic"
              : "bg-[#d9fdd3] text-slate-900"
        )}
      >
        <span className="whitespace-pre-wrap">{children}</span>
        {!dashed && <Ticks time={time} />}
      </div>
    </div>
  );
}

/**
 * The reply as a WhatsApp chat: the person's first message from the ad
 * (a sample) and what goes back. Shared by the reply for all ads and one
 * ad's reply box.
 */
export function AdReplyPreview({
  draft,
  flows,
  className
}: {
  draft: AdReplyDraft;
  flows: BotCanvasTrigger[];
  className?: string;
}) {
  const businessName =
    useOrganizationStore((state) => state.activeOrganization?.name) ||
    "Your business";
  const time = useMemo(() => timeFormat.format(new Date()).toLowerCase(), []);
  const text = draft.text.trim();

  let reply: ReactNode;
  if (draft.mode === "message") {
    reply = text ? (
      <OutgoingBubble time={time}>
        {formatWhatsAppText(text).map((part, index) => (
          <Fragment key={index}>{part}</Fragment>
        ))}
      </OutgoingBubble>
    ) : (
      <OutgoingBubble time={time} dashed>
        Your message shows here
      </OutgoingBubble>
    );
  } else if (draft.mode === "flow") {
    const name = flows.find(
      (flow) => flow.triggerKey === draft.triggerKey
    )?.name;
    reply = name ? (
      <OutgoingBubble time={time} muted>
        Your bot starts the flow &quot;{name}&quot;.
      </OutgoingBubble>
    ) : (
      <OutgoingBubble time={time} dashed>
        Choose a flow to start
      </OutgoingBubble>
    );
  } else {
    reply = (
      <OutgoingBubble time={time} muted>
        Your bot&apos;s usual reply
      </OutgoingBubble>
    );
  }

  return (
    <div
      aria-label="Preview of the reply in WhatsApp"
      className={cn(
        "flex min-h-44 flex-col overflow-hidden rounded-lg border bg-[#efeae2] md:min-h-64",
        className
      )}
    >
      <div className="flex items-center gap-2.5 border-b bg-[#f0f2f5] px-3 py-2">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold text-primary">
          {businessName.trim().charAt(0).toUpperCase() || "W"}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-slate-900">
            {businessName}
          </p>
          <p className="text-[11px] text-slate-500">Preview</p>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex justify-start">
          <div className="max-w-[85%] rounded-lg rounded-tl-none bg-white px-2.5 py-1.5 text-sm leading-snug text-slate-900 shadow-xs">
            <p className="mb-0.5 text-[11px] font-medium text-primary">
              From your ad · sample
            </p>
            {SAMPLE_FIRST_MESSAGE}
            <span className="float-right mt-1.5 ml-2 translate-y-0.5 text-[11px] leading-none text-slate-500">
              {time}
            </span>
          </div>
        </div>
        {reply}
      </div>
    </div>
  );
}
