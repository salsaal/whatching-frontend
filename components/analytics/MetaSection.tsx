import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

import type {
  ConversationCostDailyPoint,
  ConversationCostResponse
} from "@/client-api/types/analytics.type";
import { CategorySpendCard } from "@/components/analytics/CategorySpendCard";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import { FreeRepliesCard } from "@/components/analytics/FreeRepliesCard";
import { TrendChip } from "@/components/analytics/TrendChip";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { categorical, chartInk } from "@/lib/analyticsColors";
import { fillDailyGaps } from "@/lib/analyticsFormat";
import { formatCount, formatDayKey, formatRelative } from "@/lib/displayFormat";

type Costs = ConversationCostResponse["data"];

const EMPTY_DAILY: ConversationCostDailyPoint[] = [];

/** "Checked 12 min ago", or the newest day Meta has figures for. */
export const metaCheckedText = (
  costs: Pick<Costs, "lastCheckedAt" | "lastSyncedDate"> | undefined,
  now: Date = new Date()
) => {
  if (costs?.lastCheckedAt) {
    const relative = formatRelative(costs.lastCheckedAt, now);
    return `Checked ${relative === "Just now" ? "just now" : relative}`;
  }
  if (costs?.lastSyncedDate) {
    return `Figures up to ${formatDayKey(costs.lastSyncedDate.slice(0, 10))}`;
  }
  return null;
};

/** Meta's own count of messages in the period, charged or free. */
export function MetaMessagesCard({ costs }: { costs: Costs }) {
  const totals = costs.totals?.conversationCount || 0;
  const previous = costs.previousPeriod?.conversationCount || 0;
  const charged = costs.billable?.conversationCount || 0;
  const free = costs.freeTier?.conversationCount || 0;
  const rawDaily = costs.daily || EMPTY_DAILY;
  // Meta only reports days that had messages; quiet days are zeros.
  const daily = useMemo(
    () =>
      fillDailyGaps(rawDaily, costs.range?.start, costs.range?.end, (date) => ({
        date,
        conversationCount: 0,
        cost: 0
      })),
    [rawDaily, costs.range?.start, costs.range?.end]
  );

  return (
    <div className="min-w-0 rounded-lg bg-white p-5 shadow-xs">
      <p className="text-sm text-muted-foreground">Messages Meta counted</p>
      <div className="mt-1 flex flex-wrap items-center gap-3">
        <p className="font-heading text-3xl font-semibold tabular-nums sm:text-4xl">
          {formatCount(totals)}
        </p>
        {previous > 0 && (
          <TrendChip trend={{ current: totals, previous, changePercent: 0 }} />
        )}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {formatCount(charged)} charged · {formatCount(free)} free
      </p>

      <div className="mt-5 h-48 sm:h-60">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={daily} margin={{ left: 0, right: 0 }}>
            <CartesianGrid stroke={chartInk.grid} vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={(value: string) => formatDayKey(value)}
              tick={{ fontSize: 11, fill: chartInk.axis }}
              axisLine={{ stroke: chartInk.grid }}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={40}
            />
            <YAxis
              tick={{ fontSize: 12, fill: chartInk.axis }}
              axisLine={false}
              tickLine={false}
              allowDecimals={false}
              tickFormatter={(value) => formatCount(value)}
              width={44}
            />
            <Tooltip
              content={<ChartTooltip />}
              cursor={{ fill: "rgba(0,0,0,0.03)" }}
            />
            <Bar
              dataKey="conversationCount"
              name="Messages"
              fill={categorical.brand}
              fillOpacity={0.55}
              radius={[2, 2, 0, 0]}
              maxBarSize={14}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/**
 * Owners and admins: Meta's count and which messages it charges for, the
 * free replies, and when we last asked Meta. Meta's figures come in hourly,
 * so they can trail our own numbers above.
 */
export function MetaSection({
  costs,
  isLoading,
  isError,
  onRetry
}: {
  costs: Costs | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  const checked = metaCheckedText(costs);

  let body;
  if (isError && !costs) {
    body = (
      <div className="flex flex-col gap-3 rounded-lg bg-white p-5 text-sm shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <p className="text-muted-foreground">
          Meta&apos;s numbers couldn&apos;t be loaded. Your own numbers above
          are fine.
        </p>
        <Button size="sm" variant="outline" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  } else if (isLoading || !costs) {
    body = (
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Skeleton className="h-80 rounded-lg" />
        <Skeleton className="h-80 rounded-lg" />
      </div>
    );
  } else if (!costs.lastSyncedDate) {
    body = (
      <p className="rounded-lg bg-white p-5 text-sm text-muted-foreground shadow-xs">
        {costs.lastCheckedAt
          ? "Meta hasn't counted any messages from your numbers yet."
          : "Meta's numbers usually arrive within the hour. Check back soon."}
      </p>
    );
  } else {
    body = (
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <MetaMessagesCard costs={costs} />
        <CategorySpendCard breakdown={costs.breakdown || []} />
      </div>
    );
  }

  return (
    <section aria-labelledby="from-meta" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t pt-6">
        <div>
          <h2 id="from-meta" className="font-heading text-xl font-semibold">
            From Meta
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Meta&apos;s own count of your messages, and which ones it charges
            for. Updated every hour, so it can trail the numbers above.
          </p>
        </div>
        {checked && (
          <span className="text-xs text-muted-foreground">{checked}</span>
        )}
      </div>
      {body}
      <FreeRepliesCard />
    </section>
  );
}
