import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import {
  Archive,
  MessageSquareText,
  MoreHorizontal,
  Pencil,
  Plus,
  Send,
  Trash2
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { getSubscriberCampaignTouches } from "@/client-api/functions/campaigns";
import { getConversations } from "@/client-api/functions/chat";
import {
  addSubscriberTags,
  getSubscriberById,
  removeSubscriberTag,
  updateSubscriber
} from "@/client-api/functions/subscribers";
import type { Subscriber } from "@/client-api/types/subscribers.type";
import type { Tag } from "@/client-api/types/tags.type";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { useTagEffectHint } from "@/hooks/useTagEffects";
import { TagPicker } from "@/components/contacts/TagPicker";
import {
  ContactCard,
  TagChip,
  cardActionClass
} from "@/components/contacts/ContactCard";
import { ContactSummary } from "@/components/contacts/ContactSummary";
import {
  SET_ASIDE_HINT,
  useSetAside
} from "@/components/contacts/SetAsideControl";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle
} from "@/components/ui/sheet";
import { contactSubtitle, contactTitle } from "@/lib/contacts";
import { customFieldRows, storeOptInText } from "@/lib/contactText";
import {
  formatDate,
  formatDateTime,
  formatRelative,
  getInitials
} from "@/lib/displayFormat";
import { formatPhoneNumber } from "@/lib/inbox";

/** A label and its value, a row of the Details card. */
function DetailRow({
  label,
  children
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 border-t border-border/70 py-3">
      <dt className="truncate text-[13px] text-muted-foreground" title={label}>
        {label}
      </dt>
      <dd className="min-w-0 text-sm">{children}</dd>
    </div>
  );
}

/**
 * One contact, in a panel on the right (full screen on phones): who they
 * are, tags (changed in place), whether broadcasts and offers reach them
 * and why, where they came from, their last message, and Open chat.
 */
