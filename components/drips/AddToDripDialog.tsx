import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { listDrips } from "@/client-api/functions/drips";
import type { Drip } from "@/client-api/types/drips.type";
import { DripStatusBadge } from "@/components/shared/StatusBadges";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { getDripState, isAutomaticDrip } from "@/lib/drips";
import { formatCount } from "@/lib/displayFormat";

/** Drips that can take more people now: the same ones that show Add people. */
export const canAddPeopleTo = (drip: Drip) => {
  const state = getDripState(drip);
  return (
    state === "running" ||
    state === "done" ||
    (isAutomaticDrip(drip) && state === "waiting_for_people")
  );
};

/**
 * Contacts' "Use these" → "Add to a drip": pick the drip, then its Add
 * people dialog opens with the filter already chosen.
 */
export function AddToDripDialog({
  open,
  onOpenChange,
  count,
  onPick
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  count: number;
  onPick: (drip: Drip) => void;
}) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["drips", "add-to"],
    queryFn: () => listDrips(),
    enabled: open
  });
  const drips = (data?.drips || []).filter(canAddPeopleTo);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-sm:h-dvh max-sm:max-w-none max-sm:rounded-none">
        <DialogHeader>
          <DialogTitle>Add to a drip</DialogTitle>
          <DialogDescription>
            Choose the drip for these {formatCount(count)}{" "}
            {count === 1 ? "person" : "people"}. You&apos;ll see who can join
            before anyone is added.
          </DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-12 rounded-lg" />
            <Skeleton className="h-12 rounded-lg" />
          </div>
        ) : isError ? (
          <p className="text-sm text-muted-foreground">
            The drips couldn&apos;t be loaded. Please try again.
          </p>
        ) : drips.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No drips can take people right now. Start one in{" "}
            <Link
              href="/drips"
              className="font-medium text-primary hover:underline"
            >
              Drip campaigns
            </Link>
            , then add these people.
          </p>
        ) : (
          <ul className="max-h-[50vh] space-y-1.5 overflow-y-auto">
            {drips.map((drip) => (
              <li key={drip.id}>
                <button
                  type="button"
                  onClick={() => onPick(drip)}
                  className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-lg border bg-white px-3.5 text-left text-sm transition hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {drip.name}
                  </span>
                  <DripStatusBadge drip={drip} />
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
