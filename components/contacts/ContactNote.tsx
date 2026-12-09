import { Pencil, Plus } from "lucide-react";
import { useState } from "react";

import type { ContactNote } from "@/client-api/types/chat.type";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";

/** A note is up to this long (the server's limit too). */
export const CONTACT_NOTE_MAX = 2000;

const shortDate = (value?: string | null) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString("en-IN", { day: "numeric", month: "short" })
    : "";
};

/** "Edited by Olivia, 3 Dec", "Edited by you, 3 Dec", or "Edited 3 Dec". */
export const noteEditedLine = (
  note?: ContactNote | null,
  currentUserId?: string | null
) => {
  if (!note?.text) return "";
  const by = note.updatedBy;
  const byId = typeof by === "string" ? by : by?._id;
  const name =
    byId && currentUserId && byId === currentUserId
      ? "you"
      : typeof by === "object" && by?.name
        ? by.name
        : "";
  const day = shortDate(note.updatedAt);
  if (name) return day ? `Edited by ${name}, ${day}` : `Edited by ${name}`;
  return day ? `Edited ${day}` : "";
};

/**
 * The team's note on a contact: read, then Edit and Save. Only the team
 * sees it; it's never sent to the customer or given to the AI. Used in
 * the chat details (anyone who can reply) and on Contacts (Manage
 * contacts).
 */
export function ContactNoteBox({
  note,
  canEdit,
  onSave,
  isSaving = false,
  className
}: {
  note?: ContactNote | null;
  canEdit: boolean;
  /** Saves the text ("" removes the note); resolves once saved. */
  onSave: (text: string) => Promise<unknown>;
  isSaving?: boolean;
  className?: string;
}) {
  const currentUserId = useAuthStore((state) => state.user?._id);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const text = note?.text || "";
  const edited = noteEditedLine(note, currentUserId);

  const startEditing = () => {
    setDraft(text);
    setIsEditing(true);
  };
  const save = async () => {
    try {
      await onSave(draft.trim());
      setIsEditing(false);
    } catch {
      // The caller says what went wrong; the text stays to try again.
    }
  };

  if (isEditing) {
    const isTooLong = draft.length > CONTACT_NOTE_MAX;
    return (
      <div className={cn("space-y-2", className)}>
        <Textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="What the team should know about this contact"
          aria-label="Note"
          className="min-h-24 text-sm"
          autoFocus
        />
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              "text-xs",
              isTooLong ? "text-destructive" : "text-muted-foreground"
            )}
          >
            {draft.length.toLocaleString("en-IN")} /{" "}
            {CONTACT_NOTE_MAX.toLocaleString("en-IN")}
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isSaving}
              onClick={() => setIsEditing(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              isLoading={isSaving}
              disabled={isTooLong || draft.trim() === text.trim()}
              onClick={() => void save()}
            >
              Save
            </Button>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Only your team sees this.
        </p>
      </div>
    );
  }

  if (!text) {
    return canEdit ? (
      <button
        type="button"
        onClick={startEditing}
        className={cn(
          "inline-flex cursor-pointer items-center gap-1 rounded-sm border border-dashed px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground",
          className
        )}
      >
        <Plus className="size-3" />
        Add a note
      </button>
    ) : (
      <p className={cn("text-sm text-muted-foreground", className)}>
        No note yet.
      </p>
    );
  }

  return (
    <div className={cn("space-y-1", className)}>
      <p className="rounded-md bg-amber-50 px-3 py-2 text-sm whitespace-pre-wrap break-words text-amber-950">
        {text}
      </p>
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{edited || "Only your team sees this."}</span>
        {canEdit && (
          <button
            type="button"
            onClick={startEditing}
            className="inline-flex cursor-pointer items-center gap-1 font-medium text-primary hover:underline"
          >
            <Pencil className="size-3" />
            Edit
          </button>
        )}
      </div>
    </div>
  );
}
