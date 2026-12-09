import { Archive, ArchiveRestore, Minus, Plus, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";

import type { Tag } from "@/client-api/types/tags.type";
import { TagPicker, WhatchingTagLabel } from "@/components/contacts/TagPicker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { formatCount } from "@/lib/displayFormat";

export type BulkTagMode = "add_tags" | "remove_tags";

const contactsWord = (count: number) =>
  `${formatCount(count)} contact${count === 1 ? "" : "s"}`;

/** Choose the tags to add to (or take off) the selected contacts. */
export function BulkTagDialog({
  mode,
  count,
  tags,
  isSaving,
  onOpenChange,
  onConfirm,
  onCreateTag,
  isCreatingTag
}: {
  mode: BulkTagMode | null;
  count: number;
  tags: Tag[];
  isSaving: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (tags: string[]) => void;
  onCreateTag?: (name: string) => Promise<unknown>;
  isCreatingTag?: boolean;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => {
    if (mode) setPicked([]);
  }, [mode]);
  const isAdd = mode === "add_tags";
  const tagByName = new Map(tags.map((tag) => [tag.name.toLowerCase(), tag]));

  return (
    <Dialog open={Boolean(mode)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isAdd
              ? `Add tags to ${contactsWord(count)}`
              : `Remove tags from ${contactsWord(count)}`}
          </DialogTitle>
          <DialogDescription>
            {isAdd
              ? "Pick tags, or type a new one to create it."
              : "Pick the tags to take off."}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-1.5">
          {picked.map((name) => (
            <span
              key={name}
              className="inline-flex items-center gap-1 rounded-sm bg-muted py-0.5 pr-0.5 pl-2 text-sm"
            >
              {name}
              {tagByName.get(name.toLowerCase())?.addedByWhatching && (
                <WhatchingTagLabel className="bg-white" />
              )}
              <button
                type="button"
                aria-label={`Don't use ${name}`}
                onClick={() =>
                  setPicked((current) =>
                    current.filter((item) => item !== name)
                  )
                }
                className="flex size-5 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-white"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
          <TagPicker
            tags={tags}
            value={picked}
            onChange={setPicked}
            onCreate={isAdd ? onCreateTag : undefined}
            isCreating={isCreatingTag}
            trigger={
              <Button type="button" variant="outline" size="sm">
                <Plus className="size-3.5" />
                {picked.length ? "Change" : "Choose tags"}
              </Button>
            }
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!picked.length}
            isLoading={isSaving}
            onClick={() => onConfirm(picked)}
          >
            {isAdd ? "Add" : "Remove"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * While contacts are ticked: how many, the actions, and (when every row
 * shown is ticked) "Select all N matching". Sits at the bottom of the
 * screen so it's in reach on a phone.
 */
export function BulkBar({
  count,
  allMatching,
  canSelectAllMatching,
  totalMatching,
  onSelectAllMatching,
  onAddTags,
  onRemoveTags,
  onDelete,
  onSetAside,
  onBringBack,
  onClear
}: {
  count: number;
  allMatching: boolean;
  canSelectAllMatching: boolean;
  totalMatching: number;
  onSelectAllMatching: () => void;
  onAddTags: () => void;
  onRemoveTags: () => void;
  onDelete: () => void;
  /** The Contacts tab: set the ticked contacts aside (contact limit). */
  onSetAside?: () => void;
  /** The Set aside tab: bring the ticked contacts back. */
  onBringBack?: () => void;
  onClear: () => void;
}) {
  if (count === 0) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 px-3 pb-3 lg:pl-[calc(72px+0.75rem)]">
      <div
        role="region"
        aria-label="Selected contacts"
        className="mx-auto flex max-w-3xl flex-col gap-2 rounded-xl border bg-white p-2.5 shadow-lg sm:flex-row sm:items-center"
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 px-1.5 text-sm">
          <span className="font-semibold">
            {allMatching
              ? `All ${formatCount(count)} matching selected`
              : `${formatCount(count)} selected`}
          </span>
          {canSelectAllMatching && !allMatching && (
            <button
              type="button"
              onClick={onSelectAllMatching}
              className="cursor-pointer font-medium text-primary hover:underline"
            >
              Select all {formatCount(totalMatching)} matching
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="outline" onClick={onAddTags}>
            <Plus className="size-4" />
            Add tag
          </Button>
          <Button size="sm" variant="outline" onClick={onRemoveTags}>
            <Minus className="size-4" />
            Remove tag
          </Button>
          {onSetAside && (
            <Button size="sm" variant="outline" onClick={onSetAside}>
              <Archive className="size-4" />
              Set aside
            </Button>
          )}
          {onBringBack && (
            <Button size="sm" variant="outline" onClick={onBringBack}>
              <ArchiveRestore className="size-4" />
              Bring back
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={onDelete}
          >
            <Trash2 className="size-4" />
            Delete
          </Button>
          <Button size="sm" variant="ghost" onClick={onClear}>
            Clear
          </Button>
        </div>
      </div>
    </div>
  );
}
