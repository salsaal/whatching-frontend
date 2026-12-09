import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import {
  changeWhatsAppDisplayName,
  finishWhatsAppDisplayName
} from "@/client-api/functions/organizations";
import type { WhatsAppPhoneNumber } from "@/client-api/types/organizations.type";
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
import { Label } from "@/components/ui/label";
import { DISPLAY_NAME_HELP } from "@/lib/numberHealth";

const errorText = (error: AxiosError<{ message?: string }>, fallback: string) =>
  error.response?.data?.message || fallback;

const numberLabel = (number: WhatsAppPhoneNumber) =>
  number.displayPhoneNumber || number.phoneNumberId;

/**
 * Asks WhatsApp to review a new display name for a number (owner/admin;
 * numbers not on the WhatsApp Business app). Meta's refusal comes back in
 * plain words.
 */
export function ChangeDisplayNameDialog({
  number,
  open,
  onOpenChange
}: {
  number: WhatsAppPhoneNumber | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  useEffect(() => {
    if (open) {
      setName(
        number?.name?.requested ||
          number?.name?.current ||
          number?.verifiedName ||
          ""
      );
    }
  }, [number, open]);
  const current = number?.name?.current || number?.verifiedName || "";
  const trimmed = name.trim();

  const { mutate, isPending } = useMutation({
    mutationFn: () =>
      changeWhatsAppDisplayName({
        phoneNumberRecordId: number?.id as string,
        name: trimmed
      }),
    meta: { showToast: false },
    onSuccess: async () => {
      toast.success("Sent to WhatsApp for review.");
      onOpenChange(false);
      await queryClient.invalidateQueries({
        queryKey: ["whatsapp-phone-numbers"]
      });
    },
    onError: (error: AxiosError<{ message?: string }>) =>
      toast.error(
        errorText(error, "The new name couldn't be sent. Please try again.")
      )
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change the name customers see</DialogTitle>
          <DialogDescription>
            {number ? `For ${numberLabel(number)}.` : ""}
            {current ? ` Now: “${current}”.` : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="display-name">New name</Label>
          <Input
            id="display-name"
            value={name}
            maxLength={100}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && trimmed && trimmed !== current) {
                event.preventDefault();
                mutate();
              }
            }}
          />
          <p className="text-xs text-muted-foreground">{DISPLAY_NAME_HELP}</p>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            isLoading={isPending}
            disabled={!trimmed || trimmed === current}
            onClick={() => mutate()}
          >
            Send for review
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Finishes a name WhatsApp approved: the number is registered again with
 * its 6-digit two-step verification PIN, within Meta's 14 days. The PIN
 * goes to WhatsApp once and isn't kept, here or on the server.
 */
export function FinishDisplayNameDialog({
  number,
  open,
  onOpenChange
}: {
  number: WhatsAppPhoneNumber | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [pin, setPin] = useState("");
  useEffect(() => {
    if (!open) setPin("");
  }, [open]);
  const isComplete = /^\d{6}$/.test(pin);
  const requested = number?.name?.requested;

  const { mutate, isPending } = useMutation({
    mutationFn: () =>
      finishWhatsAppDisplayName({
        phoneNumberRecordId: number?.id as string,
        pin
      }),
    meta: { showToast: false },
    onSuccess: async () => {
      setPin("");
      toast.success(
        requested
          ? `Done. Customers now see “${requested}”.`
          : "Done. Customers now see the new name."
      );
      onOpenChange(false);
      await queryClient.invalidateQueries({
        queryKey: ["whatsapp-phone-numbers"]
      });
    },
    onError: (error: AxiosError<{ message?: string }>) => {
      setPin("");
      toast.error(
        errorText(error, "That didn't work. Check the PIN and try again.")
      );
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Finish the new name</DialogTitle>
          <DialogDescription>
            {requested
              ? `WhatsApp approved “${requested}”${number ? ` for ${numberLabel(number)}` : ""}. Enter the number's PIN to start using it.`
              : "Enter the number's PIN to start using the new name."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="number-pin">
            Your number&apos;s 6-digit PIN (two-step verification)
          </Label>
          <Input
            id="number-pin"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            value={pin}
            onChange={(event) =>
              setPin(event.target.value.replace(/\D/g, "").slice(0, 6))
            }
            onKeyDown={(event) => {
              if (event.key === "Enter" && isComplete) {
                event.preventDefault();
                mutate();
              }
            }}
          />
          <p className="text-xs text-muted-foreground">
            It isn&apos;t saved anywhere.
          </p>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            isLoading={isPending}
            disabled={!isComplete}
            onClick={() => mutate()}
          >
            Finish
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
