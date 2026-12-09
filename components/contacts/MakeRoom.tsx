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
import { usePlanPrompt } from "@/hooks/usePlanPrompt";
import {
  contactMeterLine,
  contactMeterTone,
  makeRoomChoices,
  SET_ASIDE_EXPLAINER
} from "@/lib/contactLimit";
import { formatCount } from "@/lib/displayFormat";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

/** The Contacts meter's numbers, shared by the meter and Make room. */
export const useContactLimit = () => {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  return useQuery({
    queryKey: ["contact-limit", orgId],
    queryFn: getContactLimit,
    enabled: Boolean(orgId),
    refetchOnMount: "always"
  });
};

const TONE_BAR = {
  ok: "bg-primary",
  near: "bg-amber-500",
  over: "bg-red-500"
} as const;

/** "10,240 of 10,000 in your sending list · 2,400 set aside", with a bar. */
export function ContactLimitMeter({
  limit,
  canManage,
  onMakeRoom
}: {
  limit: ContactLimit;
  canManage: boolean;
  onMakeRoom: () => void;
}) {
  const planPrompt = usePlanPrompt();
  const tone = contactMeterTone(limit);
  const share =
    limit.limit && limit.limit > 0
      ? Math.min(100, (limit.counted / limit.limit) * 100)
      : 0;
  return (
    <section
      aria-label="Contact limit"
      className={cn(
        "space-y-2 rounded-lg bg-white p-4 shadow-xs",
        tone === "over" && "ring-1 ring-red-200"
      )}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm font-medium">{contactMeterLine(limit)}</p>
        <div className="flex gap-2">
          {/* Only when it's nearly full or over; the banner says why. */}
          {canManage && (tone === "near" || tone === "over") && (
            <Button
              size="sm"
              variant={tone === "over" ? "default" : "outline"}
              onClick={onMakeRoom}
            >
              Make room
            </Button>
          )}
          {tone && tone !== "ok" && (
            <Button size="sm" variant="ghost" onClick={planPrompt.open}>
              {planPrompt.label("See plans")}
            </Button>
          )}
        </div>
      </div>
      {tone && (
        <div
          className="h-1.5 overflow-hidden rounded-full bg-muted"
          role="meter"
          aria-label="Contacts used"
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
    </section>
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
