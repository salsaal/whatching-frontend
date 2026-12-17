import { MoreHorizontal, Target } from "lucide-react";

import type { BotCanvasTrigger } from "@/client-api/types/bot.type";
import type {
  AdReplySetting,
  AdsRange,
  CampaignSource,
  CampaignsResponse
} from "@/client-api/types/campaigns.type";
import { AdsRangeSwitch } from "@/components/campaigns/AdResultsDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { adReplyLabel } from "@/lib/adReplies";
import {
  adCampaignLine,
  adDisplayName,
  canUseMetaName,
  isWaitingAd,
  noMessagesText,
  metaStatusPresentation
} from "@/lib/ads";
import { formatCount, formatWhen } from "@/lib/displayFormat";
import { badgeToneClass } from "@/lib/statusPresentation";
import { cn } from "@/lib/utils";

export type AdsFilter = "all" | "waiting" | "guessed";
export type AdsSort = "recent" | "leads";

const rangeWords: Record<AdsRange, string> = {
  "7d": "7 days",
  "30d": "30 days",
  "90d": "90 days"
};

function Tag({
  children,
  className
}: {
  children: React.ReactNode;
  className: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
        className
      )}
    >
      {children}
    </span>
  );
}

/** Meta's status, "Post", and "Renamed by you". */
function AdTags({ ad }: { ad: CampaignSource }) {
  const status = metaStatusPresentation(ad.metaStatus);
  if (!status && ad.sourceType !== "post" && ad.labelSource !== "manual") {
    return null;
  }
  return (
    <div className="mt-1 flex flex-wrap gap-1.5">
      {status && (
        <Tag className={badgeToneClass[status.tone]}>{status.label}</Tag>
      )}
      {ad.sourceType === "post" && (
        <Tag className={badgeToneClass["grey-outline"]}>Post</Tag>
      )}
      {ad.labelSource === "manual" && (
        <Tag className="bg-muted text-muted-foreground">Renamed by you</Tag>
      )}
    </div>
  );
}

/** People in the period, all-time under it; or "No messages yet" ("Form leads only"). */
function People({ ad, range }: { ad: CampaignSource; range: AdsRange }) {
  if (isWaitingAd(ad)) {
    return <span className="text-muted-foreground">{noMessagesText(ad)}</span>;
  }
  return (
    <div>
      <p className="font-semibold tabular-nums">
        {formatCount(ad.inRange?.people ?? ad.subscriberCount)}
      </p>
      {ad.inRange && (
        <p className="text-xs text-muted-foreground tabular-nums">
          {formatCount(ad.subscriberCount)} all time
        </p>
      )}
      {!ad.inRange && <p className="text-xs text-muted-foreground">all time</p>}
      <span className="sr-only">in the last {rangeWords[range]}</span>
    </div>
  );
}

/** Leads from lead forms on this ad: in the period, all-time under it. */
function FormLeads({ ad }: { ad: CampaignSource }) {
  const total = ad.leadCount ?? 0;
  if (!total) return <span className="text-muted-foreground">–</span>;
  return (
    <div>
      <p className="font-semibold tabular-nums">
        {formatCount(ad.inRange?.leads ?? total)}
      </p>
      <p className="text-xs text-muted-foreground tabular-nums">
        {ad.inRange ? `${formatCount(total)} all time` : "all time"}
      </p>
    </div>
  );
}