export function ContactPanel({
  contact,
  open,
  onOpenChange,
  tags,
  canManage,
  onEdit,
  onDelete,
  onCreateTag,
  isCreatingTag
}: {
  contact: Subscriber | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tags: Tag[];
  canManage: boolean;
  onEdit: (contact: Subscriber) => void;
  onDelete: (contact: Subscriber) => void;
  onCreateTag?: (name: string) => Promise<unknown>;
  isCreatingTag?: boolean;
}) {
  const queryClient = useQueryClient();
  const { can } = useCurrentMembership();
  const subscriberId = contact?._id;
  const [contactTags, setContactTags] = useState<string[]>([]);
  useEffect(() => setContactTags(contact?.tags || []), [contact?.tags]);

  // Their chats, newest first: one per channel and number.
  const { data: chatsData, isLoading: isChatsLoading } = useQuery({
    queryKey: ["contact-chats", subscriberId],
    queryFn: () => getConversations({ subscriberId, limit: 5 }),
    enabled: open && Boolean(subscriberId)
  });
  const chats = chatsData?.data.conversations || [];
  const latestChat = chats[0];

  // The contact itself, for the team's note (list rows don't carry it).
  const { data: contactData } = useQuery({
    queryKey: ["subscriber", subscriberId],
    queryFn: () => getSubscriberById(subscriberId as string),
    enabled: open && Boolean(subscriberId)
  });
  const note = contactData?.data.subscriber.note;
  const { mutateAsync: saveNote, isPending: isSavingNote } = useMutation({
    mutationFn: (text: string) =>
      updateSubscriber({
        subscriberId: subscriberId as string,
        payload: { note: text || null }
      }),
    meta: { showToast: false },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["subscriber", subscriberId]
        }),
        queryClient.invalidateQueries({ queryKey: ["conversation-context"] })
      ]);
    },
    onError: (error: AxiosError<{ message?: string }>) => {
      toast.error(
        error.response?.data?.message ||
          "The note couldn't be saved. Please try again."
      );
    }
  });

  // "Starts the drip “Welcome series”" under a tag in the picker.
  const tagHint = useTagEffectHint(open && canManage);

  const { data: touchesData } = useQuery({
    queryKey: ["subscriber-campaign-touches", subscriberId],
    queryFn: () => getSubscriberCampaignTouches(subscriberId as string),
    enabled: open && Boolean(subscriberId)
  });
  const adSources = touchesData?.data.campaignSources || [];

  const { mutate: changeTags, isPending: isSavingTags } = useMutation({
    mutationFn: async (next: string[]) => {
      if (!subscriberId) return;
      const before = contact?.tags || [];
      const added = next.filter((tag) => !before.includes(tag));
      const removed = before.filter((tag) => !next.includes(tag));
      if (added.length) await addSubscriberTags({ subscriberId, tags: added });
      for (const tag of removed)
        await removeSubscriberTag({ subscriberId, tag });
    },
    meta: { showToast: false },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subscribers"] });
      queryClient.invalidateQueries({ queryKey: ["contact-tags"] });
    },
    onError: (error) => {
      setContactTags(contact?.tags || []);
      toast.error(
        (error as AxiosError<{ message?: string }>).response?.data?.message ||
          "The tags couldn't be saved. Please try again."
      );
    }
  });
  const setTags = (next: string[]) => {
    setContactTags(next);
    changeTags(next);
  };

  // Set aside (from the ⋯ menu); Bring back is in Broadcasts and drips.
  const setAside = useSetAside({
    _id: contact?._id || "",
    broadcastEligibilityMode:
      contactData?.data.subscriber?.broadcastEligibilityMode ??
      contact?.broadcastEligibilityMode
  });

  if (!contact) return null;
  const title = contactTitle(contact) || "No name";
  const subtitle = contactSubtitle(contact);
  // The contact as loaded on its own (note, latest status), else the row.
  const fullContact = { ...contact, ...contactData?.data.subscriber };
  const customFields = customFieldRows(contact.metadata);
  const tagByName = new Map(tags.map((tag) => [tag.name.toLowerCase(), tag]));
  // "Your store (order) · Diwali sale ad"
  const cameFrom = [
    (storeOptInText(contact.optInSource) || "")
      .replace(/^Added from your/, "Your")
      .replace(/^Added /, ""),
    ...adSources.map((item) => `${item.label} ad`)
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent aria-describedby={undefined}>
        <div className="border-b px-5 pt-5 pb-4 pr-12">
          <div className="flex items-center gap-3">
            <div
              aria-hidden
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-[15px] font-semibold text-primary"
            >
              {getInitials(title) || "?"}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-0.5">
                <SheetTitle className="truncate font-heading text-lg leading-6 font-semibold">
                  {title}
                </SheetTitle>
                {canManage && (
                  <button
                    type="button"
                    aria-label="Edit contact"
                    onClick={() => onEdit(contact)}
                    className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <Pencil className="size-3.5" />
                  </button>
                )}
              </div>
              {subtitle && (
                <SheetDescription className="truncate text-[13px] text-muted-foreground">
                  {subtitle}
                </SheetDescription>
              )}
            </div>
          </div>
          <div className="mt-3.5 flex flex-wrap gap-2">
            {latestChat ? (
              <Button asChild>
                <Link href={`/conversations?contact=${contact._id}`}>
                  <MessageSquareText className="size-4" />
                  Open chat
                </Link>
              </Button>
            ) : (
              !isChatsLoading &&
              contact.phoneNumber &&
              can("templates:send") && (
                <Button asChild>
                  <Link href={`/conversations?startWith=${contact._id}`}>
                    <Send className="size-4" />
                    Send a template
                  </Link>
                </Button>
              )
            )}
            {canManage && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="size-9"
                    aria-label="More"
                  >
                    <MoreHorizontal className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64">
                  {contact.phoneNumber && !setAside.isSetAside && (
                    <>
                      <DropdownMenuItem
                        className="items-start"
                        disabled={setAside.isPending}
                        onSelect={setAside.toggle}
                      >
                        <Archive className="mt-0.5 size-4" />
                        <span>
                          <span className="block">Set aside</span>
                          <span className="block text-xs text-muted-foreground">
                            {SET_ASIDE_HINT}
                          </span>
                        </span>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                    </>
                  )}
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => onDelete(contact)}
                  >
                    <Trash2 className="size-4" />
                    Delete contact
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-background p-4">
          <ContactSummary
            note={note}
            canEditNote={canManage}
            onSaveNote={saveNote}
            isSavingNote={isSavingNote}
            contact={fullContact}
            canManage={canManage}
            canSeeDrips={can("broadcasts:manage")}
            tags={
              <ContactCard
                title="Tags"
                action={
                  canManage ? (
                    <TagPicker
                      tags={tags}
                      value={contactTags}
                      onChange={setTags}
                      onCreate={onCreateTag}
                      isCreating={isCreatingTag}
                      hint={tagHint}
                      align="end"
                      trigger={
                        <button type="button" className={cardActionClass}>
                          <Plus aria-hidden className="size-3" />
                          Add
                        </button>
                      }
                    />
                  ) : null
                }
              >
                {contactTags.length ? (
                  <div className="flex flex-wrap gap-1.5">
                    {contactTags.map((name) => (
                      <TagChip
                        key={name}
                        name={name}
                        isWhatching={Boolean(
                          tagByName.get(name.toLowerCase())?.addedByWhatching
                        )}
                        about={tagByName.get(name.toLowerCase())?.about}
                        disabled={isSavingTags}
                        onRemove={
                          canManage
                            ? () =>
                                setTags(
                                  contactTags.filter((item) => item !== name)
                                )
                            : undefined
                        }
                      />
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No tags yet.</p>
                )}
              </ContactCard>
            }
          >
            <ContactCard title="Details" rows>
              <dl>
                <DetailRow label="Last message">
                  {isChatsLoading ? (
                    <span className="text-muted-foreground">Loading…</span>
                  ) : latestChat ? (
                    <>
                      <span className="block truncate">
                        {latestChat.lastMessage || "No messages yet"}
                      </span>
                      <span
                        className="block text-xs text-muted-foreground"
                        title={formatDateTime(latestChat.lastMessageAt)}
                      >
                        {[
                          latestChat.lastMessageAt
                            ? formatRelative(latestChat.lastMessageAt)
                            : "",
                          latestChat.channel === "whatsapp" &&
                          latestChat.whatsappSender?.displayPhoneNumber
                            ? `on ${formatPhoneNumber(latestChat.whatsappSender.displayPhoneNumber)}`
                            : latestChat.channel === "instagram"
                              ? "on Instagram"
                              : ""
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">No chat yet</span>
                  )}
                </DetailRow>
                {customFields.map(([key, value]) => (
                  <DetailRow key={key} label={key}>
                    <span className="break-words">{value}</span>
                  </DetailRow>
                ))}
                {cameFrom && (
                  <DetailRow label="Came from">{cameFrom}</DetailRow>
                )}
                <DetailRow label="Added">
                  {formatDate(contact.createdAt)}
                </DetailRow>
              </dl>
            </ContactCard>
          </ContactSummary>
        </div>
      </SheetContent>
    </Sheet>
  );
}
