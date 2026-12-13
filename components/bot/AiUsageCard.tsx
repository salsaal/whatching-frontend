import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Coins } from "lucide-react";
import { useEffect, useState } from "react";

import { getAiTokenUsage } from "@/client-api/functions/organizations";
import { AiUsageTopUp } from "@/components/settings/AiUsageTopUp";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@/components/ui/tooltip";
import { cn, formatTokenCount } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

const exactFormat = new Intl.NumberFormat("en-IN");

function Tokens({ value, className }: { value: number; className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className={cn("cursor-default", className)}>
          {formatTokenCount(value)}
        </span>
      </TooltipTrigger>
      <TooltipContent>{exactFormat.format(value)} tokens</TooltipContent>
    </Tooltip>
  );
}

const daysUntil = (date: string | null) => {
  if (!date) return null;
  const ms = new Date(date).getTime() - Date.now();
  if (!Number.isFinite(ms)) return null;
  return Math.max(0, Math.ceil(ms / 86_400_000));
};

const formatPercent = (value: number) =>
  value > 0 && value < 10 ? value.toFixed(1) : String(Math.round(value));

// Owner-only (the caller gates it): tokens left on one line. The bar only
// shows once most of the plan is used; the top-ups open on "Buy more".
export function AiUsageCard() {
  const activeOrganization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  // Overview and Billing link to #usage to buy more: open the list then.
  const [isBuying, setIsBuying] = useState(false);
  useEffect(() => {
    if (window.location.hash === "#usage") setIsBuying(true);
  }, []);

  const hasTokenPlan =
    Boolean(activeOrganization) &&
    activeOrganization?.planTier !== "none" &&
    activeOrganization?.subscriptionStatus !== "trialing";

  const { data, isLoading } = useQuery({
    queryKey: ["ai-token-usage", activeOrganization?._id],
    queryFn: getAiTokenUsage,
    enabled: hasTokenPlan,
    refetchOnMount: "always"
  });

  const usage = data?.data.usage;
  const includedLimit = data?.data.includedLimit || 0;
  const usedPercent = includedLimit
    ? Math.min(100, ((usage?.used || 0) / includedLimit) * 100)
    : 0;
  const resetsIn = daysUntil(usage?.cycleResetsAt ?? null);
  const isLow = Boolean(usage) && (usage!.remaining <= 0 || usedPercent >= 80);

  return (
    <section
      id="usage"
      className="scroll-mt-24 rounded-lg bg-white p-5 shadow-xs"
    >
      {!hasTokenPlan ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Coins className="size-4 shrink-0" />
          AI tokens come with active Basic or Pro plans.
        </p>
      ) : isLoading || !usage ? (
        <Skeleton className="h-10" />
      ) : (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Coins className="size-4" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold">AI tokens</h2>
              <p className="text-sm text-muted-foreground">
                <Tokens
                  value={usage.remaining}
                  className="font-medium text-foreground"
                />{" "}
                left
                {usage.topUpRemaining > 0 && (
                  <> ({formatTokenCount(usage.topUpRemaining)} from top-ups)</>
                )}
                {resetsIn !== null &&
                  ` · Plan tokens reset ${
                    resetsIn === 0
                      ? "today"
                      : `in ${resetsIn} day${resetsIn === 1 ? "" : "s"}`
                  }`}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant={isBuying ? "default" : "outline"}
              className="h-8 shrink-0"
              aria-expanded={isBuying}
              onClick={() => setIsBuying((open) => !open)}
            >
              {isBuying ? "Close" : "Buy more"}
            </Button>
          </div>

          {isLow && (
            <div className="space-y-2 sm:pl-12">
              <div
                className="h-2 overflow-hidden rounded-full bg-muted"
                role="meter"
                aria-label="Plan tokens used"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(usedPercent)}
              >
                <div
                  className={cn(
                    "h-full rounded-full transition-[width]",
                    usedPercent >= 95 ? "bg-red-500" : "bg-amber-500"
                  )}
                  style={{ width: `${usedPercent}%` }}
                />
              </div>
              {usage.remaining <= 0 ? (
                <p className="flex gap-1.5 text-xs font-medium text-red-700">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                  AI replies are paused until you buy more or the plan tokens
                  reset.
                </p>
              ) : (
                <p className="flex gap-1.5 text-xs text-amber-800">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                  You&apos;ve used {formatPercent(usedPercent)}% of your plan
                  tokens.
                </p>
              )}
            </div>
          )}

          {isBuying && (
            <div className="space-y-2 sm:pl-12">
              <p className="text-xs text-muted-foreground">
                Top-up tokens are used after your plan tokens run out.
              </p>
              <AiUsageTopUp />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
