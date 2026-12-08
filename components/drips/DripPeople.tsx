import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient
} from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Search,
  ShieldAlert,
  Users
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import {
  listDripContacts,
  removeDripContact
} from "@/client-api/functions/drips";
import {
  Drip,
  DripContactRow,
  DripContactsPage,
  DripPeopleTab,
  DripStopReasonCount
} from "@/client-api/types/drips.type";
import { ConfirmDialog } from "@/components/drips/ConfirmDialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCount, formatWhen } from "@/lib/displayFormat";
import {
  DRIP_WAITING_TEXT,
  dripErrorMessage,
  dripHasGoal,
  formatDripTime,
  isAutomaticDrip,
  isGoalReason,
  JOINED_BY_LABEL,
  rejoinText,
  roundLabel,
  timeZoneWords
} from "@/lib/drips";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 50;
const ALL_REASONS = "__all__";

type TabCounts = NonNullable<DripContactsPage["counts"]>;

const PEOPLE_TABS: Array<{
  value: DripPeopleTab;
  label: string;
  count: keyof TabCounts;
  empty: string;
}> = [
  {
    value: "active",
    label: "In progress",
    count: "active",
    empty: "Nobody is in progress right now."
  },
  {
    value: "completed",
    label: "Finished",
    count: "completed",
    empty: "Nobody has finished yet."
  },
  {
    value: "goal",
    label: "Reached the goal",
    count: "goal",
    empty: "Nobody has reached the goal yet."
  },
  {
    value: "stopped_early",
    label: "Stopped early",
    count: "stoppedEarly",
    empty: "Nobody has stopped early."
  }
];

/** The same words here and in the inbox contact panel. */
export const REMOVE_FROM_DRIP_TEXT =
  "They won't get more messages from this drip, and won't join it again.";

const contactLabel = (row: DripContactRow) =>
  row.contact?.name || row.contact?.phone || "Deleted contact";

