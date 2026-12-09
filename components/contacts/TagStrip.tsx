import { Info, MoreHorizontal, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { Tag } from "@/client-api/types/tags.type";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { orderTags } from "@/lib/contacts";
import { formatCount } from "@/lib/displayFormat";
import { cn } from "@/lib/utils";

/**
 * The tags as filters, with how many contacts have each. Picking several
 * shows contacts with every one of them. The person's own tags come first,
 * with Edit and Delete in a menu that works on touch; Whatching's own tags
 * follow, marked, with what they mean and no menu. One row at first, with
 * "+N more" for the rest. Opened on a phone, the tags get the full width and
 * the buttons move below them.
 */
export function TagStrip({
  tags,
  selected,
  isLoading,
  canManage,
  onToggle,
  onEdit,
  onDelete,
  onAdd
}: {
  tags: Tag[];
  selected: string[];
  isLoading?: boolean;
  canManage: boolean;
  onToggle: (name: string) => void;
  onEdit: (tag: Tag) => void;
  onDelete: (tag: Tag) => void;
  onAdd?: () => void;
}) {
  const ordered = orderTags(tags);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  // How many chips wrap past the first row (the same open or closed).
  const [hiddenCount, setHiddenCount] = useState(0);
  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const measure = () => {
      const chips = Array.from(row.children) as HTMLElement[];
      const firstTop = chips[0]?.offsetTop ?? 0;
      setHiddenCount(chips.filter((chip) => chip.offsetTop > firstTop).length);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, [ordered.length, isLoading]);
  const firstHidden = ordered.length - hiddenCount;
  const isOnTag = (tag: Tag) =>
    selected.some((name) => name.toLowerCase() === tag.name.toLowerCase());
  const hiddenPicked = ordered.slice(firstHidden).filter(isOnTag).length;

  if (isLoading) {
    return (
      <div className="flex gap-2">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-8 w-20" />
        <Skeleton className="h-8 w-28" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex items-start gap-1.5",
        isExpanded && "max-sm:flex-col"
      )}
      aria-label="Filter by tag"
    >
      <div
        ref={rowRef}
        className={cn(
          // The padding keeps focus rings inside the clipped row.
          "-m-0.5 flex min-w-0 flex-1 flex-wrap items-center gap-1.5 p-0.5",
          isExpanded ? "max-sm:self-stretch" : "max-h-9 overflow-hidden"
        )}
      >
        {ordered.map((tag, index) => {
          const isOn = isOnTag(tag);
          return (
            <div
              key={tag.id}
              className={cn(
                "inline-flex h-8 max-w-full items-center rounded-full border bg-white text-sm transition-colors",
                isOn
                  ? "border-primary bg-primary/10 text-primary"
                  : "hover:bg-muted",
                // Out of sight and out of the tab order while closed.
                !isExpanded && index >= firstHidden && "invisible"
              )}
            >
              <button
                type="button"
                aria-pressed={isOn}
                onClick={() => onToggle(tag.name)}
                className={cn(
                  "inline-flex h-full min-w-0 cursor-pointer items-center gap-1.5 rounded-full pl-3 whitespace-nowrap focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  tag.addedByWhatching || !canManage ? "pr-3" : "pr-1"
                )}
              >
                <span className="truncate font-medium" title={tag.name}>
                  {tag.name}
                </span>
                {typeof tag.contactCount === "number" && (
                  <span
                    className={cn(
                      "shrink-0 text-xs",
                      isOn ? "text-primary" : "text-muted-foreground"
                    )}
                  >
                    {formatCount(tag.contactCount)}
                  </span>
                )}
              </button>
              {tag.addedByWhatching ? (
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      aria-label={`About ${tag.name}`}
                      className="-ml-1.5 mr-1 flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-white hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <Info className="size-3.5" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="w-64 text-sm" align="start">
                    <p className="text-xs font-medium text-muted-foreground">
                      Added by Whatching
                    </p>
                    <p className="mt-1">{tag.about || tag.name}</p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      You can add or remove it on a contact, but not delete it.
                    </p>
                  </PopoverContent>
                </Popover>
              ) : (
                canManage && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label={`Options for ${tag.name}`}
                        className="mr-1 flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-white hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        <MoreHorizontal className="size-3.5" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      <DropdownMenuItem onSelect={() => onEdit(tag)}>
                        Edit
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onSelect={() => onDelete(tag)}
                      >
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )
              )}
            </div>
          );
        })}
      </div>
      {(hiddenCount > 0 || isExpanded || onAdd) && (
        <div className="flex shrink-0 items-center gap-1.5">
          {(hiddenCount > 0 || isExpanded) && (
            <button
              type="button"
              aria-expanded={isExpanded}
              onClick={() => setIsExpanded((current) => !current)}
              className="inline-flex h-8 cursor-pointer items-center rounded-full px-2.5 text-sm font-medium whitespace-nowrap text-primary hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {isExpanded
                ? "Show fewer"
                : `+${formatCount(hiddenCount)} more${hiddenPicked ? ` (${hiddenPicked} picked)` : ""}`}
            </button>
          )}
          {onAdd && (
            <button
              type="button"
              onClick={onAdd}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-dashed px-3 text-sm whitespace-nowrap text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Plus className="size-3.5" />
              Add tag
            </button>
          )}
        </div>
      )}
    </div>
  );
}
