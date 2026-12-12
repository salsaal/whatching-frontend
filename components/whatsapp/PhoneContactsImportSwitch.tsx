import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { useState } from "react";
import { toast } from "sonner";

import { setPhoneContactsImport } from "@/client-api/functions/organizations";
import { WhatsAppPhoneNumber } from "@/client-api/types/organizations.type";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { Switch } from "@/components/ui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@/components/ui/tooltip";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { describePermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import {
  PHONE_CONTACTS_IMPORT_HELP,
  PHONE_CONTACTS_IMPORT_LABEL,
  PHONE_CONTACTS_STOP_TEXT,
  PHONE_CONTACTS_STOP_TITLE,
  isPhoneContactsImportOff
} from "@/lib/phoneContactsImport";

// The backend asks for both: it changes the number and which contacts come in.
const NEEDED_PERMISSIONS = ["whatsapp_numbers:manage", "contacts:manage"];

/**
 * On a number linked to the WhatsApp Business app: whether contacts saved on
 * the phone keep coming into Whatching. Turning off asks first.
 */
export function PhoneContactsImportSwitch({
  number,
  className
}: {
  number: WhatsAppPhoneNumber;
  className?: string;
}) {
  const queryClient = useQueryClient();
  const { can, isLoading, permissionSchema } = useCurrentMembership();
  const missing = isLoading
    ? []
    : NEEDED_PERMISSIONS.filter((permission) => !can(permission));
  const lockedReason = missing.length
    ? `You need ${missing
        .map((permission) => describePermission(permission, permissionSchema))
        .join(" and ")} access`
    : null;
  const [isConfirmingOff, setIsConfirmingOff] = useState(false);
  const isOn = !isPhoneContactsImportOff(number);

  const { mutate, isPending } = useMutation({
    mutationFn: (enabled: boolean) =>
      setPhoneContactsImport({ phoneNumberRecordId: number.id, enabled }),
    meta: { showToast: false },
    onSuccess: async (_response, enabled) => {
      toast.success(
        enabled
          ? "Phone contacts will be imported again."
          : "Phone contacts are no longer imported."
      );
      // The numbers list here and the Contacts page's copy.
      await queryClient.invalidateQueries({
        queryKey: ["whatsapp-phone-numbers"]
      });
    },
    onError: (error: AxiosError<{ message?: string }>) =>
      toast.error(
        error.response?.data?.message || "That didn't work. Please try again."
      )
  });

  const labelId = `phone-contacts-import-${number.id}`;
  const control = (
    <Switch
      checked={isOn}
      disabled={isLoading || Boolean(lockedReason) || isPending}
      aria-labelledby={labelId}
      onCheckedChange={(checked) => {
        if (checked) mutate(true);
        else setIsConfirmingOff(true);
      }}
    />
  );

  return (
    <div
      className={cn(
        "mt-3 flex items-start justify-between gap-3 rounded-md border bg-white px-3 py-2.5",
        className
      )}
    >
      <div className="min-w-0">
        <p id={labelId} className="text-sm font-medium">
          {PHONE_CONTACTS_IMPORT_LABEL}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {PHONE_CONTACTS_IMPORT_HELP}
        </p>
      </div>
      {lockedReason ? (
        // A disabled switch gets no hover, so the wrapper carries the reason.
        <Tooltip>
          <TooltipTrigger asChild>
            <span tabIndex={0} className="inline-flex shrink-0 pt-0.5">
              {control}
            </span>
          </TooltipTrigger>
          <TooltipContent>{lockedReason}</TooltipContent>
        </Tooltip>
      ) : (
        <span className="inline-flex shrink-0 pt-0.5">{control}</span>
      )}

      <AlertDialog open={isConfirmingOff} onOpenChange={setIsConfirmingOff}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{PHONE_CONTACTS_STOP_TITLE}</AlertDialogTitle>
            <AlertDialogDescription>
              {PHONE_CONTACTS_STOP_TEXT}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => mutate(false)}
            >
              Stop importing
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
