import { AlertCircle, MessageSquareReply } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import {
  AdReplyChoice,
  useAdReplyFlows
} from "@/components/campaigns/AdReplyChoice";
import { AdReplyPreview } from "@/components/campaigns/AdReplyPreview";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useBotSettings } from "@/hooks/useBotSettings";
import {
  AD_REPLY_BOT_OFF_WARNING,
  AdReplyDraft,
  adReplyBlockedByBotOff,
  adReplyProblem,
  draftFromAllAds,
  draftToSetting,
  sameDraft
} from "@/lib/adReplies";
import { AdReplySetting } from "@/client-api/types/campaigns.type";

/** The amber line when the bot is off and this reply wouldn't go out. */
export function AdReplyBotOffNote() {
  return (
    <p className="flex gap-2 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
      <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600" />
      <span>
        {AD_REPLY_BOT_OFF_WARNING.replace(" in Bot settings.", " in ")}
        <Link
          href="/bot/settings"
          className="font-medium underline underline-offset-2"
        >
          Bot settings
        </Link>
        .
      </span>
    </p>
  );
}

/**
 * The reply for every ad that hasn't got its own: the first thing someone
 * gets after messaging you from an ad. Shown to people who can manage the
 * bot (flows:manage).
 */
export function AdReplyCard({
  adAccountConnected
}: {
  /** With an ad account, ads are listed before anyone messages from them. */
  adAccountConnected: boolean;
}) {
  const { settings, isLoading, isUpdating, updateSettings } = useBotSettings();
  const saved = useMemo(
    () => draftFromAllAds(settings?.adReply),
    [settings?.adReply]
  );
  const [draft, setDraft] = useState<AdReplyDraft>(saved);
  const [showProblem, setShowProblem] = useState(false);
  const { flows, groups, isLoading: flowsLoading } = useAdReplyFlows(true);

  useEffect(() => {
    setDraft(saved);
    setShowProblem(false);
  }, [saved]);

  const problem = adReplyProblem(draft);
  const changed = !sameDraft(draft, saved);
  const blocked =
    draft.mode !== "default" &&
    adReplyBlockedByBotOff(draft.mode, settings?.isBotEnabled);

  const save = () => {
    if (problem) {
      setShowProblem(true);
      return;
    }
    updateSettings(
      { adReply: draftToSetting(draft) as AdReplySetting },
      { onSuccess: () => toast.success("Reply for all ads saved.") }
    );
  };

  return (
    <section
      aria-labelledby="all-ads-reply"
      className="rounded-lg bg-white p-5 shadow-xs"
    >
      <div className="flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-primary/10 text-primary">
          <MessageSquareReply className="size-4" />
        </div>
        <div className="min-w-0">
          <h2 id="all-ads-reply" className="font-heading text-lg font-semibold">
            When someone messages you from an ad
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            We answer their first message with this. After that, your bot and
            team carry on as usual.{" "}
            {adAccountConnected
              ? "Every ad without its own reply gets this one, including new ads."
              : "Each ad shows up below after the first person messages from it. Until then, it gets this reply."}
          </p>
        </div>
      </div>

      {!isLoading && blocked && (
        <div className="mt-4">
          <AdReplyBotOffNote />
        </div>
      )}

      {isLoading ? (
        <div className="mt-4 space-y-2">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-14" />
          ))}
        </div>
      ) : (
        // The chat sits beside the choices, as tall as they are; below them
        // on phones.
        <div className="mt-4 grid items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <AdReplyChoice
            value={draft}
            onChange={(next) => {
              setDraft(next);
              setShowProblem(false);
            }}
            flows={flows}
            groups={groups}
            flowsLoading={flowsLoading}
            disabled={isUpdating}
            problem={showProblem ? problem : ""}
            idPrefix="all-ads-reply"
          />
          <AdReplyPreview draft={draft} flows={flows} className="h-full" />
        </div>
      )}

      <div className="mt-4 flex items-center justify-end gap-3">
        {changed && !isUpdating && (
          <span className="text-sm text-muted-foreground">Not saved yet</span>
        )}
        <Button
          type="button"
          disabled={isLoading || !changed || isUpdating}
          isLoading={isUpdating}
          onClick={save}
        >
          Save
        </Button>
      </div>
    </section>
  );
}
