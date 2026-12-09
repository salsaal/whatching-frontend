import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import {
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  Send,
  Trash2,
  X
} from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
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
import { TagPicker, WhatchingTagLabel } from "@/components/contacts/TagPicker";
import {
  ContactSection,
  ContactSummary
} from "@/components/contacts/ContactSummary";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
  formatRelative
} from "@/lib/displayFormat";
import { formatPhoneNumber } from "@/lib/inbox";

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

  if (!contact) return null;
  const title = contactTitle(contact) || "No name";
  const subtitle = contactSubtitle(contact);
  // The contact as loaded on its own (note, latest status), else the row.
  const fullContact = { ...contact, ...contactData?.data.subscriber };
  const customFields = customFieldRows(contact.metadata);
  const tagByName = new Map(tags.map((tag) => [tag.name.toLowerCase(), tag]));
  // "Added 3 Dec · from your store (order) · Diwali sale (ads)"
  const addedLine = [
    `Added ${formatDate(contact.createdAt)}`,
    (storeOptInText(contact.optInSource) || "").replace(/^Added /, ""),
    ...adSources.map((item) => `${item.label} (ads)`)
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent aria-describedby={undefined}>
        <div className="border-b px-5 pt-5 pb-4 pr-12">
          <div className="flex min-w-0 items-center gap-1">
            <SheetTitle className="truncate font-heading text-xl font-semibold">
              {title}
            </SheetTitle>
            {canManage && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-7 shrink-0 text-muted-foreground"
                aria-label="Edit contact"
                tooltip="Edit contact"
                onClick={() => onEdit(contact)}
              >
                <Pencil className="size-3.5" />
              </Button>
            )}
          </div>
          {subtitle && (
            <SheetDescription className="mt-0.5 truncate text-sm text-muted-foreground">
              {subtitle}
            </SheetDescription>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {latestChat ? (
              <Button asChild size="sm">
                <Link href={`/conversations?contact=${contact._id}`}>
                  <MessageCircle className="size-4" />
                  Open chat
                </Link>
              </Button>
            ) : (
              !isChatsLoading &&
              contact.phoneNumber && (
                <Button asChild size="sm">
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
                    className="size-8"
                    aria-label="More"
                  >
                    <MoreHorizontal className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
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

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <ContactSummary
            note={note}
            canEditNote={canManage}
            onSaveNote={saveNote}
            isSavingNote={isSavingNote}
            contact={fullContact}
            canManage={canManage}
            canSeeDrips={can("broadcasts:manage")}
            tags={
              <div className="flex flex-wrap items-center gap-1.5">
                {contactTags.map((name) => (
                  <span
                    key={name}
                    className="inline-flex items-center gap-1 rounded-sm bg-muted py-0.5 pl-2 text-xs"
                    title={tagByName.get(name.toLowerCase())?.about}
                  >
                    {name}
                    {tagByName.get(name.toLowerCase())?.addedByWhatching && (
                      <WhatchingTagLabel className="bg-white" />
                    )}
                    {canManage ? (
                      <button
                        type="button"
                        aria-label={`Remove ${name}`}
                        disabled={isSavingTags}
                        onClick={() =>
                          setTags(contactTags.filter((item) => item !== name))
                        }
                        className="flex size-5 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-white hover:text-foreground"
                      >
                        <X className="size-3" />
                      </button>
                    ) : (
                      <span className="pr-2" />
                    )}
                  </span>
                ))}
                {!contactTags.length && !canManage && (
                  <span className="text-muted-foreground">No tags</span>
                )}
                {canManage && (
                  <TagPicker
                    tags={tags}
                    value={contactTags}
                    onChange={setTags}
                    onCreate={onCreateTag}
                    isCreating={isCreatingTag}
                    hint={tagHint}
                    trigger={
                      <button
                        type="button"
                        className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-sm border border-dashed px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <Plus className="size-3" />
                        Add tag
                      </button>
                    }
                  />
                )}
              </div>
            }
          >
            <ContactSection title="Details">
              <div className="space-y-3">
                <div>
                  <p className="text-xs text-muted-foreground">Last message</p>

                  {isChatsLoading ? (
                    <p className="text-muted-foreground">Loading…</p>
                  ) : latestChat ? (
                    <div>
                      <p className="line-clamp-2">
                        {latestChat.lastMessage || "No messages yet"}
                      </p>
                      <p
                        className="text-xs text-muted-foreground"
                        title={formatDateTime(latestChat.lastMessageAt)}
                      >
                        {latestChat.lastMessageAt
                          ? formatRelative(latestChat.lastMessageAt)
                          : ""}
                        {latestChat.channel === "whatsapp" &&
                        latestChat.whatsappSender?.displayPhoneNumber
                          ? ` · On ${formatPhoneNumber(latestChat.whatsappSender.displayPhoneNumber)}`
                          : latestChat.channel === "instagram"
                            ? " · Instagram"
                            : ""}
                      </p>
                    </div>
                  ) : (
                    <p className="text-muted-foreground">No chat yet.</p>
                  )}
                </div>
                {customFields.length > 0 && (
                  <dl className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-4 gap-y-1">
                    {customFields.map(([key, value]) => (
                      <Fragment key={key}>
                        <dt
                          className="truncate text-muted-foreground"
                          title={key}
                        >
                          {key}
                        </dt>
                        <dd className="break-words">{value}</dd>
                      </Fragment>
                    ))}
                  </dl>
                )}
                <p className="text-xs text-muted-foreground">{addedLine}</p>
              </div>
            </ContactSection>
          </ContactSummary>
        </div>
      </SheetContent>
    </Sheet>
  );
}
