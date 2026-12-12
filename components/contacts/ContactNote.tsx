import { Pencil, Plus } from "lucide-react";
import { useState } from "react";

import type { ContactNote } from "@/client-api/types/chat.type";
import {
  ContactCard,
  cardActionClass
} from "@/components/contacts/ContactCard";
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
 * The team's note on a contact, in its own card: read, then Edit (in the
 * heading) and Save. Only the team sees it; it's never sent to the
 * customer or given to the AI. Used in the chat details (anyone who can
 * reply) and on Contacts (Manage contacts).
 */
export function ContactNoteBox({
  note,
  canEdit,
  onSave,
  isSaving = false,
  startEditing: openInEditor = false,
  className
}: {
  note?: ContactNote | null;
  canEdit: boolean;
  /** Saves the text ("" removes the note); resolves once saved. */
  onSave: (text: string) => Promise<unknown>;
  isSaving?: boolean;
  /** Opens straight in the editor (the note button on a Contacts row). */
  startEditing?: boolean;
  className?: string;
}) {
  const currentUserId = useAuthStore((state) => state.user?._id);
  const text = note?.text || "";
  const [isEditing, setIsEditing] = useState(openInEditor && canEdit);
  const [draft, setDraft] = useState(openInEditor ? text : "");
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

  const action =
    canEdit && !isEditing ? (
      <button type="button" className={cardActionClass} onClick={startEditing}>
        {text ? (
          <Pencil aria-hidden className="size-3" />
        ) : (
          <Plus aria-hidden className="size-3" />
        )}
        {text ? "Edit" : "Add"}
      </button>
    ) : null;

  const isTooLong = draft.length > CONTACT_NOTE_MAX;
  return (
    <ContactCard title="Note" action={action} className={className}>
      {isEditing ? (
        <div className="space-y-2">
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
      ) : text ? (
        <>
          <p className="text-sm whitespace-pre-wrap break-words">{text}</p>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {edited ? `${edited} · ` : ""}Only your team sees this
          </p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">No note yet.</p>
      )}
    </ContactCard>
  );
}
