import { MessageCircle } from "lucide-react";
import Link from "next/link";

import type { Subscriber } from "@/client-api/types/subscribers.type";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import {
  BroadcastStatus,
  contactBroadcastStatus,
  contactSubtitle,
  contactTitle
} from "@/lib/contacts";
import { formatDateTime, formatRelative } from "@/lib/displayFormat";
import { canComeBackText } from "@/lib/contactLimit";
import { cn } from "@/lib/utils";

const toneClass: Record<BroadcastStatus["tone"], string> = {
  green: "bg-emerald-50 text-emerald-700",
  amber: "bg-amber-50 text-amber-800",
  grey: "bg-slate-100 text-slate-600"
};

export function BroadcastStatusPill({
  contact,
  className
}: {
  contact: Subscriber;
  className?: string;
}) {
  const status = contactBroadcastStatus(contact);
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        toneClass[status.tone],
        className
      )}
    >
      {status.label}
    </span>
  );
}

const lastActive = (contact: Subscriber) => {
  const value = contact.lastInteraction;
  if (!value) return { text: "–", title: undefined };
  const relative = formatRelative(value);
  return {
    text: relative === "Just now" ? "Just now" : relative,
    title: formatDateTime(value)
  };
};

/**
 * Open chat, from the row: their chats in the inbox (the newest opens), or
 * "No chats with … yet" with Send a template when there's none.
 */
function OpenChatLink({
  contact,
  name,
  className
}: {
  contact: Subscriber;
  name: string;
  className?: string;
}) {
  const hasChat = Boolean(contact.chat);
  return (
    <Link
      href={`/conversations?contact=${contact._id}`}
      onClick={(event) => event.stopPropagation()}
      aria-label={
        hasChat ? `Open chat with ${name}` : `No chat with ${name} yet`
      }
      title={hasChat ? "Open chat" : "No chat yet. Send a template"}
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        !hasChat && "opacity-50",
        className
      )}
    >
      <MessageCircle className="size-4" />
    </Link>
  );
}

function TagList({ tags, max }: { tags: string[]; max: number }) {
  if (!tags.length) return <span className="text-muted-foreground">–</span>;
  const shown = tags.slice(0, max);
  return (
    <span className="flex flex-wrap gap-1">
      {shown.map((tag) => (
        <span
          key={tag}
          className="inline-flex max-w-40 items-center truncate rounded-sm bg-muted px-1.5 py-0.5 text-xs"
          title={tag}
        >
          {tag}
        </span>
      ))}
      {tags.length > max && (
        <span className="px-1 py-0.5 text-xs text-muted-foreground">
          +{tags.length - max}
        </span>
      )}
    </span>
  );
}

/**
 * The contacts: a table from medium screens, a card each on phones. A row
 * (or card) opens the contact; the box ticks it for bulk actions.
 */
