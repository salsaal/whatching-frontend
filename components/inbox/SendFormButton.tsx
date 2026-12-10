import { useMutation, useQuery } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { ListChecks } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { listForms, sendForm } from "@/client-api/functions/forms";
import type { WhatsAppForm } from "@/client-api/types/forms.type";
import { LockedButton } from "@/components/common/NoAccess";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { isReadyOn } from "@/lib/forms";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

export const FORM_WINDOW_CLOSED_TEXT =
  "Forms can be sent while the 24-hour window is open.";

/**
 * "Form" in the composer: sends a published form in this chat. Only shown
 * once the workspace has a published form; locked while the 24-hour window
 * is closed.
 */
export function SendFormButton({
  conversationId,
  whatsappAccountId,
  isReplyWindowClosed,
  isPaused,
  onSent
}: {
  conversationId: string;
  /** The chat's WhatsApp account, to list only forms ready on it. */
  whatsappAccountId?: string | null;
  isReplyWindowClosed: boolean;
  isPaused: boolean;
  onSent: () => Promise<unknown> | void;
}) {
  const organizationId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  const { can } = useCurrentMembership();
  const canList = can("templates:view");
  const [isOpen, setIsOpen] = useState(false);
  const [chosenId, setChosenId] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ["forms", organizationId],
    queryFn: () => listForms(),
    enabled: Boolean(organizationId) && canList,
    staleTime: 60_000
  });
  const published = (data?.data.forms || []).filter(
    (form) => form.status === "published"
  );
  const ready = published.filter((form) => isReadyOn(form, whatsappAccountId));

  // The first form that can go, each time the dialog opens.
  useEffect(() => {
    if (isOpen) setChosenId(ready[0]?.id || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const { mutate: send, isPending } = useMutation({
    mutationFn: (formId: string) => sendForm(formId, conversationId),
    meta: { showToast: false },
    onSuccess: async () => {
      toast.success("Form sent.");
      setIsOpen(false);
      await onSent();
    },
    onError: (error: AxiosError<{ message?: string }>) =>
      toast.error(error.response?.data?.message || "The form couldn't be sent.")
  });

  if (!data?.data.enabledForPlan || !published.length) return null;

  const label = (
    <>
      <ListChecks className="size-4 sm:mr-2" />
      <span className="max-sm:sr-only">Form</span>
    </>
  );

  if (isReplyWindowClosed) {
    return (
      <LockedButton
        type="button"
        variant="outline"
        className="h-10 shrink-0 rounded-full px-3"
        reason={FORM_WINDOW_CLOSED_TEXT}
        aria-label={`Send a form. ${FORM_WINDOW_CLOSED_TEXT}`}
      >
        {label}
      </LockedButton>
    );
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="h-10 shrink-0 rounded-full px-3"
        tooltip="Send a form to fill in"
        aria-label="Send a form"
        disabled={isPaused}
        onClick={() => setIsOpen(true)}
      >
        {label}
      </Button>
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Send a form</DialogTitle>
            <DialogDescription>
              They fill it in inside WhatsApp. The answers are saved on the
              contact.
            </DialogDescription>
          </DialogHeader>
          <div
            role="radiogroup"
            aria-label="Forms"
            className="max-h-80 space-y-2 overflow-y-auto"
          >
            {published.map((form) => (
              <FormChoice
                key={form.id}
                form={form}
                isReady={isReadyOn(form, whatsappAccountId)}
                isChosen={chosenId === form.id}
                onChoose={() => setChosenId(form.id)}
              />
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!chosenId}
              isLoading={isPending}
              onClick={() => chosenId && send(chosenId)}
            >
              Send form
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function FormChoice({
  form,
  isReady,
  isChosen,
  onChoose
}: {
  form: WhatsAppForm;
  isReady: boolean;
  isChosen: boolean;
  onChoose: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={isChosen}
      disabled={!isReady}
      onClick={onChoose}
      className={cn(
        "w-full rounded-lg border p-3 text-left text-sm transition",
        isChosen ? "border-primary bg-primary/5" : "hover:bg-muted",
        isReady ? "cursor-pointer" : "cursor-not-allowed opacity-60"
      )}
    >
      <span className="flex items-baseline justify-between gap-3">
        <span className="font-medium">{form.name}</span>
        <span className="shrink-0 text-xs text-muted-foreground">
          {form.buttonText || "Fill in"}
        </span>
      </span>
      <span className="mt-0.5 line-clamp-2 block text-muted-foreground">
        {isReady
          ? form.messageText
          : "Not ready on this chat's number yet. Publish it again."}
      </span>
    </button>
  );
}
