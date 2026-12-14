import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { Loader2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import {
  bulkContactAction,
  getContactLimit
} from "@/client-api/functions/subscribers";
import type {
  ContactLimit,
  ContactLimitList
} from "@/client-api/types/subscribers.type";
import { refreshAfterSetAside } from "@/components/contacts/SetAsideControl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useContactPacksPicker } from "@/hooks/useContactPacks";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { usePlanPrompt } from "@/hooks/usePlanPrompt";
import {
  contactMeterLine,
  makeRoomChoices,
  sendingListText,
  sendingListTone,
  SET_ASIDE_EXPLAINER
} from "@/lib/contactLimit";
import { addContactsLabel } from "@/lib/contactPacks";
import { formatCount } from "@/lib/displayFormat";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

/** The sending list's numbers, shared by the Contacts line and Make room. */
export const useContactLimit = ({
  enabled = true
}: { enabled?: boolean } = {}) => {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  return useQuery({
    queryKey: ["contact-limit", orgId],
    queryFn: getContactLimit,
    enabled: enabled && Boolean(orgId),
    refetchOnMount: "always"
  });
};

const TONE_TEXT = {
  ok: "text-muted-foreground",
  filling: "text-muted-foreground",
  near: "text-amber-700",
  over: "text-red-700"
} as const;

const TONE_BAR = {
  ok: "bg-primary",
  filling: "bg-primary",
  near: "bg-amber-500",
  over: "bg-red-500"
} as const;

/**
 * Under the Contacts title: "3,068 of 25,000 in your sending list ·
 * 2,400 set aside". Plain under 80%; from 80% a thin bar, amber when nearly
 * full and red when over, with Make room.
 */
export function SendingListLine({
  limit,
  canManage,
  onMakeRoom,
  onShowSetAside,
  offersStopped = 0
}: {
  limit: ContactLimit;
  canManage: boolean;
  onMakeRoom: () => void;
  /** Unset while the set-aside contacts are showing. */
  onShowSetAside?: () => void;
  /** On the list but stopped offers: they still get updates. */
  offersStopped?: number;
}) {
  const tone = sendingListTone(limit);
  const share =
    limit.limit && limit.limit > 0
      ? Math.min(100, (limit.counted / limit.limit) * 100)
      : 0;
  const linkClass =
    "cursor-pointer font-medium text-primary hover:underline focus-visible:underline focus-visible:outline-none";
  return (
    <div className="mt-1 space-y-1.5">
      <p className={cn("text-sm", TONE_TEXT[tone || "ok"])}>
        {sendingListText(limit)}
        {limit.setAside > 0 && (
          <>
            {" · "}
            {onShowSetAside ? (
              <button
                type="button"
                onClick={onShowSetAside}
                className={linkClass}
              >
                {formatCount(limit.setAside)} set aside
              </button>
            ) : (
              `${formatCount(limit.setAside)} set aside`
            )}
          </>
        )}
        {canManage && (tone === "near" || tone === "over") && (
          <>
            {" · "}
            <button type="button" onClick={onMakeRoom} className={linkClass}>
              Make room
            </button>
          </>
        )}
      </p>
      {offersStopped > 0 && (
        <p className="text-xs text-muted-foreground">
          {offersStopped === 1
            ? "1 of them gets updates only, not offers."
            : `${formatCount(offersStopped)} of them get updates only, not offers.`}
        </p>
      )}
      {tone && tone !== "ok" && (
        <div
          className="h-1 max-w-xs overflow-hidden rounded-full bg-muted"
          role="meter"
          aria-label="Sending list used"
          aria-valuemin={0}
          aria-valuemax={limit.limit || 0}
          aria-valuenow={limit.counted}
        >
          <span
            className={cn("block h-full", TONE_BAR[tone])}
            style={{ width: `${share}%` }}
          />
        </div>
      )}
    </div>
  );
}

/** Make room: set aside a ready-made list, after saying how many. */
export function MakeRoomDialog({
  open,
  onOpenChange
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const planPrompt = usePlanPrompt();
  const { isOwner } = useCurrentMembership();
  const openContactPacks = useContactPacksPicker((state) => state.open);
  const { data, isLoading, refetch } = useContactLimit();
  const limit = data?.data.contactLimit;
  const choices = useMemo(() => (limit ? makeRoomChoices(limit) : []), [limit]);
  const [picked, setPicked] = useState<ContactLimitList | "">("");
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    if (!open) return;
    setConfirming(false);
    setPicked("");
  }, [open]);
  useEffect(() => {
    if (open && !picked && choices.length) setPicked(choices[0].list);
  }, [choices, open, picked]);
  const choice = choices.find((item) => item.list === picked);

  const { mutate, isPending } = useMutation({
    mutationFn: () =>
      bulkContactAction({
        action: "set_aside",
        list: choice!.list,
        // The server works out the least active ones again itself.
        ...(choice!.list === "make_room"
          ? {}
          : { expectedCount: choice!.count })
      }),
    meta: { showToast: false },
    onSuccess: (response) => {
      toast.success(response.message);
      refreshAfterSetAside(queryClient);
      onOpenChange(false);
    },
    onError: (error) => {
      const response = (error as AxiosError<{ message?: string }>).response;
      toast.error(
        response?.data?.message || "That didn't work. Please try again."
      );
      // "The list changed since you looked…": show the new counts.
      if (response?.status === 409) {
        setConfirming(false);
        void refetch();
      }
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Make room</DialogTitle>
          <DialogDescription>{SET_ASIDE_EXPLAINER}</DialogDescription>
        </DialogHeader>

        {isLoading || !limit ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Counting your contacts…
          </p>
        ) : choices.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nothing to set aside right now. You can set aside any contact from
            its panel, or tick several in the list.
          </p>
        ) : confirming && choice ? (
          <p className="rounded-md bg-muted/40 p-3 text-sm">
            Set aside{" "}
            <span className="font-semibold">
              {formatCount(choice.count)} contact{choice.count === 1 ? "" : "s"}
            </span>
            ? They keep their chats, and you can bring them back after 15 days.
          </p>
        ) : (
          <div className="space-y-3">
            <p className="text-sm">{contactMeterLine(limit)}</p>
            <RadioGroup
              value={picked}
              onValueChange={(value) => setPicked(value as ContactLimitList)}
              className="gap-2"
            >
              {choices.map((item) => (
                <div
                  key={item.list}
                  className={cn(
                    "flex items-start gap-2.5 rounded-lg border p-3",
                    picked === item.list && "border-primary bg-primary/5"
                  )}
                >
                  <RadioGroupItem
                    id={`make-room-${item.list}`}
                    value={item.list}
                    className="mt-0.5"
                  />
                  <div className="min-w-0">
                    <Label
                      htmlFor={`make-room-${item.list}`}
                      className="cursor-pointer text-sm"
                    >
                      {item.label}
                    </Label>
                    {item.hint && (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {item.hint}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </RadioGroup>
          </div>
        )}

        {/* Or add room instead: contact packs (owners). */}
        {!confirming && isOwner && limit?.packs?.canBuy && (
          <div className="flex flex-col gap-2 rounded-lg bg-muted/40 p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
            <p className="text-muted-foreground">Or keep everyone:</p>
            <Button
              size="sm"
              variant="outline"
              className="bg-white"
              onClick={() => {
                onOpenChange(false);
                openContactPacks();
              }}
            >
              {addContactsLabel(limit.packs)}
            </Button>
          </div>
        )}

        <DialogFooter className="items-center sm:justify-between">
          <Button variant="ghost" onClick={planPrompt.open}>
            {planPrompt.label("See plans")}
          </Button>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() =>
                confirming ? setConfirming(false) : onOpenChange(false)
              }
            >
              {confirming ? "Back" : "Cancel"}
            </Button>
            {choice &&
              (confirming ? (
                <Button isLoading={isPending} onClick={() => mutate()}>
                  Set aside {formatCount(choice.count)}
                </Button>
              ) : (
                <Button onClick={() => setConfirming(true)}>Next</Button>
              ))}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
