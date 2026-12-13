import Link from "next/link";

import type { DashboardAnalytics } from "@/client-api/types/analytics.type";
import { formatCount, formatPercent } from "@/lib/displayFormat";

function ResultRow({
  label,
  value,
  total,
  barClass
}: {
  label: string;
  value: number;
  total: number;
  barClass: string;
}) {
  const percent = total > 0 ? Math.min(100, (value / total) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-semibold tabular-nums">
          {formatCount(value)}
          <span className="ml-1.5 font-normal text-muted-foreground">
            {formatPercent(value, total)}
          </span>
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={`h-full rounded-full ${barClass}`}
          style={{ width: `${value > 0 ? Math.max(percent, 1.5) : 0}%` }}
        />
      </div>
    </div>
  );
}

/** Every broadcast in the period added up, as shares of the people. */
export function BroadcastResultsCard({
  performance
}: {
  performance: DashboardAnalytics["broadcastPerformance"];
}) {
  const total = performance.totalRecipients;
  return (
    <section className="rounded-lg border bg-white p-5 shadow-xs">
      <h2 className="font-heading text-lg font-semibold">
        Broadcasts in this period
      </h2>
      {total === 0 ? (
        <div className="mt-4 rounded-sm bg-muted/50 p-5 text-center text-sm text-muted-foreground">
          <p>No broadcasts in this period.</p>
          <Link
            href="/broadcasts?new=1"
            className="mt-2 inline-block font-medium text-primary hover:underline"
          >
            Create a broadcast
          </Link>
        </div>
      ) : (
        <>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Sent to {formatCount(total)} {total === 1 ? "person" : "people"} in
            all. Shares are of everyone.
          </p>
          <div className="mt-4 space-y-3.5">
            <ResultRow
              label="Sent"
              value={performance.sent}
              total={total}
              barClass="bg-slate-400"
            />
            <ResultRow
              label="Delivered"
              value={performance.delivered}
              total={total}
              barClass="bg-emerald-500"
            />
            <ResultRow
              label="Read"
              value={performance.read}
              total={total}
              barClass="bg-emerald-700"
            />
            {performance.failed > 0 && (
              <ResultRow
                label="Failed"
                value={performance.failed}
                total={total}
                barClass="bg-red-500"
              />
            )}
            {(performance.held ?? 0) > 0 && (
              <ResultRow
                label="Waiting for a retry"
                value={performance.held ?? 0}
                total={total}
                barClass="bg-amber-500"
              />
            )}
          </div>
        </>
      )}
    </section>
  );
}