/** The people in a drip: in progress, finished, reached the goal or left early. */
export function DripPeople({
  drip,
  status,
  stopReason,
  stopReasons,
  onFilterChange
}: {
  drip: Drip;
  status: DripPeopleTab;
  stopReason: string;
  stopReasons: DripStopReasonCount[];
  onFilterChange: (status: DripPeopleTab, stopReason: string) => void;
}) {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  // Name or number, sent a moment after typing stops.
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);
  const [removeTarget, setRemoveTarget] = useState<DripContactRow | null>(null);
  const stepCount = drip.steps.length;
  const timezone = drip.sendWindow?.timezone;
  // How each person joined only matters when they can join on their own.
  const isAutomatic = isAutomaticDrip(drip);
  const canRemove = drip.status !== "archived";
  const byReason = status === "goal" || status === "stopped_early";

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["drip-contacts", drip.id, status, stopReason, q, page],
    queryFn: () =>
      listDripContacts(drip.id, {
        ...(q ? { q } : {}),
        status,
        ...(byReason && stopReason ? { stopReason } : {}),
        page,
        limit: PAGE_SIZE
      }),
    placeholderData: keepPreviousData,
    refetchInterval: drip.status === "active" ? 15_000 : false
  });
  const rows = data?.contacts || [];
  const pagination = data?.pagination;
  const counts = data?.counts;
  // The goal tab, once the drip has a goal or someone has reached one.
  const showGoalTab =
    status === "goal" ||
    dripHasGoal(drip) ||
    (counts?.goal ?? 0) > 0 ||
    stopReasons.some((reason) => reason.count > 0 && isGoalReason(reason));
  const tabs = PEOPLE_TABS.filter((tab) => tab.value !== "goal" || showGoalTab);
  const emptyText =
    PEOPLE_TABS.find((tab) => tab.value === status)?.empty ?? "Nobody here.";
  // This tab's reasons; a choice only once there are two, or one is picked.
  const tabReasons = !byReason
    ? []
    : stopReasons.filter(
        (reason) =>
          reason.count > 0 && isGoalReason(reason) === (status === "goal")
      );
  const showReasons =
    byReason && (tabReasons.length > 1 || Boolean(stopReason));

  const { mutate: remove, isPending: isRemoving } = useMutation({
    mutationFn: removeDripContact,
    meta: { showToast: false },
    onSuccess: () => {
      toast.success("Removed from this drip.");
      queryClient.invalidateQueries({ queryKey: ["drip-contacts", drip.id] });
      queryClient.invalidateQueries({ queryKey: ["drip-report", drip.id] });
      setRemoveTarget(null);
    },
    onError: (failure) =>
      toast.error(
        dripErrorMessage(failure, "They couldn't be removed. Please try again.")
      )
  });

  const changeFilter = (nextStatus: DripPeopleTab, nextReason = "") => {
    setPage(1);
    onFilterChange(nextStatus, nextReason);
  };

  const detail = (row: DripContactRow) => {
    if (row.status === "active") {
      const next =
        row.nextStep && row.nextStep <= stepCount
          ? `message ${row.nextStep}`
          : "the next message";
      const reason =
        row.waitingReasonText ||
        (row.waitingReason && !row.paused
          ? DRIP_WAITING_TEXT[row.waitingReason]
          : null);
      return (
        <>
          <span>
            {row.paused
              ? `Paused before ${next}`
              : `Next: ${next}${row.nextRunAt ? `, ${formatDripTime(row.nextRunAt, timezone)}` : ""}`}
          </span>
          {reason && (
            <span className="mt-1 block w-fit rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
              {reason}
            </span>
          )}
          {row.latestMessage?.status === "waiting" && (
            <span className="mt-1 block w-fit rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-800">
              Message {row.latestMessage.step} goes out once the drip is fixed
            </span>
          )}
        </>
      );
    }
    if (row.status === "completed") {
      return `Finished ${formatWhen(row.completedAt)}`;
    }
    return (
      <>
        <span className="block">{row.stopReasonText || "Left the drip"}</span>
        {row.stoppedAt && (
          <span className="text-[11px]">{formatWhen(row.stoppedAt)}</span>
        )}
      </>
    );
  };

  return (
    <section className="rounded-lg bg-white shadow-xs">
      <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              aria-pressed={status === tab.value}
              onClick={() => changeFilter(tab.value)}
              className={cn(
                "shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-sm font-medium transition",
                status === tab.value
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              {tab.label}
              {counts && (
                <span className="ml-1.5 tabular-nums opacity-70">
                  {formatCount(counts[tab.count])}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name or number"
              aria-label="Search people in this drip"
              className="h-9 bg-white pl-9"
            />
          </div>
          {showReasons && (
            <Select
              value={stopReason || ALL_REASONS}
              onValueChange={(value) =>
                changeFilter(status, value === ALL_REASONS ? "" : value)
              }
            >
              <SelectTrigger className="h-9 w-full bg-white sm:w-72">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_REASONS}>Every reason</SelectItem>
                {tabReasons.map((reason) => (
                  <SelectItem key={reason.reason} value={reason.reason}>
                    {reason.text || "Other reason"} ({formatCount(reason.count)}
                    )
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {isError ? (
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <ShieldAlert className="size-5 shrink-0 text-destructive" />
          <p className="flex-1 text-sm text-destructive">
            The list couldn&apos;t be loaded.
          </p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : isLoading ? (
        <div className="space-y-3 p-4">
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-12" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Users className="size-6" />
          </span>
          <p className="text-sm text-muted-foreground">
            {q ? `Nobody here matches “${q}”.` : emptyText}
          </p>
        </div>
      ) : (
        <>
          {status === "active" && timezone && (
            <p className="border-b px-4 py-2 text-xs text-muted-foreground">
              Times are {timeZoneWords(timezone)}.
            </p>
          )}
          <ul className={cn("divide-y", isFetching && "opacity-70")}>
            {rows.map((row) => (
              <li
                key={row.id}
                className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4"
              >
                <div className="min-w-0 sm:w-56">
                  <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
                    {row.contact ? (
                      <Link
                        href={`/conversations?contact=${row.contact.id}`}
                        className="truncate hover:underline"
                      >
                        {contactLabel(row)}
                      </Link>
                    ) : (
                      <span className="truncate">{contactLabel(row)}</span>
                    )}
                    {isAutomatic && row.joinedBy && (
                      <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {JOINED_BY_LABEL[row.joinedBy]}
                      </span>
                    )}
                    {row.round > 1 && (
                      <span
                        title={rejoinText(drip.rejoinAfterDays)}
                        className="shrink-0 cursor-help rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800"
                      >
                        {roundLabel(row.round)}
                      </span>
                    )}
                  </p>
                  {row.contact?.name && row.contact.phone && (
                    <p className="truncate text-xs text-muted-foreground">
                      {row.contact.phone}
                    </p>
                  )}
                </div>
                <p className="text-xs text-muted-foreground sm:w-32">
                  Got {row.stepsSent} of {stepCount}
                </p>
                <div className="min-w-0 flex-1 text-xs text-muted-foreground">
                  {detail(row)}
                </div>
                {row.status === "active" && canRemove && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 self-start sm:self-center"
                        aria-label={`More for ${contactLabel(row)}`}
                      >
                        <MoreHorizontal className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        className="text-destructive"
                        onSelect={() => setRemoveTarget(row)}
                      >
                        Remove from this drip
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {pagination && pagination.pages > 1 && (
        <div className="flex items-center justify-between gap-3 border-t px-4 py-3 text-sm">
          <span className="text-muted-foreground">
            Page {pagination.page} of {pagination.pages} ·{" "}
            {formatCount(pagination.total)} people
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
            >
              <ChevronLeft className="size-4" />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= pagination.pages}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
        title={`Remove ${removeTarget ? contactLabel(removeTarget) : "them"} from this drip?`}
        body={REMOVE_FROM_DRIP_TEXT}
        action="Remove"
        isPending={isRemoving}
        onConfirm={() =>
          removeTarget &&
          remove({ dripId: drip.id, contactRowId: removeTarget.id })
        }
      />
    </section>
  );
}
