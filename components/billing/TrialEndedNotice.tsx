import { useRouter } from "next/router";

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

/** Said when the backend sends no message of its own. */
export const TRIAL_ENDED_FALLBACK =
  "This WhatsApp number already had a free trial in another workspace. Choose a plan to keep using it here.";

/**
 * After connecting a number that already had a free trial in another
 * workspace: this workspace's free time has ended. Shown as the backend
 * words it, with "Choose a plan" to Billing.
 */
export function TrialEndedNotice({
  message,
  onClose
}: {
  /** null: closed. */
  message: string | null;
  onClose: () => void;
}) {
  const router = useRouter();
  return (
    <AlertDialog
      open={message !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Your free trial has ended</AlertDialogTitle>
          <AlertDialogDescription>
            {message || TRIAL_ENDED_FALLBACK}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Later</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              onClose();
              void router.push("/settings/billing");
            }}
          >
            Choose a plan
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
