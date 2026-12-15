import type { ReactNode } from "react";

import type { ContactNote } from "@/client-api/types/chat.type";
import type { Subscriber } from "@/client-api/types/subscribers.type";
import { PlansLink } from "@/components/billing/PlansLink";
import { CardRow, ContactCard } from "@/components/contacts/ContactCard";
import { ContactNoteBox } from "@/components/contacts/ContactNote";
import { SetAsideControl } from "@/components/contacts/SetAsideControl";
import { ContactDrips } from "@/components/drips/ContactDrips";
import { LeadFormAnswersCard } from "@/components/leadForms/LeadFormAnswersCard";
import { OffersStoppedControl } from "@/components/subscribers/OffersStoppedControl";
import { broadcastStatusOf } from "@/lib/contacts";
import { cn } from "@/lib/utils";

const STATUS_DOT: Record<string, string> = {
  included: "bg-emerald-500",
  no_plan: "bg-amber-500",
  not_on_whatsapp: "bg-amber-500"
};

const shortDate = (value?: string | null) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) && date > new Date()
    ? date.toLocaleDateString("en-IN", { day: "numeric", month: "short" })
    : "";
};

/**
 * The "Broadcasts and drips" card: whether they reach this contact (the
 * server's one line, with See plans or Bring back where it fits), the
 * offers switch, and the drips they're in.
 */
export function BroadcastsAndDrips({
  contact,
  canManage,
  canSeeDrips
}: {
  contact: Subscriber;
  /** Manage contacts: the offers switch and Bring back. */
  canManage: boolean;
  /** Broadcasts access: which drips they're in, with Remove. */
  canSeeDrips: boolean;
}) {
  const status = broadcastStatusOf(contact);
  const comeBack =
    status.state === "set_aside" ? shortDate(status.canComeBackAt) : "";
  return (
    <ContactCard title="Broadcasts and drips" rows>
      <CardRow className="flex items-center gap-3">
        <span
          aria-hidden
          className={cn(
            "size-2 shrink-0 self-start rounded-full",
            "mt-1.5",
            STATUS_DOT[status.state] || "bg-muted-foreground/40"
          )}
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm">{status.text}</p>
          {comeBack && (
            <p className="text-xs text-muted-foreground">
              Can come back from {comeBack}
            </p>
          )}
          {status.state === "no_plan" && (
            <PlansLink className="text-[13px] font-semibold text-primary hover:underline">
              See plans
            </PlansLink>
          )}
        </div>
        <SetAsideControl
          contact={contact}
          canManage={canManage}
          compact
          className="shrink-0"
        />
      </CardRow>
      {contact.phoneNumber && (
        <CardRow>
          <OffersStoppedControl
            key={`${contact._id}-${contact.offersStopped ? 1 : 0}`}
            subscriberId={contact._id}
            initial={{
              offersStopped: contact.offersStopped,
              offersStoppedReason: contact.offersStoppedReason
            }}
            canManage={canManage}
            compact
          />
        </CardRow>
      )}
      {canSeeDrips && <ContactDrips subscriberId={contact._id} />}
    </ContactCard>
  );
}

/**
 * The same contact cards in the chat details and on Contacts, in the same
 * order: Note, Tags, Broadcasts and drips, Lead form answers (when they
 * filled one), then anything the panel adds
 * (Contacts: Details). Each panel brings its own Tags card.
 */
export function ContactSummary({
  note,
  canEditNote,
  onSaveNote,
  isSavingNote,
  tags,
  contact,
  canManage,
  canSeeDrips,
  children
}: {
  note?: ContactNote | null;
  canEditNote: boolean;
  onSaveNote: (text: string) => Promise<unknown>;
  isSavingNote: boolean;
  /** The panel's Tags card. */
  tags: ReactNode;
  /** The whole contact, for Broadcasts and drips; left out when unknown. */
  contact?: Subscriber | null;
  canManage: boolean;
  canSeeDrips: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="space-y-3">
      <ContactNoteBox
        note={note}
        canEdit={canEditNote}
        onSave={onSaveNote}
        isSaving={isSavingNote}
      />
      {tags}
      {contact && (
        <BroadcastsAndDrips
          contact={contact}
          canManage={canManage}
          canSeeDrips={canSeeDrips}
        />
      )}
      {contact && <LeadFormAnswersCard subscriberId={contact._id} />}
      {children}
    </div>
  );
}