function ReplyControl({
  ad,
  canManage,
  flows,
  allAds,
  onReply
}: {
  ad: CampaignSource;
  canManage: boolean;
  flows: BotCanvasTrigger[];
  allAds: AdReplySetting | null | undefined;
  onReply: () => void;
}) {
  const hasOwn = Boolean(ad.reply?.mode && ad.reply.mode !== "default");
  const label = adReplyLabel(ad.reply, flows, canManage ? allAds : undefined);
  const sent = ad.replySentCount ?? 0;
  const sentLine =
    sent > 0 ? (
      <p className="mt-1 text-xs text-muted-foreground">
        Sent to {formatCount(sent)}
      </p>
    ) : null;

  if (!canManage) {
    return (
      <div className="min-w-0">
        <p className="truncate text-sm">{label}</p>
        {sentLine}
      </div>
    );
  }
  // A new ad without its own reply: make setting one the obvious step.
  if (isWaitingAd(ad) && !hasOwn) {
    return (
      <div className="min-w-0">
        <Button
          type="button"
          size="sm"
          className="w-full justify-center sm:w-auto"
          onClick={onReply}
        >
          Set a reply for this ad
        </Button>
        <p className="mt-1 truncate text-xs text-muted-foreground">
          Now:{" "}
          {label.replace(
            /^Same as all ads \(now: (.*)\)$/,
            "same as all ads ($1)"
          )}
        </p>
      </div>
    );
  }
  return (
    <div className="min-w-0">
      <button
        type="button"
        onClick={onReply}
        className="max-w-full truncate text-left text-sm font-medium text-primary hover:underline"
        title={label}
      >
        {label}
      </button>
      {sentLine}
    </div>
  );
}

