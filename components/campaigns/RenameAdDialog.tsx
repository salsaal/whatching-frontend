import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { useState } from "react";
import { toast } from "sonner";

import { updateCampaignSource } from "@/client-api/functions/campaigns";
import { CampaignSource } from "@/client-api/types/campaigns.type";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { adDisplayName, canUseMetaName } from "@/lib/ads";

/**
 * Renames an ad. After a rename, and once Meta's name is known, it can go
 * back to Meta's name.
 */
export function RenameAdDialog({
  campaign,
  onOpenChange
}: {
  campaign: CampaignSource | null;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [label, setLabel] = useState(campaign ? adDisplayName(campaign) : "");

  const { mutate, isPending, variables } = useMutation({
    mutationFn: updateCampaignSource,
    meta: { showToast: false },
    onSuccess: (_response, sent) => {
      toast.success(sent.resetName ? "Meta's name is back." : "Ad renamed.");
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      onOpenChange(false);
    },
    onError: (error: AxiosError<{ message?: string }>) =>
      toast.error(
        error.response?.data?.message || "Couldn't rename the ad. Try again."
      )
  });

  return (
    <Dialog
      open={Boolean(campaign)}
      onOpenChange={(open) => {
        if (!open) onOpenChange(false);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Rename this ad</DialogTitle>
          <DialogDescription>
            This name shows here and on the contacts who came from this ad.
          </DialogDescription>
        </DialogHeader>
        <Input
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          placeholder="Ad name"
          aria-label="Ad name"
          maxLength={300}
        />
        {campaign && canUseMetaName(campaign) && (
          <p className="text-sm text-muted-foreground">
            Meta calls it &quot;{campaign.campaignName}
            {campaign.adName && campaign.adName !== campaign.campaignName
              ? ` · ${campaign.adName}`
              : ""}
            &quot;.{" "}
            <button
              type="button"
              className="font-medium text-primary hover:underline disabled:opacity-50"
              disabled={isPending}
              onClick={() =>
                mutate({ campaignSourceId: campaign._id, resetName: true })
              }
            >
              Use Meta&apos;s name
            </button>
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={
              !label.trim() ||
              isPending ||
              (campaign !== null && label.trim() === adDisplayName(campaign))
            }
            isLoading={isPending && !variables?.resetName}
            onClick={() =>
              campaign &&
              mutate({ campaignSourceId: campaign._id, label: label.trim() })
            }
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
