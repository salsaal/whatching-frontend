import Link from "next/link";

import type { RecentBroadcast } from "@/client-api/types/analytics.type";
import { BroadcastStatusBadge } from "@/components/shared/StatusBadges";
import { formatCount, formatPercent, formatWhen } from "@/lib/displayFormat";
import { cn } from "@/lib/utils";

const ranAt = (broadcast: RecentBroadcast) =>
  broadcast.startedAt ? formatWhen(broadcast.startedAt) : "Not sent yet";

/**
 * The five most recent broadcasts, whatever the period. A table on wide
 * screens, cards on phones; each opens its report.
 */
export function LatestBroadcastsList({
  broadcasts
}: {
  broadcasts: RecentBroadcast[];
}) {
  return (
    <section className="rounded-lg bg-white p-5 shadow-xs">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-heading text-lg font-semibold">
          Latest broadcasts
        </h2>
        <Link
          href="/broadcasts"
          className="text-sm font-medium text-primary hover:underline"
        >
          All broadcasts
        </Link>
      </div>
      <p className="mt-0.5 text-sm text-muted-foreground">
        Your 5 most recent, whatever the period.
      </p>

      {broadcasts.length === 0 ? (
        <div className="mt-4 rounded-sm bg-muted/50 p-5 text-center text-sm text-muted-foreground">
          No broadcasts yet.
        </div>
      ) : (
        <>
          <ul className="mt-3 divide-y md:hidden">
            {broadcasts.map((broadcast) => (
              <li key={broadcast.id} className="py-3">
                <Link
                  href={`/broadcasts/${broadcast.id}`}
                  className="block space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 font-medium break-words">
                      {broadcast.name}
                    </span>
                    <BroadcastStatusBadge status={broadcast.status} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {ranAt(broadcast)}
                  </p>
                  <p className="text-sm tabular-nums">
                    {formatCount(broadcast.stats.sent)} sent ·{" "}
                    {formatCount(broadcast.stats.read)} read (
                    {formatPercent(broadcast.stats.read, broadcast.stats.sent)})
                    {broadcast.stats.failed > 0 && (
                      <span className="text-destructive">
                        {" "}
                        · {formatCount(broadcast.stats.failed)} failed
                      </span>
                    )}
                  </p>
                </Link>
              </li>
            ))}
          </ul>

          <div className="mt-3 hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="py-2.5 pr-3 font-medium">Broadcast</th>
                  <th className="py-2.5 pr-3 font-medium">Status</th>
                  <th className="py-2.5 pr-3 text-right font-medium">Sent</th>
                  <th className="py-2.5 pr-3 text-right font-medium">
                    Delivered
                  </th>
                  <th className="py-2.5 pr-3 text-right font-medium">Read</th>
                  <th className="py-2.5 text-right font-medium">Failed</th>
                </tr>
              </thead>
              <tbody>
                {broadcasts.map((broadcast) => (
                  <tr key={broadcast.id} className="border-t">
                    <td className="max-w-64 py-3 pr-3">
                      <Link
                        href={`/broadcasts/${broadcast.id}`}
                        className="font-medium break-words hover:underline"
                      >
                        {broadcast.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {ranAt(broadcast)}
                      </p>
                    </td>
                    <td className="py-3 pr-3">
                      <BroadcastStatusBadge status={broadcast.status} />
                    </td>
                    <td className="py-3 pr-3 text-right tabular-nums">
                      {formatCount(broadcast.stats.sent)}
                    </td>
                    <td className="py-3 pr-3 text-right tabular-nums">
                      {formatCount(broadcast.stats.delivered)}
                    </td>
                    <td className="py-3 pr-3 text-right tabular-nums">
                      {formatCount(broadcast.stats.read)}
                      <span className="ml-1 text-xs text-muted-foreground">
                        {formatPercent(
                          broadcast.stats.read,
                          broadcast.stats.sent
                        )}
                      </span>
                    </td>
                    <td
                      className={cn(
                        "py-3 text-right tabular-nums",
                        broadcast.stats.failed > 0
                          ? "text-destructive"
                          : "text-muted-foreground"
                      )}
                    >
                      {formatCount(broadcast.stats.failed)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
