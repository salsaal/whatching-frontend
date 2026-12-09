import { Check, Loader2, Plus, Search } from "lucide-react";
import { ReactNode, useMemo, useState } from "react";

import type { Tag } from "@/client-api/types/tags.type";
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from "@/components/ui/popover";
import { orderTags } from "@/lib/contacts";
import { cn } from "@/lib/utils";

/** "Added by Whatching", small, next to a tag Whatching adds itself. */
export function WhatchingTagLabel({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "rounded-sm bg-slate-100 px-1 py-px text-[10px] font-medium whitespace-nowrap text-slate-600",
        className
      )}
    >
      Added by Whatching
    </span>
  );
}

/**
 * Pick tags from the workspace's list, or type a new one and create it.
 * Whatching's own tags can be picked like any other.
 */
export function TagPicker({
  tags,
  value,
  onChange,
  onCreate,
  trigger,
  align = "start",
  isCreating = false,
  hint
}: {
  tags: Tag[];
  value: string[];
  onChange: (names: string[]) => void;
  /** Creates the tag; it's then added to the picked ones. */
  onCreate?: (name: string) => Promise<unknown>;
  trigger: ReactNode;
  align?: "start" | "end";
  isCreating?: boolean;
  /** A line under a tag, e.g. what adding it does to drips. */
  hint?: (name: string) => string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const term = query.trim();
  const ordered = useMemo(() => orderTags(tags), [tags]);
  const shown = term
    ? ordered.filter((tag) =>
        tag.name.toLowerCase().includes(term.toLowerCase())
      )
    : ordered;
  const exists = tags.some(
    (tag) => tag.name.toLowerCase() === term.toLowerCase()
  );
  const isPicked = (name: string) =>
    value.some((item) => item.toLowerCase() === name.toLowerCase());
  const toggle = (name: string) =>
    onChange(
      isPicked(name)
        ? value.filter((item) => item.toLowerCase() !== name.toLowerCase())
        : [...value, name]
    );

  const create = async () => {
    if (!onCreate || !term) return;
    await onCreate(term);
    onChange([...value, term]);
    setQuery("");
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align={align} className="w-72 p-0">
        <div className="relative border-b">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && term && !exists && onCreate) {
                event.preventDefault();
                void create();
              }
            }}
            placeholder={onCreate ? "Find or create a tag" : "Find a tag"}
            aria-label={onCreate ? "Find or create a tag" : "Find a tag"}
            className="h-10 w-full bg-transparent pr-3 pl-9 text-sm outline-none"
          />
        </div>
        <div
          className="max-h-64 overflow-y-auto p-1"
          role="listbox"
          aria-multiselectable
        >
          {shown.map((tag) => {
            const picked = isPicked(tag.name);
            const tagHint = !picked && hint ? hint(tag.name) : "";
            return (
              <button
                key={tag.id}
                type="button"
                role="option"
                aria-selected={picked}
                onClick={() => toggle(tag.name)}
                className="flex w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
              >
                <span
                  className={cn(
                    "flex size-4 shrink-0 items-center justify-center rounded-[4px] border",
                    picked &&
                      "border-primary bg-primary text-primary-foreground"
                  )}
                >
                  {picked && <Check className="size-3" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{tag.name}</span>
                  {tagHint && (
                    <span className="block text-xs text-amber-800">
                      {tagHint}
                    </span>
                  )}
                </span>
                {tag.addedByWhatching && <WhatchingTagLabel />}
              </button>
            );
          })}
          {!shown.length && !term && (
            <p className="px-2 py-3 text-sm text-muted-foreground">
              No tags yet.
            </p>
          )}
          {term && !exists && onCreate && (
            <button
              type="button"
              onClick={() => void create()}
              disabled={isCreating}
              className="flex w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm font-medium text-primary hover:bg-muted disabled:opacity-60"
            >
              {isCreating ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Plus className="size-4" />
              )}
              Create &quot;{term}&quot;
            </button>
          )}
          {term && !exists && !onCreate && !shown.length && (
            <p className="px-2 py-3 text-sm text-muted-foreground">
              No tag called &quot;{term}&quot;.
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
