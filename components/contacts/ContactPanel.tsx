import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { MessageCircle, Pencil, Plus, Send, Trash2, X } from "lucide-react";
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
import { ContactNoteBox } from "@/components/contacts/ContactNote";
import { useTagEffectHint } from "@/hooks/useTagEffects";
import { BroadcastStatusPill } from "@/components/contacts/ContactsList";
import { TagPicker, WhatchingTagLabel } from "@/components/contacts/TagPicker";
import { OFFERS_STOPPED_REASON_TEXT } from "@/components/subscribers/OffersStoppedControl";
import { SetAsideControl } from "@/components/contacts/SetAsideControl";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle
} from "@/components/ui/sheet";
import {
  contactBroadcastStatus,
  contactSubtitle,
  contactTitle
} from "@/lib/contacts";
import {
  broadcastRestrictionText,
  customFieldRows,
  storeOptInText
} from "@/lib/contactText";
import {
  formatDate,
  formatDateTime,
  formatRelative
} from "@/lib/displayFormat";
import { formatPhoneNumber } from "@/lib/inbox";

function Section({
  title,
  children
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-1.5">
      <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {title}
      </h3>
      {children}
    </section>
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
  const status = contactBroadcastStatus(contact);
  const customFields = customFieldRows(contact.metadata);
  const tagByName = new Map(tags.map((tag) => [tag.name.toLowerCase(), tag]));
  const source = storeOptInText(contact.optInSource);
  const offersReason = contact.offersStoppedReason
    ? OFFERS_STOPPED_REASON_TEXT[contact.offersStoppedReason]
    : "";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent aria-describedby={undefined}>
        <div className="border-b px-5 pt-5 pb-4 pr-12">
          <SheetTitle className="truncate font-heading text-xl font-semibold">
            {title}
          </SheetTitle>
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
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onEdit(contact)}
                >
                  <Pencil className="size-4" />
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => onDelete(contact)}
                >
                  <Trash2 className="size-4" />
                  Delete
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 text-sm">
          <Section title="Last message">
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
          </Section>

          <Section title="Note">
            <ContactNoteBox
              note={note}
              canEdit={canManage}
              onSave={saveNote}
              isSaving={isSavingNote}
            />
          </Section>

          <Section title="Tags">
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
          </Section>

          <Section title="Broadcasts and drips">
            <div className="space-y-2">
              <BroadcastStatusPill contact={contact} />
              {status.key !== "included" &&
                status.key !== "offers_stopped" &&
                status.key !== "excluded" && (
                  <p className="text-muted-foreground">
                    {status.key === "no_number"
                      ? "Broadcasts go to WhatsApp numbers; this contact doesn't have one."
                      : broadcastRestrictionText(
                          contact.broadcastEligibilityReason ||
                            (!contact.isOptedIn ? "opted_out" : null)
                        )}
                  </p>
                )}
              {/* Set aside or bring back (contact limit). */}
              <SetAsideControl contact={contact} canManage={canManage} />
            </div>
          </Section>

          {contact.phoneNumber && (
            <Section title="Offers (marketing messages)">
              <p>
                {contact.offersStopped ? "Stopped" : "On"}
                {contact.offersStopped && offersReason && (
                  <span className="text-muted-foreground">
                    {" "}
                    · {offersReason}
                  </span>
                )}
              </p>
            </Section>
          )}

          {(source || adSources.length > 0) && (
            <Section title="Came from">
              {source && <p>{source}</p>}
              {adSources.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {adSources.map((item) => (
                    <span
                      key={item.sourceId}
                      className="rounded-sm bg-muted px-2 py-0.5 text-xs"
                    >
                      {item.label} (ads)
                    </span>
                  ))}
                </div>
              )}
            </Section>
          )}

          {customFields.length > 0 && (
            <Section title="Custom fields">
              <dl className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-4 gap-y-1">
                {customFields.map(([key, value]) => (
                  <Fragment key={key}>
                    <dt className="truncate text-muted-foreground" title={key}>
                      {key}
                    </dt>
                    <dd className="break-words">{value}</dd>
                  </Fragment>
                ))}
              </dl>
            </Section>
          )}

          <p className="text-xs text-muted-foreground">
            Added {formatDate(contact.createdAt)}
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
