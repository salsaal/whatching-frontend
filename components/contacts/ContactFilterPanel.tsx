import { useQuery } from "@tanstack/react-query";
import { Check, ChevronDown, Plus, X } from "lucide-react";
import {
  type ReactElement,
  type ReactNode,
  useMemo,
  useRef,
  useState
} from "react";

import { getAllBroadcasts } from "@/client-api/functions/broadcasts";
import { listCampaigns } from "@/client-api/functions/campaigns";
import { getTags } from "@/client-api/functions/subscribers";
import type { Broadcast } from "@/client-api/types/broadcasts.type";
import type { CampaignSource } from "@/client-api/types/campaigns.type";
import type { ContactActivity } from "@/client-api/types/subscribers.type";
import type { Tag } from "@/client-api/types/tags.type";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger
} from "@/components/ui/sheet";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { useMinWidth } from "@/hooks/useMinWidth";
import {
  BROADCAST_RESULTS,
  type FilterRules,
  MESSAGED_DAYS,
  QUIET_DAYS,
  activityText,
  broadcastOptionText,
  toggleTagIn
} from "@/lib/contactFilters";
import { orderTags } from "@/lib/contacts";
import { formatCount } from "@/lib/displayFormat";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * What the panel picks from: tags with their counts, ads, and the
 * broadcasts whose results are kept (null without broadcast access, so the
 * section hides). Loaded only when the panel or a chip needs them.
 */
export function useFilterSources(rules: FilterRules, isOpen: boolean) {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const { can } = useCurrentMembership();
  const canSeeBroadcasts = can("broadcasts:manage");
  const { data: tagsData } = useQuery({
    queryKey: ["contact-tags", orgId],
    queryFn: () => getTags({ withCounts: true }),
    enabled: Boolean(orgId) && isOpen
  });
  const { data: adsData } = useQuery({
    queryKey: ["campaigns", orgId, "filter"],
    queryFn: () => listCampaigns({ sort: "recent", limit: 100 }),
    enabled:
      Boolean(orgId) &&
      can("contacts:view") &&
      (isOpen || rules.adSourceIds.length > 0)
  });
  const { data: broadcastsData } = useQuery({
    queryKey: ["broadcasts", orgId, "with-results"],
    queryFn: () => getAllBroadcasts({ withResults: true, limit: 100 }),
    enabled:
      Boolean(orgId) && canSeeBroadcasts && (isOpen || Boolean(rules.broadcast))
  });
  const ads = useMemo(() => adsData?.data.campaigns || [], [adsData]);
  const broadcasts = useMemo(
    () => broadcastsData?.data.broadcasts || [],
    [broadcastsData]
  );
  return {
    tags: tagsData?.data.tags || [],
    ads,
    broadcasts: canSeeBroadcasts ? broadcasts : null,
    adName: (sourceId: string) =>
      ads.find((ad) => ad.sourceId === sourceId)?.label,
    broadcastName: rules.broadcast
      ? broadcasts.find((item) => item._id === rules.broadcast?.id)?.name
      : undefined
  };
}

// ---- Sections ---------------------------------------------------------------

/**
 * One part of the panel. Closed to its heading and what it's set to, unless
 * something in it is set when the panel opens.
 */
export function FilterSection({
  title,
  summary,
  isSet,
  children
}: {
  title: string;
  summary: string;
  isSet: boolean;
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(isSet);
  return (
    <section className="border-b px-4 py-1 last:border-b-0">
      <h3>
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((open) => !open)}
          className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 text-left text-sm font-semibold focus-visible:underline focus-visible:outline-none"
        >
          {title}
          <span className="flex min-w-0 items-center gap-1 text-xs font-normal text-muted-foreground">
            {!isOpen && (
              <span
                className={cn("truncate", isSet && "text-foreground")}
                title={summary}
              >
                {summary}
              </span>
            )}
            <ChevronDown
              className={cn(
                "size-4 shrink-0 transition",
                isOpen && "rotate-180"
              )}
            />
          </span>
        </button>
      </h3>
      {isOpen && <div className="pb-3">{children}</div>}
    </section>
  );
}

const chipClass =
  "inline-flex h-7 max-w-full items-center gap-0.5 rounded-md bg-muted pr-1 pl-2.5 text-xs";
const addButtonClass =
  "inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-dashed px-2 text-xs font-medium text-muted-foreground hover:border-foreground/30 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/** A filter that's on, with an ✕ to take it off. */
