import { Minus, TrendingDown, TrendingUp } from "lucide-react";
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

import {
  ConversationCostDailyPoint,
  ConversationCostResponse
} from "@/client-api/types/analytics.type";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import { categorical, chartInk } from "@/lib/analyticsColors";
import { describeTrend, fillDailyGaps } from "@/lib/analyticsFormat";
import { formatDayKey } from "@/lib/displayFormat";
import { cn } from "@/lib/utils";

const numberFormat = new Intl.NumberFormat("en-IN");
const EMPTY_DAILY: ConversationCostDailyPoint[] = [];

const formatDateShort = (dateKey: string) => formatDayKey(dateKey);

/** "232", or "0.2" and "6.7" below 10, so a quiet period isn't "0 / day". */
export const formatDailyAverage = (value: number) =>
  value > 0 && value < 10
    ? new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 }).format(value)
    : numberFormat.format(Math.round(value));

function DeltaBadge({
  current,
  previous
}: {
  current: number;
  previous: number;
}) {
  const described = describeTrend({ current, previous, changePercent: 0 });
  if (!described) return null;
  const Icon =
    described.direction === "up"
      ? TrendingUp
      : described.direction === "down"
        ? TrendingDown
        : Minus;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
        described.direction === "up"
          ? "bg-emerald-50 text-emerald-700"
          : described.direction === "down"
            ? "bg-red-50 text-red-700"
            : "bg-muted text-muted-foreground"
      )}
      title={described.title}
    >
      <Icon className="size-3" />
      {described.label}
    </span>
  );
}

export function SpendHeroCard({
  costs,
  days,
  source
}: {
  costs: ConversationCostResponse["data"];
  /** The chosen period (7, 30 or 90): every figure here follows it. */
  days: number;
  /** "From Meta · checked 12 min ago": these counts are Meta's. */
  source?: string | null;
}) {
  const totals = costs.totals || {
    conversationCount: 0,
    cost: 0,
    costPerConversation: 0
  };
  const previousPeriod = costs.previousPeriod || {
    conversationCount: 0,
    cost: 0,
    costPerConversation: 0
  };
  const billable = costs.billable || { conversationCount: 0, cost: 0 };
  const freeTier = costs.freeTier || { conversationCount: 0, cost: 0 };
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

  const billableShare =
    totals.conversationCount > 0
      ? Math.round(
          (billable.conversationCount / totals.conversationCount) * 100
        )
      : 0;

  // Today has one day: no daily chart, average or peak.
  const isToday = days === 1;
  // Over the whole chosen period, so nothing here is fixed to 7 or 30 days.
  const dailyAverage = days > 0 ? totals.conversationCount / days : 0;
  const peakDay = useMemo(
    () =>
      daily.reduce<ConversationCostDailyPoint | undefined>(
        (best, row) =>
          row.conversationCount > (best?.conversationCount ?? 0) ? row : best,
        undefined
      ),
    [daily]
  );

  const chartData = daily.map((row) => ({
    ...row,
    label: formatDateShort(row.date)
  }));

  return (
    <div className="rounded-lg border bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div>
          <p className="text-sm text-muted-foreground">
            Messages WhatsApp counted
          </p>
          {source && <p className="text-xs text-muted-foreground">{source}</p>}
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="font-heading text-3xl font-semibold tabular-nums sm:text-4xl">
              {numberFormat.format(totals.conversationCount)}
            </p>
            {previousPeriod.conversationCount > 0 && (
              <DeltaBadge
                current={totals.conversationCount}
                previous={previousPeriod.conversationCount}
              />
            )}
          </div>
          {previousPeriod.conversationCount > 0 && (
            <p className="mt-2 text-sm text-muted-foreground">
              {isToday ? "Yesterday" : `The ${days} days before`}:{" "}
              {numberFormat.format(previousPeriod.conversationCount)} messages
            </p>
          )}
        </div>

        <div>
          <p className="text-sm text-muted-foreground">Charged</p>
          <p className="mt-1 font-heading text-3xl font-semibold tabular-nums sm:text-4xl">
            {numberFormat.format(billable.conversationCount)}
            <span className="ml-2 text-base font-normal text-muted-foreground">
              of {numberFormat.format(totals.conversationCount)} (
              {billableShare}%)
            </span>
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Free: {numberFormat.format(freeTier.conversationCount)}
          </p>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Counted by WhatsApp for billing. Replies inside a chat are free, and not
        all of them are counted here.
      </p>

      {!isToday && (
        <>
          <div className="mt-6 h-48 sm:h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ left: 0, right: 0 }}>
                <CartesianGrid stroke={chartInk.grid} vertical={false} />
                <XAxis
                  dataKey="label"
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
                  tickFormatter={(value) => numberFormat.format(value)}
                  width={44}
                />
                <Tooltip
                  content={
                    <ChartTooltip
                      formatValue={(value) => numberFormat.format(value)}
                    />
                  }
                  cursor={{ fill: "rgba(0,0,0,0.03)" }}
                />
                <Bar
                  dataKey="conversationCount"
                  name="Daily message volume"
                  fill={categorical.brand}
                  fillOpacity={0.55}
                  radius={[2, 2, 0, 0]}
                  maxBarSize={10}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {chartData[0] ? formatDateShort(chartData[0].date) : ""}
            </span>
            <span>Daily message volume</span>
            <span>
              {chartData.length
                ? formatDateShort(chartData[chartData.length - 1].date)
                : ""}
            </span>
          </div>

          <div className="mt-5 flex flex-wrap gap-x-8 gap-y-2 border-t pt-4 text-sm">
            <span className="text-muted-foreground">
              Daily average{" "}
              <span className="font-semibold text-foreground">
                {formatDailyAverage(dailyAverage)} / day
              </span>
            </span>
            {peakDay && (
              <span className="text-muted-foreground">
                Peak day{" "}
                <span className="font-semibold text-foreground">
                  {formatDateShort(peakDay.date)} ·{" "}
                  {numberFormat.format(peakDay.conversationCount)}
                </span>
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}
