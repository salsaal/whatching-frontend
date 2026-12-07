import { Info, MoreHorizontal, Plus } from "lucide-react";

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
 * follow, marked, with what they mean and no menu.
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
      className="flex flex-wrap items-center gap-1.5"
      aria-label="Filter by tag"
    >
      {orderTags(tags).map((tag) => {
        const isOn = selected.some(
          (name) => name.toLowerCase() === tag.name.toLowerCase()
        );
        return (
          <div
            key={tag.id}
            className={cn(
              "inline-flex h-8 items-center rounded-full border bg-white text-sm transition-colors",
              isOn
                ? "border-primary bg-primary/10 text-primary"
                : "hover:bg-muted"
            )}
          >
            <button
              type="button"
              aria-pressed={isOn}
              onClick={() => onToggle(tag.name)}
              className={cn(
                "inline-flex h-full cursor-pointer items-center gap-1.5 rounded-full pl-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                tag.addedByWhatching || !canManage ? "pr-3" : "pr-1"
              )}
            >
              <span className="font-medium">{tag.name}</span>
              {typeof tag.contactCount === "number" && (
                <span
                  className={cn(
                    "text-xs",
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
                    className="-ml-1.5 mr-1 flex size-6 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-white hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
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
                      className="mr-1 flex size-6 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-white hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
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
      {onAdd && (
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-dashed px-3 text-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Plus className="size-3.5" />
          Add tag
        </button>
      )}
    </div>
  );
}
