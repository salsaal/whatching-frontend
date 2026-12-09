import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { CornerUpLeft, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import {
  createBroadcast,
  previewBroadcastAudienceCount,
  startBroadcast
} from "@/client-api/functions/broadcasts";
import type {
  Broadcast,
  BroadcastPartSend,
  BroadcastStatus
} from "@/client-api/types/broadcasts.type";
import { useOrgTimezone } from "@/components/broadcasts/BroadcastActions";
import {
  buildScheduledLocal,
  DEFAULT_SCHEDULE,
  ScheduleFields,
  scheduleProblem,
  ScheduleValue
} from "@/components/broadcasts/ScheduleFields";
import {
  ContactLimitNotice,
  useContactLimitStopped
} from "@/components/contacts/ContactLimitNotice";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { restAudienceOf, restName } from "@/lib/broadcastAudience";
import {
  isContactLimitError,
  showsContactLimitNotice
} from "@/lib/contactLimit";
import { formatCount } from "@/lib/displayFormat";
import { useWorkspacePaused } from "@/lib/workspacePause";
import { useOrganizationStore } from "@/stores/organizationStore";

const errorMessage = (error: unknown, fallback: string) =>
  (error as AxiosError<{ message?: string }>)?.response?.data?.message ||
  fallback;

/** Done sending, so the rest can follow. */
const FINISHED: BroadcastStatus[] = ["completed", "failed", "canceled"];
const STILL_SENDING: BroadcastStatus[] = [
  "processing",
  "paused_limit",
  "paused_template"
];

const people = (count: number) =>
  `${formatCount(count)} ${count === 1 ? "person" : "people"}`;

/** The part-send line's first sentence, e.g. "This went to the first 2,000 of 4,812, most recently active first." */
export const partSendText = (
  partSend: BroadcastPartSend,
  status: BroadcastStatus
) => {
  const verb = STILL_SENDING.includes(status) ? "is going" : "went";
  const of =
    typeof partSend.matched === "number"
      ? ` of ${formatCount(partSend.matched)}`
      : "";
  const order =
    partSend.order === "random"
      ? ", picked at random"
      : ", most recently active first";
  return `This ${verb} to the first ${formatCount(partSend.picked || 0)}${of}${order}.`;
};

const restStateText = (status: BroadcastStatus) =>
  status === "draft"
    ? "The rest is saved as a draft:"
    : status === "scheduled"
      ? "The rest is scheduled in"
      : "The rest went in";

const linkClass =
  "font-semibold whitespace-nowrap text-primary hover:underline focus-visible:underline focus-visible:outline-none";

/**
 * Under the report's header: "This went to the first 2,000 of 4,812, most
 * recently active first. [Send to the rest (2,812)]", then where the rest
 * went; on the rest itself, which broadcast it's the rest of.
 */
export function PartSendStrip({
  broadcast,
  partSend,
  canSendRest,
  onSendRest
}: {
  broadcast: Broadcast;
  partSend?: BroadcastPartSend | null;
  canSendRest: boolean;
  onSendRest: () => void;
}) {
  if (!partSend) return null;
  const isPart = typeof partSend.picked === "number" && partSend.picked > 0;
  const rest = partSend.restBroadcast;
  const remaining = partSend.remaining || 0;
  const isFinished = FINISHED.includes(broadcast.status);
  const showButton =
    isPart && !rest && remaining > 0 && isFinished && canSendRest;

  return (
    <>
      {isPart && (
        <div className="mt-4 flex flex-col gap-3 rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 gap-2.5">
            <Users className="mt-0.5 size-4 shrink-0 text-primary" />
            <p>
              {partSendText(partSend, broadcast.status)}
              {rest ? (
                <>
                  {" "}
                  {restStateText(rest.status)}{" "}
                  <Link href={`/broadcasts/${rest.id}`} className={linkClass}>
                    “{rest.name}” →
                  </Link>
                </>
              ) : remaining > 0 && !isFinished ? (
                " You can send to the rest when it's done."
              ) : null}
            </p>
          </div>
          {showButton && (
            <Button className="shrink-0" onClick={onSendRest}>
              Send to the rest ({formatCount(remaining)})
            </Button>
          )}
        </div>
      )}
      {partSend.restOf && (
        <div className="mt-4 flex gap-2.5 rounded-lg border bg-white p-3 text-sm">
          <CornerUpLeft className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <p>
            This is the rest of{" "}
            <Link
              href={`/broadcasts/${partSend.restOf.id}`}
              className={linkClass}
            >
              “{partSend.restOf.name}”
            </Link>
            : the people it didn&apos;t include.
          </p>
        </div>
      )}
    </>
  );
}

/**
 * "Send to the rest": the same message to everyone the first part didn't
 * include, now or later. Counted first; then a copy named "<name> (rest)"
 * is made and started.
 */
export function SendRestDialog({
  broadcast,
  open,
  onOpenChange
}: {
  broadcast: Broadcast;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const timezone = useOrgTimezone();
  const isPaused = useWorkspacePaused();
  const contactLimitStatus = useOrganizationStore(
    (state) => state.activeOrganization?.contactLimitStatus
  );
  const contactLimitStopped = useContactLimitStopped();
  const [schedule, setSchedule] = useState<ScheduleValue>(DEFAULT_SCHEDULE);
  const [error, setError] = useState("");
  const [limitRefused, setLimitRefused] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSchedule(DEFAULT_SCHEDULE);
    setError("");
    setLimitRefused(false);
  }, [open]);

  const audience = restAudienceOf(broadcast);
  const senderId = broadcast.whatsappPhoneNumberId || broadcast.phoneNumberId;
  const { data: countData, isError: isCountError } = useQuery({
    queryKey: ["broadcast-rest-count", broadcast._id],
    queryFn: () =>
      previewBroadcastAudienceCount(
        audience,
        senderId,
        broadcast.template?.templateId
      ),
    enabled: open,
    refetchOnMount: "always"
  });
  const count = countData?.data?.count;

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["broadcasts"] });
    await queryClient.invalidateQueries({ queryKey: ["broadcast-detail"] });
  };

  const { mutate: send, isPending } = useMutation({
    mutationFn: async () => {
      const routes = broadcast.template?.quickReplyRoutes || [];
      const created = await createBroadcast({
        name: restName(broadcast.name),
        templateId: broadcast.template.templateId,
        audience,
        components: broadcast.payload?.components || [],
        ...(senderId ? { phoneNumberId: senderId } : {}),
        ...(routes.length
          ? {
              quickReplyRoutes: routes.map(({ index, label, triggerKey }) => ({
                index,
                label,
                triggerKey
              }))
            }
          : {}),
        ...(typeof broadcast.retryOnRecipientEngagementLimit === "boolean"
          ? {
              retryOnRecipientEngagementLimit:
                broadcast.retryOnRecipientEngagementLimit
            }
          : {}),
        ...(typeof broadcast.retryOnMessagingLimit === "boolean"
          ? { retryOnMessagingLimit: broadcast.retryOnMessagingLimit }
          : {})
      });
      const rest = created.data.broadcast;
      try {
        await startBroadcast({
          broadcastId: rest._id,
          payload:
            schedule.mode === "schedule"
              ? { scheduledLocal: buildScheduledLocal(schedule), timezone }
              : {}
        });
      } catch (failure) {
        // Made but not started: it waits as a draft, linked from the strip.
        throw Object.assign(new Error("not-started"), {
          cause: failure,
          restName: rest.name
        });
      }
      return rest;
    },
    meta: { showToast: false },
    onSuccess: async () => {
      toast.success(
        schedule.mode === "schedule"
          ? "The rest is scheduled."
          : "Sending to the rest now."
      );
      await refresh();
      onOpenChange(false);
    },
    onError: async (failure) => {
      const notStarted = failure as Error & {
        cause?: unknown;
        restName?: string;
      };
      if (notStarted.message === "not-started") {
        const reason = errorMessage(
          notStarted.cause,
          "It couldn't be started."
        );
        setError(
          `“${notStarted.restName}” was saved as a draft. ${reason} You can start it from its page.`
        );
        setLimitRefused(isContactLimitError(notStarted.cause));
        await refresh();
        return;
      }
      setError(errorMessage(failure, "The rest couldn't be sent."));
      setLimitRefused(isContactLimitError(failure));
    }
  });

  const problem = scheduleProblem(schedule);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-sm:h-dvh max-sm:max-w-none max-sm:rounded-none">
        <DialogHeader>
          <DialogTitle>Send to the rest</DialogTitle>
          <DialogDescription className="text-foreground">
            {count === 0 ? (
              <>Nobody “{broadcast.name}” didn&apos;t include can get it now.</>
            ) : typeof count === "number" ? (
              <>
                <strong>{people(count)}</strong> “{broadcast.name}” didn&apos;t
                include {count === 1 ? "gets" : "get"} the same message.
              </>
            ) : isCountError ? (
              <>
                Everyone “{broadcast.name}” didn&apos;t include gets the same
                message.
              </>
            ) : (
              "Counting who's left…"
            )}
          </DialogDescription>
          <p className="text-xs text-muted-foreground">
            Anyone who has opted out or been set aside since is left out.
          </p>
        </DialogHeader>
        {count !== 0 && (
          <ScheduleFields
            value={schedule}
            onChange={setSchedule}
            timezone={timezone}
            disabled={isPending}
          />
        )}
        {showsContactLimitNotice(limitRefused, contactLimitStatus) && (
          <ContactLimitNotice message={limitRefused ? error : null} />
        )}
        {error && !limitRefused && (
          <p
            role="alert"
            className="rounded-md bg-destructive/10 p-3 text-sm text-destructive"
          >
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {count === 0 ? "Close" : "Cancel"}
          </Button>
          {count !== 0 && (
            <Button
              disabled={
                Boolean(problem) ||
                (count === undefined && !isCountError) ||
                isPaused ||
                contactLimitStopped
              }
              isLoading={isPending}
              onClick={() => send()}
            >
              {schedule.mode === "schedule"
                ? "Schedule"
                : typeof count === "number"
                  ? `Send to ${formatCount(count)}`
                  : "Send"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
