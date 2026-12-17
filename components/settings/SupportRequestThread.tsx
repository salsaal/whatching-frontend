import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { Send } from "lucide-react";
import { FormEvent, useState } from "react";

import { replyToSupportRequest } from "@/client-api/functions/organizations";
import type { SupportRequest } from "@/client-api/types/organizations.type";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/displayFormat";
import { cn } from "@/lib/utils";

const MAX_REPLY = 5000;

/** "No replies yet" or "2 replies", under each request. */
export const supportRepliesLine = (request: SupportRequest) => {
  const count = (request.replies || []).length;
  return count ? `${count} repl${count === 1 ? "y" : "ies"}` : "No replies yet";
};

/** One message in the thread: theirs on the left, ours on the right. */
function Bubble({
  fromSupport,
  name,
  at,
  text
}: {
  fromSupport: boolean;
  name: string;
  at: string;
  text: string;
}) {
  return (
    <div className={cn("flex", fromSupport ? "justify-start" : "justify-end")}>
      <div
        className={cn(
          "max-w-[85%] rounded-lg px-3 py-2 text-sm",
          fromSupport ? "bg-muted" : "bg-primary/10"
        )}
      >
        <p className="text-xs font-medium text-muted-foreground">
          {name} · {formatDateTime(at)}
        </p>
        <p className="mt-1 whitespace-pre-line break-words">{text}</p>
      </div>
    </div>
  );
}

/**
 * A help request with Whatching support's replies, and a box to write
 * back. Writing back on a resolved request opens it again.
 */
export function SupportRequestThread({
  request,
  onOpenChange
}: {
  request: SupportRequest | null;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const { mutate: send, isPending } = useMutation({
    mutationFn: replyToSupportRequest,
    meta: { showToast: false },
    onSuccess: async () => {
      setReply("");
      setError("");
      await queryClient.invalidateQueries({ queryKey: ["support-requests"] });
    },
    onError: (failure: AxiosError<{ message?: string }>) =>
      setError(
        failure.response?.data?.message || "Your reply wasn't sent. Try again."
      )
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const message = reply.trim();
    if (!request || !message || isPending) return;
    send({ supportRequestId: request._id, message });
  };

  const isArchived = request?.status === "archived";

  return (
    <Dialog
      open={Boolean(request)}
      onOpenChange={(open) => {
        if (!open) {
          setReply("");
          setError("");
        }
        onOpenChange(open);
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="break-words pr-6">
            {request?.subject}
          </DialogTitle>
          <DialogDescription>
            {request?.status === "resolved"
              ? "Resolved. Write back if you still need help."
              : "Our team replies here, and by email."}
          </DialogDescription>
        </DialogHeader>
        {request && (
          <div className="space-y-3">
            <Bubble
              fromSupport={false}
              name="You"
              at={request.createdAt}
              text={request.message}
            />
            {(request.replies || []).map((item, index) => (
              <Bubble
                key={`${item.createdAt}-${index}`}
                fromSupport={item.from === "support"}
                name={
                  item.from === "support"
                    ? "Whatching support"
                    : item.authorName || "You"
                }
                at={item.createdAt}
                text={item.message}
              />
            ))}
          </div>
        )}
        {!isArchived && (
          <form className="space-y-2" onSubmit={submit}>
            <Textarea
              value={reply}
              maxLength={MAX_REPLY}
              placeholder="Write a reply"
              aria-label="Your reply"
              onChange={(event) => setReply(event.target.value)}
            />
            {error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}
            <div className="flex justify-end">
              <Button type="submit" disabled={!reply.trim() || isPending}>
                <Send className="size-4" />
                {isPending ? "Sending…" : "Send reply"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