export function FilterChip({
  label,
  onRemove
}: {
  label: string;
  onRemove: () => void;
}) {
  return (
    <span className={chipClass}>
      <span className="truncate" title={label}>
        {label}
      </span>
      <button
        type="button"
        aria-label={`Remove ${label}`}
        onClick={onRemove}
        className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-white hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <X className="size-3" />
      </button>
    </span>
  );
}

/** A searchable list that stays open while you tick several. */
function PickList({
  trigger,
  label,
  placeholder,
  empty,
  items
}: {
  trigger: ReactElement;
  label: string;
  placeholder: string;
  empty: string;
  items: Array<{
    value: string;
    label: string;
    count?: number;
    picked: boolean;
    onPick: () => void;
  }>;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-0">
        <Command aria-label={label}>
          {items.length > 7 && <CommandInput placeholder={placeholder} />}
          <CommandList>
            <CommandEmpty>{empty}</CommandEmpty>
            {items.map((item) => (
              <CommandItem
                key={item.value}
                value={`${item.label} ${item.value}`}
                onSelect={item.onPick}
                aria-selected={item.picked}
                className="cursor-pointer gap-2"
              >
                <Check
                  className={cn(
                    "size-4 shrink-0",
                    item.picked ? "text-primary" : "opacity-0"
                  )}
                />
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {typeof item.count === "number" && (
                  <span className="text-xs text-muted-foreground">
                    {formatCount(item.count)}
                  </span>
                )}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function TagRow({
  label,
  list,
  rules,
  tags,
  onChange,
  matchControl
}: {
  label: string;
  list: "tags" | "tagsNone";
  rules: FilterRules;
  tags: Tag[];
  onChange: (rules: FilterRules) => void;
  matchControl?: ReactNode;
}) {
  const picked = rules[list];
  const isPicked = (name: string) =>
    picked.some((tag) => tag.toLowerCase() === name.toLowerCase());
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-0.5 text-sm text-muted-foreground">{label}</span>
      {matchControl}
      {picked.map((name) => (
        <FilterChip
          key={name}
          label={name}
          onRemove={() => onChange(toggleTagIn(rules, list, name))}
        />
      ))}
      <PickList
        label={`${label} tags`}
        placeholder="Find a tag"
        empty={tags.length ? "No tag by that name." : "No tags yet."}
        items={orderTags(tags).map((tag) => ({
          value: tag.name,
          label: tag.name,
          count: tag.contactCount,
          picked: isPicked(tag.name),
          onPick: () => onChange(toggleTagIn(rules, list, tag.name))
        }))}
        trigger={
          <button
            type="button"
            aria-label={`Add a tag to ${label}`}
            className={addButtonClass}
          >
            <Plus className="size-3" />
            Tag
          </button>
        }
      />
    </div>
  );
}

type ActivityGroup = "any" | "messaged" | "quiet" | "never";
const groupOf = (activity: ContactActivity | null): ActivityGroup =>
  !activity
    ? "any"
    : activity === "never"
      ? "never"
      : activity.startsWith("quiet")
        ? "quiet"
        : "messaged";

function ActivityField({
  value,
  onChange
}: {
  value: ContactActivity | null;
  onChange: (value: ContactActivity | null) => void;
}) {
  const group = groupOf(value);
  // The days stay as picked when switching between the two kinds.
  const [messaged, setMessaged] = useState<ContactActivity>(
    group === "messaged" && value ? value : "messaged_30"
  );
  const [quiet, setQuiet] = useState<ContactActivity>(
    group === "quiet" && value ? value : "quiet_30"
  );
  const pick = (next: ActivityGroup) =>
    onChange(
      next === "any"
        ? null
        : next === "never"
          ? "never"
          : next === "messaged"
            ? messaged
            : quiet
    );
  const radio = (option: ActivityGroup, label: string, days?: ReactNode) => (
    <div className="flex min-h-9 items-center gap-2 text-sm">
      <label className="flex cursor-pointer items-center gap-2">
        <input
          type="radio"
          name="filter-activity"
          checked={group === option}
          onChange={() => pick(option)}
          className="size-4 accent-primary"
        />
        {label}
      </label>
      {days}
    </div>
  );
  const daysSelect = (
    kind: "messaged" | "quiet",
    current: ContactActivity,
    setCurrent: (value: ContactActivity) => void
  ) => (
    <Select
      value={current}
      onValueChange={(next) => {
        setCurrent(next as ContactActivity);
        onChange(next as ContactActivity);
      }}
    >
      <SelectTrigger
        size="sm"
        aria-label={kind === "messaged" ? "Messaged in the last" : "Quiet for"}
        className="h-7 bg-white px-2 text-sm"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {(kind === "messaged" ? MESSAGED_DAYS : QUIET_DAYS).map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {kind === "messaged"
              ? `${option.days} days`
              : `${option.days}+ days`}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  return (
    <div role="radiogroup" aria-label="When they last messaged">
      {radio("any", "Any time")}
      {radio(
        "messaged",
        "Messaged in the last",
        daysSelect("messaged", messaged, setMessaged)
      )}
      {radio("quiet", "Quiet for", daysSelect("quiet", quiet, setQuiet))}
      {radio("never", "Never messaged")}
    </div>
  );
}

function BroadcastField({
  rules,
  broadcasts,
  onChange
}: {
  rules: FilterRules;
  broadcasts: Broadcast[];
  onChange: (rules: FilterRules) => void;
}) {
  // A broadcast can be picked before its result; nothing applies until both.
  const [broadcastId, setBroadcastId] = useState(rules.broadcast?.id || "");
  const known = broadcasts.some((item) => item._id === broadcastId);
  return (
    <div className="space-y-2.5">
      <Select
        value={broadcastId || undefined}
        onValueChange={(id) => {
          setBroadcastId(id);
          if (rules.broadcast) {
            onChange({ ...rules, broadcast: { ...rules.broadcast, id } });
          }
        }}
      >
        <SelectTrigger aria-label="Which broadcast" className="w-full bg-white">
          <SelectValue placeholder="Choose a broadcast" />
        </SelectTrigger>
        <SelectContent>
          {!known && broadcastId && (
            <SelectItem value={broadcastId}>A broadcast</SelectItem>
          )}
          {broadcasts.map((item) => (
            <SelectItem key={item._id} value={item._id}>
              {broadcastOptionText(item)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div
        role="radiogroup"
        aria-label="Result"
        className="flex flex-wrap gap-1.5"
      >
        {BROADCAST_RESULTS.map((option) => {
          const isOn = rules.broadcast?.result === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={isOn}
              disabled={!broadcastId}
              onClick={() =>
                onChange({
                  ...rules,
                  broadcast: isOn
                    ? null
                    : { id: broadcastId, result: option.value }
                })
              }
              className={cn(
                "h-8 cursor-pointer rounded-full border px-3 text-xs transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
                isOn
                  ? "border-primary bg-primary/10 font-medium text-primary"
                  : "bg-white hover:border-foreground/30"
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The filters themselves, the same on Contacts and in an audience. */
export function FilterFields({
  rules,
  onChange,
  tags,
  ads,
  broadcasts,
  children
}: {
  rules: FilterRules;
  onChange: (rules: FilterRules) => void;
  tags: Tag[];
  ads: CampaignSource[];
  /** null: no broadcast access, so no Broadcast section. */
  broadcasts: Broadcast[] | null;
  /** Extra sections after these (Contacts adds the sending list). */
  children?: ReactNode;
}) {
  const tagCount = rules.tags.length + rules.tagsNone.length;
  const adCount = rules.adSourceIds.length;
  const firstAd = ads.find((ad) => ad.sourceId === rules.adSourceIds[0]);
  const adSummary =
    adCount === 0
      ? "Any ad"
      : adCount === 1
        ? firstAd?.label || "1 ad"
        : `${adCount} ads`;
  const broadcastSummary = rules.broadcast
    ? BROADCAST_RESULTS.find((item) => item.value === rules.broadcast?.result)
        ?.label || "Set"
    : "Any";
  const showAds = ads.length > 0 || adCount > 0;
  const showBroadcasts =
    broadcasts !== null && (broadcasts.length > 0 || Boolean(rules.broadcast));
  return (
    <div>
      <FilterSection
        title="Tags"
        summary={tagCount ? `${tagCount} chosen` : "Any"}
        isSet={tagCount > 0}
      >
        <div className="space-y-2">
          <TagRow
            label="Has"
            list="tags"
            rules={rules}
            tags={tags}
            onChange={onChange}
            matchControl={
              rules.tags.length > 1 ? (
                <Select
                  value={rules.tagMatch}
                  onValueChange={(value) =>
                    onChange({ ...rules, tagMatch: value as "any" | "all" })
                  }
                >
                  <SelectTrigger
                    size="sm"
                    aria-label="Has any or all"
                    className="h-7 bg-white px-2 text-sm"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">any of</SelectItem>
                    <SelectItem value="all">all of</SelectItem>
                  </SelectContent>
                </Select>
              ) : undefined
            }
          />
          <TagRow
            label="Doesn't have"
            list="tagsNone"
            rules={rules}
            tags={tags}
            onChange={onChange}
          />
        </div>
      </FilterSection>

      {showAds && (
        <FilterSection
          title="From an ad"
          summary={adSummary}
          isSet={adCount > 0}
        >
          <PickList
            label="Ads"
            placeholder="Find an ad"
            empty="No ad by that name."
            items={ads.map((ad) => ({
              value: ad.sourceId,
              label: ad.label,
              count: ad.subscriberCount,
              picked: rules.adSourceIds.includes(ad.sourceId),
              onPick: () =>
                onChange({
                  ...rules,
                  adSourceIds: rules.adSourceIds.includes(ad.sourceId)
                    ? rules.adSourceIds.filter((id) => id !== ad.sourceId)
                    : [...rules.adSourceIds, ad.sourceId]
                })
            }))}
            trigger={
              <button
                type="button"
                className="flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-md border bg-white px-3 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="truncate">{adSummary}</span>
                <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
              </button>
            }
          />
        </FilterSection>
      )}

      {showBroadcasts && (
        <FilterSection
          title="Broadcast"
          summary={broadcastSummary}
          isSet={Boolean(rules.broadcast)}
        >
          <BroadcastField
            rules={rules}
            broadcasts={broadcasts || []}
            onChange={onChange}
          />
        </FilterSection>
      )}

      <FilterSection
        title="Activity"
        summary={rules.activity ? activityText(rules.activity) : "Any time"}
        isSet={Boolean(rules.activity)}
      >
        <ActivityField
          value={rules.activity}
          onChange={(activity) => onChange({ ...rules, activity })}
        />
      </FilterSection>

      {children}
    </div>
  );
}

/**
 * The Filter button's panel: a popover on wider screens, a sheet from the
 * bottom on phones with "Show N" to close it. Filters apply as they change.
 */
export function FilterPanel({
  open,
  onOpenChange,
  trigger,
  count,
  noun,
  onClearAll,
  canClear,
  children
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactElement;
  /** How many match now; undefined while counting. */
  count?: number;
  noun: { one: string; many: string };
  onClearAll: () => void;
  canClear: boolean;
  /** The FilterFields. */
  children: ReactNode;
}) {
  const isWide = useMinWidth(640);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const clearButton = (
    <button
      type="button"
      onClick={onClearAll}
      disabled={!canClear}
      className="cursor-pointer text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline disabled:cursor-default disabled:opacity-0"
    >
      Clear all
    </button>
  );

  if (isWide) {
    // Inside a window (New broadcast), the menu stays within the area marked
    // data-popover-boundary: it flips up or shrinks and scrolls, instead of
    // spilling over the window's footer and lower edge.
    const boundary = open
      ? triggerRef.current?.closest("[data-popover-boundary]") || undefined
      : undefined;
    return (
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger asChild ref={triggerRef}>
          {trigger}
        </PopoverTrigger>
        <PopoverContent
          align="start"
          collisionBoundary={boundary}
          collisionPadding={8}
          aria-label="Filter"
          className="flex w-[400px] flex-col overflow-hidden p-0"
          style={{
            maxHeight:
              "min(600px, var(--radix-popover-content-available-height))"
          }}
        >
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
          <div className="flex items-center justify-between gap-3 border-t bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground">
            Every filter must match.
            {clearButton}
          </div>
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent side="bottom" showClose={false}>
        <div
          aria-hidden="true"
          className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-muted"
        />
        <div className="flex items-center justify-between gap-3 px-4 pt-2 pb-1">
          <SheetTitle className="font-heading text-lg font-semibold">
            Filter
          </SheetTitle>
          {clearButton}
        </div>
        <SheetDescription className="sr-only">
          Every filter must match.
        </SheetDescription>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        <div className="border-t p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <Button className="h-11 w-full" onClick={() => onOpenChange(false)}>
            {typeof count === "number"
              ? `Show ${formatCount(count)} ${count === 1 ? noun.one : noun.many}`
              : "Done"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
