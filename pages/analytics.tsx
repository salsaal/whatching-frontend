"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { AlertCircle, Download, Smartphone } from "lucide-react";
import Link from "next/link";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { type ReactNode, useMemo } from "react";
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
import { StatusStrip } from "@/components/analytics/AnalyticsStatus";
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
  messageSourceSlices,
  metaSourceText,
  periodTiles,
  periodWords,
  shouldAutoRefresh
} from "@/lib/analyticsResults";
import { downloadCsv } from "@/lib/exportCsv";
import { formatCount, formatDayKey, formatTimezone } from "@/lib/displayFormat";
import { businessTimeZone } from "@/lib/timezones";
import { useOrganizationStore } from "@/stores/organizationStore";

const ranges: Array<{ value: AnalyticsRange; label: string }> = [
  { value: "1d", label: "Today" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" }
];

// While a broadcast sends, its numbers move by the minute.
const LIVE_REFRESH_MS = 60_000;

const RANGE_KEYS = ["1d", "7d", "30d", "90d"] as const;

// Today's date in this browser ("2026-12-12"), for WhatsApp's Today counts.
const localDayKey = () =>
  new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

const sourceColor: Record<string, string> = {
  bot: categorical.brand,
  agent: categorical.blue,
  broadcast: categorical.orange,
  drip: "#8b5cf6",
  store: "#0ea5e9",
  other: "#c3c2b7"
};

const chartAxis = {
  tick: { fontSize: 12, fill: chartInk.axis },
  tickLine: false
} as const;

function AnalyticsPageContent() {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  // In the link (?range=7d), so a reload or a link from Overview keeps it.
  const [range, setRange] = useQueryState(
    "range",
    parseAsStringLiteral(RANGE_KEYS).withDefault("30d")
  );
  const { isOwnerOrAdmin } = useCurrentMembership();
  // With two or more numbers, say this page adds them all up.
  const { numbers } = useWhatsAppNumberContext();
  // Days are the business's (Settings → General), not this computer's.
  const timezone = businessTimeZone(
    useOrganizationStore((state) => state.activeOrganization?.timezone)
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
    queryFn: () =>
      getConversationCostAnalytics({
        range,
        groupBy: "category",
        day: range === "1d" ? localDayKey() : undefined
      }),
    enabled: Boolean(orgId) && isOwnerOrAdmin,
    refetchOnMount: true,
    refetchOnWindowFocus: true
  });

  // Shared with the free-replies card; owners and admins only (403 else).
  const { data: freeRepliesData, isLoading: isFreeRepliesLoading } = useQuery({
    queryKey: ["analytics-free-replies", orgId],
    queryFn: getFreeReplies,
    enabled: Boolean(orgId) && isOwnerOrAdmin
  });

  const dashboard = dashboardQuery.data?.data.dashboard;

  return (
    <AppLayout>
      <div className="mx-auto max-w-7xl space-y-5 sm:space-y-6">
        {/* The period stays in reach while scrolling on wide screens;
            phones keep the screen for the numbers. */}
        <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between lg:sticky lg:top-14 lg:z-10 lg:-mx-8 lg:-mt-6 lg:bg-[#f7faf8]/95 lg:px-8 lg:pt-6 lg:pb-3 lg:backdrop-blur">
          <div>
            <h1 className="font-heading text-2xl font-semibold sm:text-3xl">
              Analytics
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              How your messages and broadcasts did
            </p>
            {numbers.length > 1 && (
              <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                  All numbers
                </span>
                Every number in this workspace, together.
              </p>
            )}
          </div>
          <div
            role="group"
            aria-label="Period"
            className="grid w-full grid-cols-4 rounded-sm bg-white p-1 shadow-xs sm:flex sm:w-auto"
          >
            {ranges.map((item) => (
              <Button
                key={item.value}
                type="button"
                size="sm"
                variant={range === item.value ? "default" : "ghost"}
                aria-pressed={range === item.value}
                onClick={() => void setRange(item.value)}
              >
                {item.label}
              </Button>
            ))}
          </div>
        </section>

        {dashboard && isNotConnected(dashboard) ? (
          <NotConnectedCard />
        ) : dashboard ? (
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
                  showFreeReplies={
                    isFreeRepliesLoading ||
                    Boolean(freeRepliesData?.data.numbers?.length)
                  }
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

/** No WhatsApp number and no Instagram yet: nothing to count. */
const isNotConnected = (dashboard: DashboardAnalytics) =>
  dashboard.integrationHealth.whatsapp.activePhoneNumbers === 0 &&
  dashboard.integrationHealth.instagram.status !== "connected" &&
  dashboard.cards.messagesSent === 0 &&
  dashboard.cards.messagesReceived === 0;

function NotConnectedCard() {
  return (
    <section className="flex flex-col items-center rounded-lg border bg-white p-8 text-center shadow-xs">
      <div className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Smartphone className="size-5" />
      </div>
      <h2 className="mt-3 font-heading text-lg font-semibold">
        Connect WhatsApp to see your numbers here
      </h2>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        Once your number is connected, your messages, broadcasts and contacts
        show up on this page.
      </p>
      <Button asChild className="mt-4">
        <Link href="/overview">Go to Overview</Link>
      </Button>
    </section>
  );
}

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
        <div className="flex flex-col gap-3 rounded-lg border bg-white p-5 text-sm shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground">
            WhatsApp&apos;s counts couldn&apos;t be loaded right now.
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
      <>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <Skeleton className="h-[420px] rounded-lg sm:h-[470px]" />
          <Skeleton className="h-[470px] rounded-lg" />
        </div>
        <Skeleton className="h-56 rounded-lg" />
      </>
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
      label: "Delivered (WhatsApp)",
      hint:
        typeof dashboard.cards.whatsappMessagesSent === "number"
          ? `of ${formatCount(dashboard.cards.whatsappMessagesSent)} WhatsApp ${
              dashboard.cards.whatsappMessagesSent === 1
                ? "message"
                : "messages"
            }`
          : undefined,
      value: `${dashboard.cards.deliveryRate ?? 0}%`,
      trend: dashboard.trends?.deliveryRate,
      trendKind: "rate" as const,
      // Days with nothing sent have no rate; a 0% there would read as a
      // failure when hovered.
      sparkline: (dashboard.deliveryRateSeries || [])
        .filter((row) => row.rate !== null)
        .map((row) => ({ date: row.date, value: row.rate ?? 0 })),
      formatValue: (value: number) => `${value}%`
    }
  ];

  return (
    <>
      {!costs.lastSyncedDate && (
        <div className="flex gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <p>
            WhatsApp&apos;s counts haven&apos;t arrived yet, so the numbers
            below are empty rather than a real zero. We check with WhatsApp
            every hour.
          </p>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <SpendHeroCard
          costs={costs}
          days={days}
          source={metaSourceText(costs)}
        />
        <VolumeSummaryCard
          rows={volumeRows}
          compared={periodWords({ days }).before}
        />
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
  const sources = messageSourceSlices(dashboard.messageSources).map(
    (slice) => ({
      name: slice.name,
      value: slice.value,
      color: sourceColor[slice.key] || categorical.blue
    })
  );
  const sentBySources = sources.reduce((sum, slice) => sum + slice.value, 0);
  const words = periodWords(dashboard.range);

  const outbound = dashboard.messageActivity.map((row) => ({
    date: row.date,
    value: Number(row.outbound || 0)
  }));
  const inbound = dashboard.messageActivity.map((row) => ({
    date: row.date,
    value: Number(row.inbound || 0)
  }));
  const lines: Record<string, Array<{ date: string; value: number }>> = {
    "Messages sent": outbound,
    "People who messaged you": inbound,
    "Messages received": inbound,
    "Delivery rate": (dashboard.deliveryRateSeries || [])
      .filter((row) => row.rate !== null)
      .map((row) => ({ date: row.date, value: row.rate ?? 0 }))
  };
  const tiles = periodTiles(dashboard.cards, dashboard.trends).map((tile) => ({
    ...tile,
    sparkline: lines[tile.label]
  }));

  return (
    <>
      <StatusStrip dashboard={dashboard} attention={attention} />

      <PageSection
        id="this-period"
        title={words.title}
        aside={`${words.compared} · ${formatTimezone(dashboard.range.timezone)}`}
      >
        <PeriodTiles tiles={tiles} />
      </PageSection>

      {hero && (
        <PageSection
          id="whatsapp-counts"
          title="WhatsApp's counts"
          aside="What WhatsApp counts for billing"
        >
          {hero}
        </PageSection>
      )}

      <PageSection id="broadcasts" title="Broadcasts">
        <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
          <BroadcastResultsCard performance={dashboard.broadcastPerformance} />
          <LatestBroadcastsList
            broadcasts={broadcastsInPeriod(dashboard.recentBroadcasts)}
            showSender={
              (dashboard.integrationHealth.whatsapp.phoneNumbers?.length ?? 0) >
              1
            }
          />
        </div>
      </PageSection>

      {/* Servers before backend 087d4bb don't send it. */}
      {dashboard.templateResults && (
        <PageSection id="templates" title="Templates">
          <TemplateResultsCard
            rows={dashboard.templateResults}
            canTurnOnClicks={isOwnerOrAdmin}
          />
        </PageSection>
      )}

      <PageSection id="messages" title="Messages">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="min-w-0 rounded-lg border bg-white p-5 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-heading text-lg font-semibold">
                  Messages each day
                </h3>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  Sent and received, every day of the period.
                </p>
              </div>
              {hasAny(dashboard.messageActivity, ["inbound", "outbound"]) && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="shrink-0"
                  onClick={() => downloadDailyMessages(dashboard)}
                >
                  <Download className="size-4" />
                  Download
                </Button>
              )}
            </div>
            <MessageActivityChart dashboard={dashboard} />
          </section>
          <PartToWholeCard
            title="Who sent messages"
            description={`Messages you sent: ${formatCount(sentBySources)}`}
            data={sources}
            emptyMessage="No messages sent in this period."
          />
        </div>
      </PageSection>

      <PageSection id="contacts" title="Contacts">
        <NewContactsCard dashboard={dashboard} />
      </PageSection>
    </>
  );
}

/** A titled part of the page: Broadcasts, Templates, Messages, Contacts. */
function PageSection({
  id,
  title,
  aside,
  children
}: {
  id: string;
  title: string;
  aside?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="scroll-mt-32 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pt-2">
        <h2
          id={id}
          className="flex items-center gap-2 font-heading text-lg font-semibold sm:text-xl"
        >
          <span className="h-5 w-1 rounded-full bg-primary" aria-hidden />
          {title}
        </h2>
        {aside && (
          <span className="text-xs text-muted-foreground">{aside}</span>
        )}
      </div>
      {children}
    </section>
  );
}

/** The daily sent and received counts as a CSV file. */
const downloadDailyMessages = (dashboard: DashboardAnalytics) =>
  downloadCsv(
    `messages-${dashboard.range.key}-${dashboard.range.to.slice(0, 10)}.csv`,
    ["Date", "Sent", "Received"],
    dashboard.messageActivity.map((row) => [
      String(row.date),
      Number(row.outbound || 0),
      Number(row.inbound || 0)
    ])
  );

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
    <>
      <p className="mt-3 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="size-2.5 rounded-xs"
            style={{ backgroundColor: categorical.brand }}
          />
          Sent
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="size-2.5 rounded-xs"
            style={{ backgroundColor: categorical.blue }}
          />
          Received
        </span>
      </p>
      <div className="mt-2 h-44 sm:h-72">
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
    </>
  );
}

function NewContactsCard({ dashboard }: { dashboard: DashboardAnalytics }) {
  const added = dashboard.contactGrowth.reduce(
    (sum, row) => sum + Number(row.newContacts || 0),
    0
  );
  return (
    <section className="rounded-lg border bg-white p-5 shadow-xs">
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
        <div className="mt-4 h-36 sm:h-56">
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