export function ContactsList({
  contacts,
  selectedIds,
  allSelected,
  isLoading,
  canSelect,
  onToggle,
  onToggleAll,
  onOpen
}: {
  contacts: Subscriber[];
  selectedIds: string[];
  /** Every matching contact is selected, loaded or not. */
  allSelected: boolean;
  isLoading: boolean;
  canSelect: boolean;
  onToggle: (id: string) => void;
  onToggleAll: () => void;
  onOpen: (contact: Subscriber) => void;
}) {
  const isTicked = (id: string) => allSelected || selectedIds.includes(id);
  const pageTicked =
    contacts.length > 0 && contacts.every((contact) => isTicked(contact._id));

  if (isLoading) {
    return (
      <div className="space-y-3 p-4">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="flex items-center gap-4">
            <Skeleton className="size-4" />
            <Skeleton className="h-5 w-48" />
            <Skeleton className="hidden h-5 flex-1 md:block" />
            <Skeleton className="h-5 w-20" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <>
      {/* Medium screens and up */}
      <table className="hidden w-full text-sm md:table">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th className="w-12 px-4 py-3">
              {canSelect && (
                <Checkbox
                  aria-label="Select everyone shown"
                  checked={pageTicked}
                  onCheckedChange={onToggleAll}
                />
              )}
            </th>
            <th className="px-2 py-3 font-medium">Name</th>
            <th className="px-2 py-3 font-medium">Tags</th>
            <th className="px-2 py-3 font-medium">Broadcasts</th>
            <th className="px-2 py-3 text-right font-medium">Last message</th>
            <th className="w-12 px-2 py-3">
              <span className="sr-only">Open chat</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {contacts.map((contact) => {
            const title = contactTitle(contact);
            const subtitle = contactSubtitle(contact);
            const active = lastActive(contact);
            return (
              <tr
                key={contact._id}
                className={cn(
                  "group cursor-pointer border-b last:border-b-0 hover:bg-muted/40",
                  isTicked(contact._id) && "bg-primary/5"
                )}
                onClick={() => onOpen(contact)}
              >
                <td
                  className="px-4 py-3"
                  onClick={(event) => event.stopPropagation()}
                >
                  {canSelect && (
                    <Checkbox
                      aria-label={`Select ${title || "contact"}`}
                      checked={isTicked(contact._id)}
                      onCheckedChange={() => onToggle(contact._id)}
                    />
                  )}
                </td>
                <td className="max-w-72 px-2 py-3">
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpen(contact);
                    }}
                    className="block max-w-full cursor-pointer truncate text-left font-medium group-hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    {title || (
                      <span className="font-normal text-muted-foreground">
                        No name
                      </span>
                    )}
                  </button>
                  {subtitle && (
                    <p className="truncate text-xs text-muted-foreground">
                      {subtitle}
                    </p>
                  )}
                </td>
                <td className="px-2 py-3">
                  <TagList tags={contact.tags || []} max={3} />
                </td>
                <td className="px-2 py-3">
                  <BroadcastStatusPill contact={contact} />
                  {contact.setAside && (
                    <span className="mt-1 block text-[11px] text-muted-foreground">
                      {canComeBackText(contact.setAside)}
                    </span>
                  )}
                </td>
                <td
                  className="px-2 py-3 text-right whitespace-nowrap text-muted-foreground"
                  title={active.title}
                >
                  {active.text}
                </td>
                <td className="px-2 py-1.5 text-right">
                  <OpenChatLink
                    contact={contact}
                    name={title || "this contact"}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Phones: a card per contact */}
      <ul className="divide-y md:hidden">
        {contacts.map((contact) => {
          const title = contactTitle(contact);
          const subtitle = contactSubtitle(contact);
          const active = lastActive(contact);
          return (
            <li
              key={contact._id}
              className={cn(
                "flex gap-3 px-4 py-3",
                isTicked(contact._id) && "bg-primary/5"
              )}
            >
              {canSelect && (
                <Checkbox
                  aria-label={`Select ${title || "contact"}`}
                  className="mt-0.5"
                  checked={isTicked(contact._id)}
                  onCheckedChange={() => onToggle(contact._id)}
                />
              )}
              <button
                type="button"
                onClick={() => onOpen(contact)}
                className="min-w-0 flex-1 cursor-pointer text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-medium">
                    {title || (
                      <span className="font-normal text-muted-foreground">
                        No name
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {active.text}
                  </span>
                </span>
                {subtitle && (
                  <span className="block truncate text-xs text-muted-foreground">
                    {subtitle}
                  </span>
                )}
                <span className="mt-1.5 flex flex-wrap items-center gap-1">
                  <BroadcastStatusPill contact={contact} />
                  {contact.setAside && (
                    <span className="text-[11px] text-muted-foreground">
                      {canComeBackText(contact.setAside)}
                    </span>
                  )}
                  {(contact.tags || []).length > 0 && (
                    <TagList tags={contact.tags} max={2} />
                  )}
                </span>
              </button>
              <OpenChatLink
                contact={contact}
                name={title || "this contact"}
                className="-mr-2 self-center"
              />
            </li>
          );
        })}
      </ul>
    </>
  );
}
