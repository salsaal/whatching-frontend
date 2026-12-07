import { Minus, TrendingDown, TrendingUp } from "lucide-react";

import type { AnalyticsTrend } from "@/client-api/types/analytics.type";
import { describeTrend } from "@/lib/analyticsFormat";
import { cn } from "@/lib/utils";

/** The change since the previous period: "+12%", "86 vs 5", "+4 pts". */
export function TrendChip({
  trend,
  kind,
  className
}: {
  trend?: AnalyticsTrend;
  /** A rate moves in points, not as a percentage of itself. */
  kind?: "count" | "rate";
  className?: string;
}) {
  const described = describeTrend(trend, kind);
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
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        described.direction === "up"
          ? "bg-emerald-50 text-emerald-700"
          : described.direction === "down"
            ? "bg-red-50 text-red-700"
            : "bg-muted text-muted-foreground",
        className
      )}
      title={described.title}
    >
      <Icon className="size-3" />
      {described.label}
    </span>
  );
}
