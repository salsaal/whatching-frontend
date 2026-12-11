import type { WhatsAppPhoneNumber } from "@/client-api/types/organizations.type";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { numberTitle } from "@/components/whatsapp/numberWords";

/**
 * Before replacing a number: what stops, and what to do next. Stays open
 * until the request answers, so a failure isn't hidden behind a closed
 * dialog.
 */
export function ReplaceNumberDialog({
  number,
  isOnlyActive,
  isPending,
  onOpenChange,
  onConfirm
}: {
  number: WhatsAppPhoneNumber | null;
  /** The last active number: WhatsApp stops until the new one is in. */
  isOnlyActive: boolean;
  isPending: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog
      open={Boolean(number)}
      onOpenChange={(open) => {
        if (!isPending) onOpenChange(open);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Replace {number ? numberTitle(number) : "this number"}?
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2">
              <p>
                This number stops sending and receiving messages in Whatching.
                Broadcasts still sending from it stop too.
              </p>
              {isOnlyActive && (
                <p className="font-medium text-amber-800">
                  It&apos;s your only active number, so WhatsApp messages stop
                  until the new number is connected.
                </p>
              )}
              <p>
                Next, connect the new number with &ldquo;Add WhatsApp
                number&rdquo;. You can replace a number once every 15 days.
              </p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          {/* Not an AlertDialogAction: that closes at once, and this
              closes only once the request has answered. */}
          <Button
            variant="destructive"
            isLoading={isPending}
            onClick={onConfirm}
          >
            Replace number
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
