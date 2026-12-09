import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import {
  listContactDrips,
  removeDripContact
} from "@/client-api/functions/drips";
import { ContactDripRow } from "@/client-api/types/drips.type";
import { ConfirmDialog } from "@/components/drips/ConfirmDialog";
import { REMOVE_FROM_DRIP_TEXT } from "@/components/drips/DripPeople";
import { Separator } from "@/components/ui/separator";
import { formatWhen } from "@/lib/displayFormat";
import {
  DRIP_WAITING_TEXT,
  dripErrorMessage,
  formatDripTime
} from "@/lib/drips";

const FINISHED_SHOWN = 3;

const endedTime = (row: ContactDripRow) =>
  Date.parse(row.endedAt || row.enrolledAt || "") || 0;

/** "message 2 of 3, Thu 10 Dec 10:00", or "paused" while the drip is. */
const progressText = (row: ContactDripRow) => {
  const next = row.nextStep
    ? `message ${row.nextStep} of ${row.drip.steps}`
    : "next message";
  if (row.paused || row.drip.status === "paused") return `${next}, paused`;
  if (!row.nextRunAt) return next;
  // In the drip's sending-hours zone; very old drips have none.
  return `${next}, ${
    row.drip.timezone
      ? formatDripTime(row.nextRunAt, row.drip.timezone)
      : formatWhen(row.nextRunAt)
  }`;
};

/** "left early: replied on WhatsApp" with no stray colon or full stop. */
const stoppedText = (row: ContactDripRow) => {
  const reason = (row.stopReasonText || "").trim().replace(/\.$/, "");
  return reason
    ? `stopped early (${reason.charAt(0).toLowerCase()}${reason.slice(1)})`
    : "stopped early";
};

/**
 * The inbox contact panel's "Drips": the drips they're in now (with
 * Remove), then the last few they finished or left. Hidden when there are
 * none.
 */
export function ContactDrips({
  subscriberId,
  bare = false
}: {
  subscriberId: string;
  /** Just the list, inside a section that has its own heading. */
  bare?: boolean;
}) {
  const queryClient = useQueryClient();
  const [removeTarget, setRemoveTarget] = useState<ContactDripRow | null>(null);
  const { data } = useQuery({
    queryKey: ["contact-drips", subscriberId],
    queryFn: () => listContactDrips(subscriberId)
  });
  const rows = data || [];
  const inProgress = rows.filter((row) => row.status === "active");
  const ended = rows
    .filter((row) => row.status !== "active")
    .sort((a, b) => endedTime(b) - endedTime(a))
    .slice(0, FINISHED_SHOWN);

  const { mutate: remove, isPending } = useMutation({
    mutationFn: (row: ContactDripRow) =>
      removeDripContact({ dripId: row.drip.id, contactRowId: row.id }),
    meta: { showToast: false },
    onSuccess: (_, row) => {
      toast.success(`Removed from “${row.drip.name}”.`);
      queryClient.invalidateQueries({
        queryKey: ["contact-drips", subscriberId]
      });
      queryClient.invalidateQueries({
        queryKey: ["drip-contacts", row.drip.id]
      });
      queryClient.invalidateQueries({ queryKey: ["drip-report", row.drip.id] });
      setRemoveTarget(null);
    },
    onError: (failure) =>
      toast.error(
        dripErrorMessage(failure, "They couldn't be removed. Please try again.")
      )
  });

  if (!inProgress.length && !ended.length) return null;

  const dripLink = (row: ContactDripRow) => (
    <Link
      href={`/drips/${row.drip.id}`}
      className="font-medium text-foreground hover:underline"
    >
      {row.drip.name}
    </Link>
  );

  return (
    <>
      {!bare && <Separator className="my-4" />}
      <div>
        {!bare && <p className="mb-2 text-sm font-semibold">Drips</p>}
        <ul className="space-y-1.5 text-sm">
          {inProgress.map((row) => (
            <li key={row.id} className="flex items-start justify-between gap-3">
              <span className="min-w-0 text-muted-foreground">
                {dripLink(row)} · {progressText(row)}
                {!row.paused &&
                  (row.waitingReasonText ||
                    (row.waitingReason &&
                      DRIP_WAITING_TEXT[row.waitingReason])) && (
                    <span className="block text-xs">
                      {row.waitingReasonText ||
                        (row.waitingReason &&
                          DRIP_WAITING_TEXT[row.waitingReason])}
                    </span>
                  )}
              </span>
              <button
                type="button"
                className="shrink-0 cursor-pointer text-xs font-medium text-muted-foreground hover:text-destructive hover:underline"
                onClick={() => setRemoveTarget(row)}
              >
                Remove
              </button>
            </li>
          ))}
          {ended.map((row) => (
            <li key={row.id} className="text-muted-foreground">
              {dripLink(row)} ·{" "}
              {row.status === "completed" ? "finished" : stoppedText(row)}
            </li>
          ))}
        </ul>
      </div>
      <ConfirmDialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
        title={`Remove from “${removeTarget?.drip.name || "this drip"}”?`}
        body={REMOVE_FROM_DRIP_TEXT}
        action="Remove"
        isPending={isPending}
        onConfirm={() => removeTarget && remove(removeTarget)}
      />
    </>
  );
}
