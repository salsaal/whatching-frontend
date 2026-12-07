import type { PeriodTile } from "@/lib/analyticsResults";
import { TrendChip } from "@/components/analytics/TrendChip";

/** The four numbers for the chosen period, 2×2 on phones. */
export function PeriodTiles({ tiles }: { tiles: PeriodTile[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      {tiles.map((tile) => (
        <div
          key={tile.label}
          className="min-w-0 rounded-lg bg-white p-4 shadow-xs sm:p-5"
        >
          <p className="text-xs text-muted-foreground sm:text-sm">
            {tile.label}
          </p>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-x-2 gap-y-1">
            <p className="font-heading text-2xl font-semibold tabular-nums sm:text-3xl">
              {tile.value}
            </p>
            <TrendChip
              trend={tile.trend}
              kind={tile.trendKind}
              className="mb-1"
            />
          </div>
          {tile.detail && (
            <p className="mt-1 text-xs text-muted-foreground">{tile.detail}</p>
          )}
        </div>
      ))}
    </div>
  );
}
