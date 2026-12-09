import { useInfiniteQuery } from "@tanstack/react-query";
import { Search, SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";

import { getAllSubscribers } from "@/client-api/functions/subscribers";
import { BroadcastAudience } from "@/client-api/types/broadcasts.type";
import { Subscriber } from "@/client-api/types/subscribers.type";
import {
  FilterChip,
  FilterFields,
  FilterPanel,
  useFilterSources
} from "@/components/contacts/ContactFilterPanel";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import {
  clearRule,
  emptyRules,
  type FilterRules,
  hasRules,
  ruleChips,
  rulesFromAudienceFilter,
  rulesToAudienceFilter
} from "@/lib/contactFilters";
import { whatsappContactLine, whatsappContactName } from "@/lib/inbox";
import { cn } from "@/lib/utils";

export { EMPTY_AUDIENCE } from "@/lib/broadcastAudience";

/**
 * The Specific people list: a searchable page of contacts, loaded only in
 * that mode. Filtered loads what it needs when its panel opens.
 */
export function useAudienceSources(
  audience: BroadcastAudience,
  enabled: boolean
) {
  const { can } = useCurrentMembership();
  const [contactSearch, setContactSearch] = useState("");

  const {
    data: contactsData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage
  } = useInfiniteQuery({
    queryKey: ["broadcast-subscribers", contactSearch],
    queryFn: ({ pageParam }) =>
      getAllSubscribers({
        channel: "whatsapp",
        page: pageParam,
        limit: 50,
        q: contactSearch,
        broadcastEligibility: "eligible"
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.pagination.page < lastPage.pagination.totalPages
        ? lastPage.pagination.page + 1
        : undefined,
    enabled: enabled && audience.mode === "specific" && can("contacts:view")
  });
  const contacts = useMemo(
    () =>
      Array.from(
        new Map(
          (contactsData?.pages || [])
            .flatMap((page) => page.data.subscribers || [])
            .map((contact) => [contact._id, contact])
        ).values()
      ),
    [contactsData?.pages]
  );

  return {
    contacts,
    contactSearch,
    setContactSearch,
    fetchMoreContacts: fetchNextPage,
    hasMoreContacts: hasNextPage,
    isFetchingMoreContacts: isFetchingNextPage
  };
}

export type AudienceSources = ReturnType<typeof useAudienceSources>;

const toggleInList = (list: string[] = [], value: string) =>
  list.includes(value)
    ? list.filter((item) => item !== value)
    : [...list, value];

const contactName = (contact: Subscriber) => whatsappContactName(contact);

/**
 * Everyone / Filtered / Specific people. Filtered is the same Filter panel
 * as Contacts. Shared by the broadcast wizard and the drip start and
 * add-people dialogs.
 */
export function AudiencePicker({
  audience,
  onChange,
  sources,
  count
}: {
  audience: BroadcastAudience;
  onChange: (update: (current: BroadcastAudience) => BroadcastAudience) => void;
  sources: AudienceSources;
  /** How many the audience reaches now, for the phone sheet's button. */
  count?: number;
}) {
  const {
    contacts,
    contactSearch,
    setContactSearch,
    fetchMoreContacts,
    hasMoreContacts,
    isFetchingMoreContacts
  } = sources;
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const rules = useMemo(
    () => rulesFromAudienceFilter(audience.filter),
    [audience.filter]
  );
  const setRules = (next: FilterRules) =>
    onChange((current) => ({
      ...current,
      filter: rulesToAudienceFilter(next)
    }));
  const filterSources = useFilterSources(
    rules,
    isFilterOpen && audience.mode === "filter"
  );
  const chips = ruleChips(rules, {
    adName: filterSources.adName,
    broadcastName: filterSources.broadcastName
  });

  return (
    <>
      <div
        role="radiogroup"
        aria-label="Who gets it"
        className="flex gap-1 rounded-md bg-muted p-1"
      >
        {(
          [
            ["all", "Everyone"],
            ["filter", "Filtered"],
            ["specific", "Specific people"]
          ] as const
        ).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={audience.mode === mode}
            onClick={() => {
              onChange((current) => ({ ...current, mode }));
              // Filtered with nothing chosen yet: straight to the filters.
              if (mode === "filter" && !hasRules(rules)) setIsFilterOpen(true);
            }}
            className={cn(
              "flex-auto cursor-pointer rounded-sm px-2 py-2 text-sm font-medium whitespace-nowrap transition",
              audience.mode === mode
                ? "bg-white text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {audience.mode === "filter" && (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((chip) => (
            <FilterChip
              key={chip.key}
              label={chip.label}
              onRemove={() => setRules(clearRule(rules, chip.key))}
            />
          ))}
          <FilterPanel
            open={isFilterOpen}
            onOpenChange={setIsFilterOpen}
            count={chips.length ? count : undefined}
            noun={{ one: "person", many: "people" }}
            onClearAll={() => setRules(emptyRules())}
            canClear={chips.length > 0}
            trigger={
              <Button variant="outline" size="sm" className="h-7 bg-white">
                <SlidersHorizontal className="size-3.5" />
                {chips.length ? "Edit filters" : "Choose filters"}
              </Button>
            }
          >
            <FilterFields
              rules={rules}
              onChange={setRules}
              tags={filterSources.tags}
              ads={filterSources.ads}
              broadcasts={filterSources.broadcasts}
            />
          </FilterPanel>
        </div>
      )}

      {audience.mode === "specific" && (
        <div className="rounded-lg border">
          <div className="flex items-center gap-2 border-b p-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={contactSearch}
                onChange={(event) => setContactSearch(event.target.value)}
                placeholder="Search name or phone"
                className="h-9 pl-9"
              />
            </div>
            <span className="shrink-0 px-2 text-xs text-muted-foreground">
              {audience.subscriberIds?.length || 0} selected
            </span>
          </div>
          <div className="max-h-64 overflow-y-auto p-1">
            {contacts.map((contact) => (
              <label
                key={contact._id}
                className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-muted/60"
              >
                <Checkbox
                  checked={audience.subscriberIds?.includes(contact._id)}
                  onCheckedChange={() =>
                    onChange((current) => ({
                      ...current,
                      subscriberIds: toggleInList(
                        current.subscriberIds,
                        contact._id
                      )
                    }))
                  }
                />
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {contactName(contact)}
                  </span>
                  {whatsappContactLine(contact) &&
                    whatsappContactLine(contact) !== contactName(contact) && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {whatsappContactLine(contact)}
                      </span>
                    )}
                </span>
              </label>
            ))}
            {!contacts.length && (
              <p className="p-4 text-center text-sm text-muted-foreground">
                No eligible contacts found.
              </p>
            )}
            {hasMoreContacts && (
              <Button
                variant="ghost"
                size="sm"
                className="w-full"
                isLoading={isFetchingMoreContacts}
                onClick={() => fetchMoreContacts()}
              >
                Load more
              </Button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
