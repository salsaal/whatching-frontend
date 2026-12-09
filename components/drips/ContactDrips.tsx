import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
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
import { CardRow } from "@/components/contacts/ContactCard";
import { formatWhen } from "@/lib/displayFormat";
import {
  DRIP_WAITING_TEXT,
  dripErrorMessage,
  formatDripTime
} from "@/lib/drips";
import { cn } from "@/lib/utils";

const ENDED_SHOWN = 10;

const endedTime = (row: ContactDripRow) =>
  Date.parse(row.endedAt || row.enrolledAt || "") || 0;

/** "Message 2 of 3 · Thu 10 Dec 10:00", or "… · Paused" while it is. */
export const dripProgressText = (row: ContactDripRow) => {
  const next = row.nextStep
    ? `Message ${row.nextStep} of ${row.drip.steps}`
    : "Next message";
  if (row.paused || row.drip.status === "paused") return `${next} · Paused`;
  if (!row.nextRunAt) return next;
  // In the drip's sending-hours zone; very old drips have none.
  return `${next} · ${
    row.drip.timezone
      ? formatDripTime(row.nextRunAt, row.drip.timezone)
      : formatWhen(row.nextRunAt)
  }`;
};

const shortDay = (value?: string | null) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString("en-IN", { day: "numeric", month: "short" })
    : "";
};

/**
 * How an ended drip ended, short: "Finished · 20 Nov", "Goal reached ·
 * 1 Dec", "Stopped · 3 Dec". The full reason goes on hover.
 */
export const dripEndedText = (
  row: Pick<ContactDripRow, "status" | "stopReasonText" | "endedAt">
) => {
  const how =
    row.status === "completed"
      ? "Finished"
      : /goal/i.test(row.stopReasonText || "")
        ? "Goal reached"
        : "Stopped";
  const day = shortDay(row.endedAt);
  return day ? `${how} · ${day}` : how;
};

/**
 * The drips a contact is in, as rows of a contact panel's "Broadcasts and
 * drips" card: each one in progress (with Remove), then the ones that
 * ended folded into "3 earlier drips". Nothing when there are none.
 */
export function ContactDrips({ subscriberId }: { subscriberId: string }) {
  const queryClient = useQueryClient();
  const [removeTarget, setRemoveTarget] = useState<ContactDripRow | null>(null);
  const [showEnded, setShowEnded] = useState(false);
  const { data } = useQuery({
    queryKey: ["contact-drips", subscriberId],
    queryFn: () => listContactDrips(subscriberId)
  });
  const rows = data || [];
  const inProgress = rows.filter((row) => row.status === "active");
  const allEnded = rows
    .filter((row) => row.status !== "active")
    .sort((a, b) => endedTime(b) - endedTime(a));
  const ended = allEnded.slice(0, ENDED_SHOWN);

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

  return (
    <>
      {inProgress.map((row) => {
        const waiting =
          !row.paused &&
          (row.waitingReasonText ||
            (row.waitingReason && DRIP_WAITING_TEXT[row.waitingReason]));
        return (
          <CardRow
            key={row.id}
            className="flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <Link
                href={`/drips/${row.drip.id}`}
                className="block truncate text-sm font-medium hover:underline"
              >
                {row.drip.name}
              </Link>
              <p className="text-xs text-muted-foreground">
                {dripProgressText(row)}
              </p>
              {waiting && (
                <p className="text-xs text-muted-foreground">{waiting}</p>
              )}
            </div>
            <button
              type="button"
              className="h-7 shrink-0 cursor-pointer rounded-md px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-destructive"
              onClick={() => setRemoveTarget(row)}
            >
              Remove
            </button>
          </CardRow>
        );
      })}
      {ended.length > 0 && (
        <div className="border-t border-border/70">
          <button
            type="button"
            aria-expanded={showEnded}
            onClick={() => setShowEnded((value) => !value)}
            className="flex w-full cursor-pointer items-center justify-between py-3 text-left text-sm text-muted-foreground hover:text-foreground"
          >
            {allEnded.length === 1
              ? "1 earlier drip"
              : `${allEnded.length} earlier drips`}
            <ChevronDown
              aria-hidden
              className={cn("size-4 transition", showEnded && "rotate-180")}
            />
          </button>
          {showEnded && (
            <ul className="pb-2">
              {ended.map((row) => (
                <li
                  key={row.id}
                  title={row.stopReasonText || undefined}
                  className="flex justify-between gap-3 py-1.5 text-[13px]"
                >
                  <Link
                    href={`/drips/${row.drip.id}`}
                    className="truncate hover:underline"
                  >
                    {row.drip.name}
                  </Link>
                  <span className="shrink-0 text-muted-foreground">
                    {dripEndedText(row)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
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
