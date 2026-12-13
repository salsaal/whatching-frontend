import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";

import { AnalyticsTrend } from "@/client-api/types/analytics.type";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import { TrendChip } from "@/components/analytics/TrendChip";
import { categorical } from "@/lib/analyticsColors";

const numberFormat = new Intl.NumberFormat("en-IN");

interface VolumeRow {
  label: string;
  /** Under the value: what it's out of, e.g. "of 1,204 WhatsApp messages". */
  hint?: string;
  value: string;
  trend?: AnalyticsTrend;
  /** A rate moves in points, not as a percentage of itself. */
  trendKind?: "count" | "rate";
  /** Daily values; hovering (or tapping) a day shows it. */
  sparkline?: Array<{ date: string; value: number }>;
  /** How the hovered value reads, e.g. "92.4%". */
  formatValue?: (value: number) => string;
}

export function Sparkline({
  data,
  name,
  formatValue,
  className = "h-8 w-20"
}: {
  data: Array<{ date: string; value: number }>;
  name: string;
  formatValue?: (value: number) => string;
  className?: string;
}) {
  return (
    <div className={className}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 2, right: 0, bottom: 0, left: 0 }}
        >
          <XAxis dataKey="date" hide />
          <Tooltip
            content={<ChartTooltip formatValue={formatValue} />}
            cursor={{ stroke: categorical.brand, strokeOpacity: 0.3 }}
            // The sparkline sits at the card's right edge: open leftwards.
            allowEscapeViewBox={{ x: true, y: true }}
            reverseDirection={{ x: true, y: false }}
            wrapperStyle={{ zIndex: 20 }}
          />
          <Area
            type="monotone"
            dataKey="value"
            name={name}
            stroke={categorical.brand}
            strokeWidth={1.5}
            fill={categorical.brand}
            fillOpacity={0.15}
            isAnimationActive={false}
            activeDot={{ r: 2.5, strokeWidth: 0, fill: categorical.brand }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function VolumeSummaryCard({
  rows,
  compared
}: {
  rows: VolumeRow[];
  /** What the changes are against: "the 30 days before", "yesterday". */
  compared: string;
}) {
  return (
    <div className="rounded-lg border bg-white p-5 shadow-xs">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-heading text-lg font-semibold">Volume summary</h2>
        <span className="text-xs text-muted-foreground">vs. {compared}</span>
      </div>
      <div className="divide-y">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-3 py-3"
          >
            <div className="min-w-0">
              <p className="text-sm text-muted-foreground">{row.label}</p>
              <p className="mt-1 font-heading text-2xl font-semibold">
                {row.value}
              </p>
              {row.hint && (
                <p className="text-xs text-muted-foreground">{row.hint}</p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-3">
              {row.trend && (
                <TrendChip trend={row.trend} kind={row.trendKind} />
              )}
              {row.sparkline && row.sparkline.length > 1 && (
                <Sparkline
                  data={row.sparkline}
                  name={row.label}
                  formatValue={row.formatValue}
                />
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export { numberFormat };
