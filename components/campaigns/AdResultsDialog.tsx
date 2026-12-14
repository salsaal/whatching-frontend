import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { getCampaignPerformance } from "@/client-api/functions/campaigns";
import type {
  AdsRange,
  CampaignSource
} from "@/client-api/types/campaigns.type";
import { QueryErrorState } from "@/components/shared/QueryErrorState";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { adDisplayName } from "@/lib/ads";
import { formatCount } from "@/lib/displayFormat";
import { formatOrderTotal } from "@/lib/store";
import { cn } from "@/lib/utils";

export const ADS_RANGES: Array<{ value: AdsRange; label: string }> = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" }
];

/** The 7 / 30 / 90 days switch used on the Ads page and in results. */
export function AdsRangeSwitch({
  value,
  onChange,
  className
}: {
  value: AdsRange;
  onChange: (value: AdsRange) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label="Period"
      className={cn("inline-flex rounded-sm bg-muted p-1", className)}
    >
      {ADS_RANGES.map((item) => (
        <Button
          key={item.value}
          type="button"
          size="sm"
          variant={value === item.value ? "default" : "ghost"}
          aria-pressed={value === item.value}
          onClick={() => onChange(item.value)}
          className="flex-1"
        >
          {item.label}
        </Button>
      ))}
    </div>
  );
}

function Tile({
  label,
  value,
  highlight = false
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn("rounded-md p-3", highlight ? "bg-primary/5" : "border")}
    >
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-1 font-heading text-lg font-semibold tabular-nums",
          highlight && "text-primary"
        )}
      >
        {value}
      </p>
    </div>
  );
}

/** What an ad (or its whole campaign) cost and brought in the period. */
export function AdResultsDialog({
  campaign,
  initialRange,
  onOpenChange
}: {
  campaign: CampaignSource | null;
  initialRange: AdsRange;
  onOpenChange: (open: boolean) => void;
}) {
  const [range, setRange] = useState<AdsRange>(initialRange);
  useEffect(() => {
    if (campaign) setRange(initialRange);
  }, [campaign, initialRange]);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["campaign-performance", campaign?._id, range],
    queryFn: () => getCampaignPerformance(campaign!._id, { range }),
    enabled: Boolean(campaign)
  });
  const performance = data?.data;
  const currency = performance?.spend?.currency || undefined;
  const money = (amount: number) => formatOrderTotal(String(amount), currency);
  const adsInCampaign = performance?.adsInCampaign || 0;
  const isWholeCampaign = performance?.scope === "campaign";
  const days = ADS_RANGES.find((item) => item.value === range)?.label;

  return (
    <Dialog
      open={Boolean(campaign)}
      onOpenChange={(open) => {
        if (!open) onOpenChange(false);
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="break-words">
            {campaign ? adDisplayName(campaign) : ""}
          </DialogTitle>
          <DialogDescription>
            What this ad cost and brought in the last {days}.
          </DialogDescription>
        </DialogHeader>

        <AdsRangeSwitch value={range} onChange={setRange} className="w-full" />

        {isLoading ? (
          <div className="grid grid-cols-2 gap-3">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-16" />
            ))}
          </div>
        ) : isError ? (
          <QueryErrorState message="Couldn't load this ad's results. Try again." />
        ) : performance ? (
          <div className="space-y-4">
            {performance.spendAvailable && performance.spend ? (
              <>
                <p className="text-sm font-medium">
                  {isWholeCampaign
                    ? `Whole campaign: ${performance.campaignName || "Not named"} (${formatCount(adsInCampaign)} ${adsInCampaign === 1 ? "ad" : "ads"})`
                    : "This ad"}
                </p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <Tile
                    label="Spent"
                    value={money(performance.spend.amount || 0)}
                  />
                  <Tile
                    label="People who messaged"
                    value={formatCount(performance.leadsInRange || 0)}
                  />
                  <Tile
                    label="Cost per person"
                    value={
                      performance.costPerConversation != null
                        ? money(performance.costPerConversation)
                        : "–"
                    }
                    highlight
                  />
                  <Tile
                    label="Times shown"
                    value={formatCount(performance.spend.impressions || 0)}
                  />
                  <Tile
                    label="People reached"
                    value={
                      performance.spend.reachAtLeast
                        ? `At least ${formatCount(performance.spend.reach || 0)}`
                        : formatCount(performance.spend.reach || 0)
                    }
                  />
                  <Tile
                    label="Taps"
                    value={formatCount(performance.spend.clicks || 0)}
                  />
                </div>
                {isWholeCampaign && (
                  <p className="text-xs text-muted-foreground">
                    Meta hasn&apos;t sent this ad&apos;s own numbers yet, so
                    these cover every ad in the campaign.
                  </p>
                )}
              </>
            ) : (
              <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                {isWholeCampaign
                  ? `No ad spend in these dates yet. People who messaged in these dates: ${formatCount(performance.leadsInRange || 0)}.`
                  : performance.message ||
                    "Connect your Meta ad account to see what you spent on this ad."}
              </p>
            )}

            <p className="text-xs text-muted-foreground">
              People from this ad, all time:{" "}
              {formatCount(performance.touches.subscriberCount)}
            </p>
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
