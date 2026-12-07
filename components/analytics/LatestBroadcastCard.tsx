import { ArrowRight, Megaphone, RotateCcw } from "lucide-react";
import Link from "next/link";

import type { LatestBroadcast } from "@/client-api/types/analytics.type";
import { BroadcastStatusBadge } from "@/components/shared/StatusBadges";
import { Button } from "@/components/ui/button";
import { failureReasonRows, retryText } from "@/lib/analyticsResults";
import { formatCount, formatPercent, formatWhen } from "@/lib/displayFormat";
import { isBroadcastSending } from "@/lib/statusPresentation";
import { cn } from "@/lib/utils";

function Figure({
  label,
  value,
  detail,
  emphasis = false
}: {
  label: string;
  value: string;
  detail?: string;
  emphasis?: boolean;
}) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-md px-3 py-3",
        emphasis ? "bg-primary/10" : "bg-muted/60"
      )}
    >
      <p className="text-xs text-muted-foreground sm:text-sm">{label}</p>
      <p className="mt-1 font-heading text-2xl font-semibold tabular-nums sm:text-3xl">
        {value}
      </p>
      {detail && (
        <p className="mt-0.5 text-xs text-muted-foreground">{detail}</p>
      )}
    </div>
  );
}

/**
 * The top of Analytics: how the most recent broadcast did. Percentages are
 * of the people it was sent to.
 */
export function LatestBroadcastCard({
  broadcast
}: {
  broadcast: LatestBroadcast | null;
}) {
  if (!broadcast) {
    return (
      <section className="flex flex-col gap-4 rounded-lg bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10">
            <Megaphone className="size-5 text-primary" />
          </div>
          <div>
            <h2 className="font-heading text-lg font-semibold">
              No broadcasts yet
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Send one and you&apos;ll see here who got it, read it and replied.
            </p>
          </div>
        </div>
        <Button asChild className="shrink-0">
          <Link href="/broadcasts?new=1">Create a broadcast</Link>
        </Button>
      </section>
    );
  }

  const { stats } = broadcast;
  const sent = stats.sent;
  const reasons = failureReasonRows(broadcast.failedByReason);
  const retry = retryText(broadcast.retry);
  // Older servers: the held count without a time.
  const held =
    retry ??
    (stats.deferred && stats.deferred > 0
      ? `Waiting for a retry: ${formatCount(stats.deferred)}`
      : null);
  const showReplies = typeof broadcast.replied === "number";
  const sending = isBroadcastSending(broadcast.status);
  const ranAt = broadcast.startedAt || broadcast.createdAt;

  return (
    <section className="rounded-lg bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-primary">Latest broadcast</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 className="min-w-0 font-heading text-xl font-semibold break-words">
              {broadcast.name}
            </h2>
            <BroadcastStatusBadge status={broadcast.status} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatWhen(ranAt)} · to {formatCount(stats.totalRecipients)}{" "}
            {stats.totalRecipients === 1 ? "person" : "people"}
            {broadcast.displayPhoneNumber
              ? ` · from ${broadcast.displayPhoneNumber}`
              : ""}
          </p>
        </div>
        <Button asChild variant="outline" size="sm" className="shrink-0">
          <Link href={`/broadcasts/${broadcast.id}`}>
            See report
            <ArrowRight className="size-4" />
          </Link>
        </Button>
      </div>

      <div
        className={cn(
          "mt-4 grid grid-cols-2 gap-2 sm:gap-3",
          showReplies ? "lg:grid-cols-4" : "lg:grid-cols-3"
        )}
      >
        <Figure
          label="Sent"
          value={formatCount(sent)}
          detail={`of ${formatCount(stats.totalRecipients)}`}
        />
        <Figure
          label="Delivered"
          value={formatCount(stats.delivered)}
          detail={`${formatPercent(stats.delivered, sent)} of sent`}
        />
        <Figure
          label="Read"
          value={formatCount(stats.read)}
          detail={`${formatPercent(stats.read, sent)} of sent`}
        />
        {showReplies && (
          <Figure
            label={`Replied within ${
              (broadcast.repliedWithinHours ?? 24) === 24
                ? "a day"
                : `${broadcast.repliedWithinHours} hours`
            }`}
            value={formatCount(broadcast.replied)}
            detail={`${formatPercent(broadcast.replied ?? 0, sent)} of sent`}
            emphasis
          />
        )}
      </div>

      {(stats.failed > 0 || held || (broadcast.stopped ?? 0) > 0) && (
        <div className="mt-4 space-y-2 border-t pt-4 text-sm">
          {stats.failed > 0 && (
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="font-medium text-destructive">
                Failed: {formatCount(stats.failed)}
              </span>
              {reasons.map((reason) =>
                reason.href ? (
                  <Link
                    key={reason.label}
                    href={reason.href}
                    className="text-muted-foreground underline underline-offset-2 hover:text-foreground"
                  >
                    {reason.label}: {formatCount(reason.count)}
                  </Link>
                ) : (
                  <span key={reason.label} className="text-muted-foreground">
                    {reason.label}: {formatCount(reason.count)}
                  </span>
                )
              )}
            </div>
          )}
          {held && (
            <p className="flex items-center gap-2 text-amber-800">
              <RotateCcw className="size-3.5 shrink-0" />
              {held}
            </p>
          )}
          {(broadcast.stopped ?? 0) > 0 && (
            <p className="text-muted-foreground">
              Stopped messages: {formatCount(broadcast.stopped)}
            </p>
          )}
        </div>
      )}

      {sending && (
        <p className="mt-3 text-xs text-muted-foreground">
          These numbers update every minute while it&apos;s sending.
        </p>
      )}
    </section>
  );
}
