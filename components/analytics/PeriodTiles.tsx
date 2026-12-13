import { TrendChip } from "@/components/analytics/TrendChip";
import { Sparkline } from "@/components/analytics/VolumeSummaryCard";
import type { PeriodTile } from "@/lib/analyticsResults";

export type PeriodTileWithLine = PeriodTile & {
  /** Daily values for a small line under the number. */
  sparkline?: Array<{ date: string; value: number }>;
};

/**
 * The four numbers for the chosen period, first on Analytics: each with
 * its change and, where there's a daily count, a small line. 2×2 on phones.
 */
export function PeriodTiles({ tiles }: { tiles: PeriodTileWithLine[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      {tiles.map((tile) => {
        const hasLine =
          tile.sparkline && tile.sparkline.some((row) => row.value > 0);
        return (
          <div
            key={tile.label}
            className="flex min-w-0 flex-col rounded-lg border bg-white p-4 shadow-xs sm:p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground sm:text-sm">
                {tile.label}
              </p>
              <TrendChip
                trend={tile.trend}
                kind={tile.trendKind}
                className="hidden sm:inline-flex"
              />
            </div>
            <p className="mt-2 font-heading text-2xl font-semibold tabular-nums sm:text-3xl">
              {tile.value}
            </p>
            <TrendChip
              trend={tile.trend}
              kind={tile.trendKind}
              className="mt-1 w-fit sm:hidden"
            />
            {tile.detail && (
              <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                {tile.detail}
              </p>
            )}
            {hasLine && tile.sparkline && (
              <Sparkline
                data={tile.sparkline}
                name={tile.label}
                className="mt-auto h-9 w-full pt-3"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
