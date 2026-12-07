"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { AlertCircle } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import {
  getConversationCostAnalytics,
  getDashboardAnalytics,
  getFreeReplies
} from "@/client-api/functions/analytics";
import type {
  AnalyticsRange,
  ConversationCostResponse,
  DashboardAnalytics,
  RecentBroadcast
} from "@/client-api/types/analytics.type";
import {
  NeedsAttention,
  StatusLine
} from "@/components/analytics/AnalyticsStatus";
import { BroadcastResultsCard } from "@/components/analytics/BroadcastResultsCard";
import { CategorySpendCard } from "@/components/analytics/CategorySpendCard";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import { FreeRepliesCard } from "@/components/analytics/FreeRepliesCard";
import { LatestBroadcastsList } from "@/components/analytics/LatestBroadcastsList";
import { PartToWholeCard } from "@/components/analytics/PartToWholeCard";
import { PeriodTiles } from "@/components/analytics/PeriodTiles";
import { SpendHeroCard } from "@/components/analytics/SpendHeroCard";
import { TemplateResultsCard } from "@/components/analytics/TemplateResultsCard";
import { VolumeSummaryCard } from "@/components/analytics/VolumeSummaryCard";
import { PermissionGate } from "@/components/common/NoAccess";
import { useWhatsAppNumberContext } from "@/components/whatsapp/WhatsAppNumberSwitcher";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import AppLayout from "@/layouts/AppLayout";
import { categorical, chartInk } from "@/lib/analyticsColors";
import {
  attentionItems,
  broadcastsInPeriod,
  metaSourceText,
  periodTiles,
  shouldAutoRefresh
} from "@/lib/analyticsResults";
import { formatCount, formatDayKey, formatTimezone } from "@/lib/displayFormat";
import { useOrganizationStore } from "@/stores/organizationStore";

const ranges: Array<{ value: AnalyticsRange; label: string }> = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" }
];

// While a broadcast sends, its numbers move by the minute.
const LIVE_REFRESH_MS = 60_000;

const chartAxis = {
  tick: { fontSize: 12, fill: chartInk.axis },
  tickLine: false
} as const;

function AnalyticsPageContent() {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const [range, setRange] = useState<AnalyticsRange>("30d");
  const { isOwnerOrAdmin } = useCurrentMembership();
  // The header's number picker filters other pages; the dashboard can't
  // filter by number yet, so say that this page shows all of them.
  const { selectedNumber } = useWhatsAppNumberContext();
  const timezone = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    []
  );

  const dashboardQuery = useQuery({
    queryKey: ["analytics-dashboard", orgId, range, timezone],
    queryFn: () => getDashboardAnalytics({ range, timezone }),
    enabled: Boolean(orgId),
    // Fresh on every visit and when the tab comes back: people open this
    // page right after a broadcast to see how it went.
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchInterval: (query) =>
      shouldAutoRefresh(query.state.data?.data.dashboard)
        ? LIVE_REFRESH_MS
        : false
  });

  const costsQuery = useQuery({
    queryKey: ["analytics-conversation-costs", orgId, range],
    queryFn: () => getConversationCostAnalytics({ range, groupBy: "category" }),
    enabled: Boolean(orgId) && isOwnerOrAdmin,
    refetchOnMount: true,
    refetchOnWindowFocus: true
  });

  // Shared with the free-replies card; owners and admins only (403 else).
  const { data: freeRepliesData } = useQuery({
    queryKey: ["analytics-free-replies", orgId],
    queryFn: getFreeReplies,
    enabled: Boolean(orgId) && isOwnerOrAdmin
  });

  const dashboard = dashboardQuery.data?.data.dashboard;

  return (
    <AppLayout>
      <div className="mx-auto max-w-7xl space-y-5 sm:space-y-6">
        <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-heading text-2xl font-semibold sm:text-3xl">
              Analytics
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              How your messages and broadcasts did
            </p>
            {selectedNumber && (
              <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                  All numbers
                </span>
                Analytics can&apos;t show one number yet, so this is every
                number, not only{" "}
                {selectedNumber.verifiedName ||
                  selectedNumber.displayPhoneNumber}
                .
              </p>
            )}
          </div>
          <div
            role="group"
            aria-label="Period"
            className="grid w-full grid-cols-3 rounded-sm bg-white p-1 shadow-xs sm:flex sm:w-auto"
          >
            {ranges.map((item) => (
              <Button
                key={item.value}
                type="button"
                size="sm"
                variant={range === item.value ? "default" : "ghost"}
                aria-pressed={range === item.value}
                onClick={() => setRange(item.value)}
              >
                {item.label}
              </Button>
            ))}
          </div>
        </section>

        {dashboard ? (
          <AnalyticsBody
            dashboard={dashboard}
            isOwnerOrAdmin={isOwnerOrAdmin}
            freeReplies={freeRepliesData?.data.numbers}
            hero={
              // Meta's counts: owners and admins only (agents get 403).
              isOwnerOrAdmin ? (
                <MetaHero
                  dashboard={dashboard}
                  days={dashboard.range.days}
                  showFreeReplies={Boolean(
                    freeRepliesData?.data.numbers?.length
                  )}
                  costs={costsQuery.data?.data}
                  isLoading={costsQuery.isLoading}
                  isError={costsQuery.isError}
                  onRetry={() => costsQuery.refetch()}
                />
              ) : null
            }
          />
        ) : dashboardQuery.isError ? (
          <div className="flex flex-col gap-3 rounded-lg border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0" />
              Analytics couldn&apos;t be loaded.
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => dashboardQuery.refetch()}
            >
              Try again
            </Button>
          </div>
        ) : (
          <AnalyticsSkeleton />
        )}
      </div>
    </AppLayout>
  );
}

