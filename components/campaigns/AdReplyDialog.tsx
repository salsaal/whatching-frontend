import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { updateCampaignSource } from "@/client-api/functions/campaigns";
import {
  AdSourceReplySetting,
  CampaignSource
} from "@/client-api/types/campaigns.type";
import {
  AdReplyChoice,
  useAdReplyFlows
} from "@/components/campaigns/AdReplyChoice";
import { AdReplyBotOffNote } from "@/components/campaigns/AdReplyCard";
import { AdReplyPreview } from "@/components/campaigns/AdReplyPreview";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { useBotSettings } from "@/hooks/useBotSettings";
import {
  AdReplyDraft,
  adReplyBlockedByBotOff,
  adReplyLabel,
  adReplyProblem,
  draftFromAd,
  draftFromAllAds,
  draftToSetting,
  effectiveAdReplyMode,
  sameDraft
} from "@/lib/adReplies";
import { adDisplayName, isWaitingAd } from "@/lib/ads";

/** One ad's own reply, or "Same as all ads". */
export function AdReplyDialog({
  campaign,
  onOpenChange
}: {
  campaign: CampaignSource | null;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<AdReplyDraft>(() =>
    draftFromAd(campaign?.reply)
  );
  const [showProblem, setShowProblem] = useState(false);
  const {
    flows,
    groups,
    isLoading: flowsLoading
  } = useAdReplyFlows(Boolean(campaign));
  const { settings } = useBotSettings();
  const allAds = settings?.adReply;

  useEffect(() => {
    setDraft(draftFromAd(campaign?.reply));
    setShowProblem(false);
  }, [campaign]);

  const { mutate: save, isPending } = useMutation({
    mutationFn: updateCampaignSource,
    meta: { showToast: false },
    onSuccess: () => {
      toast.success("Reply saved.");
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      onOpenChange(false);
    },
    onError: (error: AxiosError<{ message?: string }>) =>
      toast.error(
        error.response?.data?.message ||
          "The reply couldn't be saved. Please try again."
      )
  });

  const problem = adReplyProblem(draft);
  const changed = !sameDraft(draft, draftFromAd(campaign?.reply));
  // What would really go out: this choice, or the all-ads reply.
  const sentDraft = draft.mode === "default" ? draftFromAllAds(allAds) : draft;
  const blocked = adReplyBlockedByBotOff(
    effectiveAdReplyMode(draftToSetting(draft), allAds),
    settings?.isBotEnabled
  );

  return (
    <Dialog
      open={Boolean(campaign)}
      onOpenChange={(open) => {
        if (!open) onOpenChange(false);
      }}
    >
      <DialogContent className="sm:max-w-lg md:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="break-words">
            {campaign ? adDisplayName(campaign) : "This ad"}
          </DialogTitle>
          <DialogDescription>
            {campaign && isWaitingAd(campaign)
              ? "Nobody has messaged from this ad yet. Choose what the first person gets back."
              : "What we reply to the first message from this ad."}{" "}
            This replaces the reply for all ads, for this ad only.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1">
          {blocked && <AdReplyBotOffNote />}
          <div className="grid items-stretch gap-4 md:grid-cols-[minmax(0,1fr)_300px]">
            <AdReplyChoice
              value={draft}
              onChange={(next) => {
                setDraft(next);
                setShowProblem(false);
              }}
              flows={flows}
              groups={groups}
              flowsLoading={flowsLoading}
              withDefault
              defaultLabel={adReplyLabel(
                { mode: "default" } as AdSourceReplySetting,
                flows,
                allAds ?? null
              )}
              disabled={isPending}
              problem={showProblem ? problem : ""}
              idPrefix={`ad-reply-${campaign?._id || "none"}`}
            />
            <AdReplyPreview
              draft={sentDraft}
              flows={flows}
              className="h-full"
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!changed || isPending}
            isLoading={isPending}
            onClick={() => {
              if (problem) {
                setShowProblem(true);
                return;
              }
              if (!campaign) return;
              save({
                campaignSourceId: campaign._id,
                reply: draftToSetting(draft) as AdSourceReplySetting
              });
            }}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
