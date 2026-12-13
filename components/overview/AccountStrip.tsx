import type { LucideIcon } from "lucide-react";
import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface AccountStat {
  label: string;
  value: string;
  detail?: string;
  icon: LucideIcon;
  href?: string;
  /** Shown on hover; explains the number. */
  tooltip?: string;
  /** 0–1: draws a usage bar under the value (amber from 80%). */
  progress?: number;
  /** Still loading: a placeholder, not a number that changes. */
  isLoading?: boolean;
}

const GRID_COLUMNS: Record<number, string> = {
  1: "lg:grid-cols-1",
  2: "lg:grid-cols-2",
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4"
};

function StatCell({ stat }: { stat: AccountStat }) {
  const Icon = stat.icon;
  const progress =
    typeof stat.progress === "number"
      ? Math.min(1, Math.max(0, stat.progress))
      : null;
  const content = (
    <>
      <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Icon className="size-3.5" />
        </span>
        <span className="truncate">{stat.label}</span>
      </p>
      {stat.isLoading ? (
        <Skeleton className="mt-2 h-7 w-20 sm:h-8" />
      ) : (
        <p className="mt-3 truncate font-heading text-2xl font-semibold tabular-nums">
          {stat.value}
        </p>
      )}
      {progress !== null && !stat.isLoading && (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className={cn(
              "h-full rounded-full",
              progress >= 0.8 ? "bg-amber-500" : "bg-primary"
            )}
            style={{ width: `${Math.max(progress * 100, progress ? 2 : 0)}%` }}
          />
        </div>
      )}
      {stat.detail && (
        <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground sm:truncate">
          {stat.detail}
        </p>
      )}
    </>
  );
  const className =
    "block min-w-0 rounded-lg border bg-white p-4 shadow-xs sm:p-5";
  return stat.href ? (
    <Link
      href={stat.href}
      title={stat.tooltip}
      className={cn(
        className,
        "transition hover:border-primary/40 hover:shadow-sm"
      )}
    >
      {content}
    </Link>
  ) : (
    <div title={stat.tooltip} className={className}>
      {content}
    </div>
  );
}

/**
 * Account figures on Overview as tiles, the same cards as Analytics:
 * contacts, AI usage, the daily limit and ad campaigns.
 */
export function AccountStrip({
  stats,
  action
}: {
  stats: AccountStat[];
  action?: { href: string; label: string };
}) {
  return (
    <section aria-label="Your account" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-muted-foreground">
          Your account
        </h2>
        {action && (
          <Link
            href={action.href}
            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            {action.label}
            <ArrowRight className="size-3.5" />
          </Link>
        )}
      </div>
      {/* Two by two on phones; an odd last tile spans the row there. */}
      <div
        className={cn(
          "grid grid-cols-2 gap-3 lg:gap-4",
          "[&>*:last-child:nth-child(odd)]:col-span-2 lg:[&>*:last-child:nth-child(odd)]:col-span-1",
          GRID_COLUMNS[stats.length] || "lg:grid-cols-4"
        )}
      >
        {stats.map((stat) => (
          <StatCell key={stat.label} stat={stat} />
        ))}
      </div>
    </section>
  );
}