type Costs = ConversationCostResponse["data"];

/**
 * The top of the page for owners and admins, as it was before the
 * redesign: Meta's message count with its daily chart and the volume
 * summary, then the categories. Says that the counts come from Meta and
 * when we last checked.
 */
function MetaHero({
  dashboard,
  days,
  showFreeReplies,
  costs,
  isLoading,
  isError,
  onRetry
}: {
  dashboard: DashboardAnalytics;
  /** The chosen period: the hero's wording follows it. */
  days: number;
  /** Free replies sit beside the categories when there are numbers. */
  showFreeReplies: boolean;
  costs: Costs | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  if (isError && !costs) {
    return (
      <>
        <div className="flex flex-col gap-3 rounded-lg bg-white p-5 text-sm shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground">
            Meta&apos;s message numbers couldn&apos;t be loaded. Everything
            below is fine.
          </p>
          <Button size="sm" variant="outline" onClick={onRetry}>
            Try again
          </Button>
        </div>
        {/* A separate request; it can still load. */}
        {showFreeReplies && <FreeRepliesCard />}
      </>
    );
  }
  if (isLoading || !costs) {
    return (
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Skeleton className="h-96 rounded-lg" />
        <Skeleton className="h-96 rounded-lg" />
      </div>
    );
  }

  const volumeRows = [
    {
      label: "Total contacts",
      value: formatCount(dashboard.cards.totalContacts),
      trend: dashboard.trends?.totalContacts,
      sparkline: dashboard.contactGrowth.map((row) => ({
        date: row.date,
        value: Number(row.totalContacts || 0)
      }))
    },
    {
      label: "Charged messages",
      value: formatCount(costs.billable?.conversationCount || 0),
      sparkline: (costs.daily || []).map((row) => ({
        date: row.date,
        value: row.conversationCount
      }))
    },
    {
      label: "Messages sent",
      value: formatCount(dashboard.cards.messagesSent),
      trend: dashboard.trends?.messagesSent,
      sparkline: dashboard.messageActivity.map((row) => ({
        date: row.date,
        value: Number(row.outbound || 0)
      }))
    },
    {
      label: "Delivery rate",
      value: `${dashboard.cards.deliveryRate ?? 0}%`,
      trend: dashboard.trends?.deliveryRate,
      trendKind: "rate" as const,
      // Days with nothing sent have no rate; a 0% there would read as a
      // failure when hovered.
      sparkline: (dashboard.deliveryRateSeries || [])
        .filter((row) => row.rate !== null)
        .map((row) => ({ date: row.date, value: row.rate ?? 0 })),
      formatValue: (value: number) => `${value}%`
    },
    {
      label: "Unread in inbox",
      value: formatCount(dashboard.cards.unreadMessages)
    }
  ];

  return (
    <>
      {!costs.lastSyncedDate && (
        <div className="flex gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <p>
            Meta&apos;s message figures haven&apos;t arrived yet, so the numbers
            below show no data rather than a real zero. We check with Meta every
            hour.
          </p>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <SpendHeroCard
          costs={costs}
          days={days}
          source={metaSourceText(costs)}
        />
        <VolumeSummaryCard rows={volumeRows} days={days} />
      </div>
      {/* Free replies are Meta's monthly allowance, whatever the period. */}
      <div
        className={
          showFreeReplies ? "grid items-start gap-4 lg:grid-cols-2" : undefined
        }
      >
        {showFreeReplies && <FreeRepliesCard />}
        <CategorySpendCard breakdown={costs.breakdown || []} />
      </div>
    </>
  );
}

function AnalyticsSkeleton() {
  return (
    <div className="space-y-5 sm:space-y-6" aria-busy="true">
      <Skeleton className="h-12 rounded-lg" />
      <Skeleton className="h-52 rounded-lg" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-28 rounded-lg" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
        <Skeleton className="h-72 rounded-lg" />
        <Skeleton className="h-72 rounded-lg" />
      </div>
    </div>
  );
}

function AnalyticsBody({
  dashboard,
  isOwnerOrAdmin,
  freeReplies,
  hero
}: {
  dashboard: DashboardAnalytics;
  isOwnerOrAdmin: boolean;
  freeReplies?: Parameters<typeof attentionItems>[0]["freeReplies"];
  hero: ReactNode;
}) {
  // Paused broadcasts for Needs attention: the recent ones plus the
  // server's latest, each once.
  const broadcasts = useMemo(() => {
    const seen = new Set<string>();
    return [dashboard.latestBroadcast, ...dashboard.recentBroadcasts].filter(
      (broadcast): broadcast is RecentBroadcast => {
        if (!broadcast || seen.has(broadcast.id)) return false;
        seen.add(broadcast.id);
        return true;
      }
    );
  }, [dashboard.latestBroadcast, dashboard.recentBroadcasts]);
  const attention = attentionItems({
    alerts: dashboard.integrationHealth.alerts,
    broadcasts,
    freeReplies
  });
  const sources = [
    {
      name: "Bot",
      value: dashboard.messageSources.bot,
      color: categorical.brand
    },
    {
      name: "Agents",
      value: dashboard.messageSources.agent,
      color: categorical.blue
    },
    {
      name: "Broadcasts",
      value: dashboard.messageSources.broadcast,
      color: categorical.orange
    }
  ];

  return (
    <>
      {hero}
      <NeedsAttention items={attention} />
      <StatusLine dashboard={dashboard} />

      <section aria-labelledby="this-period" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t pt-6">
          <h2 id="this-period" className="font-heading text-xl font-semibold">
            Last {dashboard.range.days} days
          </h2>
          <span className="text-xs text-muted-foreground">
            Compared with the {dashboard.range.days} days before ·{" "}
            {formatTimezone(dashboard.range.timezone)}
          </span>
        </div>

        <PeriodTiles tiles={periodTiles(dashboard.cards, dashboard.trends)} />

        <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
          <BroadcastResultsCard performance={dashboard.broadcastPerformance} />
          <LatestBroadcastsList
            broadcasts={broadcastsInPeriod(
              dashboard.recentBroadcasts,
              dashboard.range.from
            )}
            showSender={
              (dashboard.integrationHealth.whatsapp.phoneNumbers?.length ?? 0) >
              1
            }
          />
        </div>

        {/* Servers before backend 087d4bb don't send it. */}
        {dashboard.templateResults && (
          <TemplateResultsCard
            rows={dashboard.templateResults}
            canTurnOnClicks={isOwnerOrAdmin}
          />
        )}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="min-w-0 rounded-lg bg-white p-5 shadow-xs">
            <h2 className="font-heading text-lg font-semibold">
              Messages each day
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Sent and received, every day of the period.
            </p>
            <MessageActivityChart dashboard={dashboard} />
          </section>
          <PartToWholeCard
            title="Who sent messages"
            description="Messages you sent in this period."
            data={sources}
            emptyMessage="No messages sent in this period."
          />
        </div>

        <NewContactsCard dashboard={dashboard} />
      </section>
    </>
  );
}

const hasAny = (rows: DashboardAnalytics["messageActivity"], keys: string[]) =>
  rows.some((row) => keys.some((key) => Number(row[key] || 0) > 0));

function MessageActivityChart({
  dashboard
}: {
  dashboard: DashboardAnalytics;
}) {
  if (!hasAny(dashboard.messageActivity, ["inbound", "outbound"])) {
    return (
      <div className="mt-4 rounded-sm bg-muted/50 p-6 text-center text-sm text-muted-foreground">
        No messages yet in this period.
      </div>
    );
  }
  return (
    <div className="mt-4 h-52 sm:h-72">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dashboard.messageActivity} barGap={1}>
          <CartesianGrid stroke={chartInk.grid} vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(value: string) => formatDayKey(value)}
            axisLine={{ stroke: chartInk.grid }}
            interval="preserveStartEnd"
            minTickGap={32}
            {...chartAxis}
          />
          <YAxis
            axisLine={false}
            allowDecimals={false}
            width={40}
            tickFormatter={(value) => formatCount(value)}
            {...chartAxis}
          />
          <Tooltip
            content={<ChartTooltip />}
            cursor={{ fill: "rgba(0,0,0,0.03)" }}
          />
          <Legend
            verticalAlign="top"
            align="right"
            height={28}
            iconType="square"
            iconSize={10}
            wrapperStyle={{ fontSize: 12 }}
          />
          <Bar
            dataKey="outbound"
            name="Sent"
            fill={categorical.brand}
            radius={[2, 2, 0, 0]}
            maxBarSize={10}
          />
          <Bar
            dataKey="inbound"
            name="Received"
            fill={categorical.blue}
            radius={[2, 2, 0, 0]}
            maxBarSize={10}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function NewContactsCard({ dashboard }: { dashboard: DashboardAnalytics }) {
  const added = dashboard.contactGrowth.reduce(
    (sum, row) => sum + Number(row.newContacts || 0),
    0
  );
  return (
    <section className="rounded-lg bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-heading text-lg font-semibold">New contacts</h2>
        <span className="text-sm text-muted-foreground">
          {formatCount(added)} new ·{" "}
          {formatCount(dashboard.cards.totalContacts)} in all
        </span>
      </div>
      {added === 0 ? (
        <div className="mt-4 rounded-sm bg-muted/50 p-6 text-center text-sm text-muted-foreground">
          No new contacts in this period.
        </div>
      ) : (
        <div className="mt-4 h-44 sm:h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dashboard.contactGrowth}>
              <CartesianGrid stroke={chartInk.grid} vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={(value: string) => formatDayKey(value)}
                axisLine={{ stroke: chartInk.grid }}
                interval="preserveStartEnd"
                minTickGap={32}
                {...chartAxis}
              />
              <YAxis
                axisLine={false}
                allowDecimals={false}
                width={40}
                {...chartAxis}
              />
              <Tooltip
                content={<ChartTooltip />}
                cursor={{ fill: "rgba(0,0,0,0.03)" }}
              />
              <Bar
                dataKey="newContacts"
                name="New contacts"
                fill={categorical.brand}
                fillOpacity={0.7}
                radius={[2, 2, 0, 0]}
                maxBarSize={14}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

export default function AnalyticsPage() {
  return (
    <PermissionGate permission="conversations:view" feature="Analytics">
      <AnalyticsPageContent />
    </PermissionGate>
  );
}