function RowMenu({
  ad,
  onRename,
  onResults,
  onUseMetaName
}: {
  ad: CampaignSource;
  /** Missing when this person can't do it (the menu leaves it out). */
  onRename?: () => void;
  onResults?: () => void;
  onUseMetaName?: () => void;
}) {
  if (!onRename && !onResults) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label={`More for ${adDisplayName(ad)}`}
        >
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {onResults && (
          <DropdownMenuItem onSelect={onResults}>See results</DropdownMenuItem>
        )}
        {onRename && (
          <DropdownMenuItem onSelect={onRename}>Rename</DropdownMenuItem>
        )}
        {onUseMetaName && canUseMetaName(ad) && (
          <DropdownMenuItem onSelect={onUseMetaName}>
            Use Meta&apos;s name
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function FilterChip({
  active,
  onClick,
  children
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 text-sm whitespace-nowrap transition-colors",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "bg-white text-foreground hover:bg-muted"
      )}
    >
      {children}
    </button>
  );
}

/**
 * Every ad people message you from (and, with an ad account, the ones
 * nobody has yet): people in the period, the reply each one sends, and a
 * menu for results and renaming. A table on wide screens, cards on phones.
 */
export function AdsList({
  data,
  isLoading,
  isError,
  range,
  onRangeChange,
  sort,
  onSortChange,
  filter,
  onFilterChange,
  page,
  onPageChange,
  guessedCount,
  adAccountConnected,
  canManageReplies,
  flows,
  allAds,
  onReply,
  onRename,
  onResults,
  onUseMetaName,
  showFormLeads = false
}: {
  data: CampaignsResponse["data"] | undefined;
  isLoading: boolean;
  isError: boolean;
  range: AdsRange;
  onRangeChange: (range: AdsRange) => void;
  sort: AdsSort;
  onSortChange: (sort: AdsSort) => void;
  filter: AdsFilter;
  onFilterChange: (filter: AdsFilter) => void;
  page: number;
  onPageChange: (page: number) => void;
  guessedCount: number;
  adAccountConnected: boolean;
  canManageReplies: boolean;
  flows: BotCanvasTrigger[];
  allAds: AdReplySetting | null | undefined;
  onReply: (ad: CampaignSource) => void;
  /** Left out for people who can't (agents: results are owner/admin). */
  onRename?: (ad: CampaignSource) => void;
  onResults?: (ad: CampaignSource) => void;
  onUseMetaName?: (ad: CampaignSource) => void;
  /** Lead forms are on: a "Form leads" number once an ad has brought one. */
  showFormLeads?: boolean;
}) {
  const ads = data?.campaigns || [];
  const hasFormLeads =
    showFormLeads && ads.some((ad) => (ad.leadCount ?? 0) > 0);
  const pagination = data?.pagination;
  const waitingCount = data?.waitingCount ?? 0;
  const isEmpty = !isLoading && !isError && ads.length === 0;
  const hasAnyAds = filter !== "all" || ads.length > 0;
  const rowProps = (ad: CampaignSource) => ({
    onReply: () => onReply(ad),
    onRename: onRename && (() => onRename(ad)),
    onResults: onResults && (() => onResults(ad)),
    onUseMetaName: onUseMetaName && (() => onUseMetaName(ad))
  });

  return (
    <section
      aria-labelledby="your-ads"
      className="rounded-lg bg-white p-5 shadow-xs"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <h2 id="your-ads" className="font-heading text-lg font-semibold">
          Your ads
        </h2>
        {hasAnyAds && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div
              role="group"
              aria-label="Sort"
              className="inline-flex rounded-sm bg-muted p-1"
            >
              <Button
                type="button"
                size="sm"
                variant={sort === "recent" ? "default" : "ghost"}
                aria-pressed={sort === "recent"}
                onClick={() => onSortChange("recent")}
                className="flex-1"
              >
                Newest
              </Button>
              <Button
                type="button"
                size="sm"
                variant={sort === "leads" ? "default" : "ghost"}
                aria-pressed={sort === "leads"}
                onClick={() => onSortChange("leads")}
                className="flex-1"
              >
                Most people
              </Button>
            </div>
            <AdsRangeSwitch value={range} onChange={onRangeChange} />
          </div>
        )}
      </div>

      {(waitingCount > 0 || guessedCount > 0 || filter !== "all") && (
        <div className="mt-3 flex flex-wrap gap-2">
          <FilterChip
            active={filter === "all"}
            onClick={() => onFilterChange("all")}
          >
            All ads
          </FilterChip>
          {(waitingCount > 0 || filter === "waiting") && (
            <FilterChip
              active={filter === "waiting"}
              onClick={() => onFilterChange("waiting")}
            >
              No messages yet ({formatCount(waitingCount)})
            </FilterChip>
          )}
          {(guessedCount > 0 || filter === "guessed") && (
            <FilterChip
              active={filter === "guessed"}
              onClick={() => onFilterChange("guessed")}
            >
              Guessed names ({formatCount(guessedCount)})
            </FilterChip>
          )}
        </div>
      )}

      {guessedCount > 0 && filter !== "guessed" && (
        <p className="mt-3 text-sm text-muted-foreground">
          {formatCount(guessedCount)}{" "}
          {guessedCount === 1 ? "ad shows a name" : "ads show a name"} we
          guessed from the ad&apos;s text.{" "}
          {adAccountConnected
            ? "Rename them, or check for new ads to get their names from Meta."
            : "Connect your ad account to see their real names, or rename them."}{" "}
          <button
            type="button"
            className="font-medium text-primary hover:underline"
            onClick={() => onFilterChange("guessed")}
          >
            Show them
          </button>
        </p>
      )}

      {isError && (
        <p className="mt-4 rounded-md border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive">
          Your ads couldn&apos;t be loaded. Try again in a moment.
        </p>
      )}

      {isLoading ? (
        <div className="mt-4 space-y-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-14" />
          ))}
        </div>
      ) : isEmpty ? (
        <div className="mt-4">
          {filter === "waiting" ? (
            <EmptyState
              icon={Target}
              title="Every ad has had messages"
              description="Ads nobody has messaged from yet show up here."
            />
          ) : filter === "guessed" ? (
            <EmptyState
              icon={Target}
              title="Every ad has a real name"
              description="Nothing to rename."
            />
          ) : (
            <EmptyState
              icon={Target}
              title="No ads yet"
              description={
                adAccountConnected
                  ? "We haven't found an ad that opens WhatsApp in your ad account yet. Create one in Meta Ads Manager, then check for new ads above."
                  : "When someone messages you from a Facebook or Instagram ad, the ad shows up here with how many people it brought. Connect your ad account to see your ads before anyone messages."
              }
            />
          )}
        </div>
      ) : ads.length ? (
        <>
          <ul className="mt-4 divide-y md:hidden">
            {ads.map((ad) => (
              <li key={ad._id} className="space-y-2 py-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium break-words">
                      {adDisplayName(ad)}
                    </p>
                    {adCampaignLine(ad) && (
                      <p className="truncate text-xs text-muted-foreground">
                        {adCampaignLine(ad)}
                      </p>
                    )}
                    <AdTags ad={ad} />
                  </div>
                  <RowMenu ad={ad} {...rowProps(ad)} />
                </div>
                <p className="text-sm text-muted-foreground">
                  {isWaitingAd(ad) ? (
                    noMessagesText(ad)
                  ) : (
                    <>
                      <span className="font-semibold text-foreground tabular-nums">
                        {formatCount(ad.inRange?.people ?? ad.subscriberCount)}
                      </span>{" "}
                      {ad.inRange
                        ? `in ${rangeWords[range]} · ${formatCount(ad.subscriberCount)} all time`
                        : "all time"}
                      {ad.lastTouchAt &&
                        ` · last ${formatWhen(ad.lastTouchAt)}`}
                    </>
                  )}
                </p>
                {hasFormLeads && (ad.leadCount ?? 0) > 0 && (
                  <p className="text-sm text-muted-foreground">
                    <span className="font-semibold text-foreground tabular-nums">
                      {formatCount(ad.inRange?.leads ?? ad.leadCount)}
                    </span>{" "}
                    form{" "}
                    {(ad.inRange?.leads ?? ad.leadCount) === 1
                      ? "lead"
                      : "leads"}
                    {ad.inRange && ` in ${rangeWords[range]}`}
                  </p>
                )}
                <ReplyControl
                  ad={ad}
                  canManage={canManageReplies}
                  flows={flows}
                  allAds={allAds}
                  onReply={() => onReply(ad)}
                />
              </li>
            ))}
          </ul>

          <div className="mt-4 hidden overflow-x-auto md:block">
            <table className="w-full table-fixed text-sm">
              <colgroup>
                <col className={hasFormLeads ? "w-[32%]" : "w-[38%]"} />
                <col className="w-[14%]" />
                {hasFormLeads && <col className="w-[11%]" />}
                <col className={hasFormLeads ? "w-[13%]" : "w-[15%]"} />
                <col className={hasFormLeads ? "w-[24%]" : "w-[27%]"} />
                <col className="w-[6%]" />
              </colgroup>
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="py-2.5 pr-3 font-medium">Ad</th>
                  <th className="py-2.5 pr-3 font-medium">
                    People ({rangeWords[range]})
                  </th>
                  {hasFormLeads && (
                    <th className="py-2.5 pr-3 font-medium">Form leads</th>
                  )}
                  <th className="py-2.5 pr-3 font-medium">Last message</th>
                  <th className="py-2.5 pr-3 font-medium">
                    {canManageReplies ? "Reply" : "Reply sent"}
                  </th>
                  <th className="py-2.5">
                    <span className="sr-only">More</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {ads.map((ad) => (
                  <tr key={ad._id} className="border-t align-top">
                    <td className="py-3 pr-3">
                      <p
                        className="truncate font-medium"
                        title={adDisplayName(ad)}
                      >
                        {adDisplayName(ad)}
                      </p>
                      {adCampaignLine(ad) && (
                        <p className="truncate text-xs text-muted-foreground">
                          {adCampaignLine(ad)}
                        </p>
                      )}
                      <AdTags ad={ad} />
                    </td>
                    <td className="py-3 pr-3">
                      <People ad={ad} range={range} />
                    </td>
                    {hasFormLeads && (
                      <td className="py-3 pr-3">
                        <FormLeads ad={ad} />
                      </td>
                    )}
                    <td className="py-3 pr-3 text-muted-foreground">
                      {ad.lastTouchAt ? formatWhen(ad.lastTouchAt) : "–"}
                    </td>
                    <td className="py-3 pr-3">
                      <ReplyControl
                        ad={ad}
                        canManage={canManageReplies}
                        flows={flows}
                        allAds={allAds}
                        onReply={() => onReply(ad)}
                      />
                    </td>
                    <td className="py-2 text-right">
                      <RowMenu ad={ad} {...rowProps(ad)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pagination && pagination.pages > 1 && (
            <div className="mt-4 flex items-center justify-between gap-3 border-t pt-3 text-sm">
              <span className="text-muted-foreground">
                {formatCount((page - 1) * pagination.limit + 1)}–
                {formatCount(
                  Math.min(page * pagination.limit, pagination.total)
                )}{" "}
                of {formatCount(pagination.total)}
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => onPageChange(page - 1)}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page >= pagination.pages}
                  onClick={() => onPageChange(page + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      ) : null}
    </section>
  );
}
