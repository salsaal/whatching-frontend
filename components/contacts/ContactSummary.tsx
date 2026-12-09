import type { ReactNode } from "react";

import type { ContactNote } from "@/client-api/types/chat.type";
import type { Subscriber } from "@/client-api/types/subscribers.type";
import { PlansLink } from "@/components/billing/PlansLink";
import { ContactNoteBox } from "@/components/contacts/ContactNote";
import { SetAsideControl } from "@/components/contacts/SetAsideControl";
import { ContactDrips } from "@/components/drips/ContactDrips";
import { OffersStoppedControl } from "@/components/subscribers/OffersStoppedControl";
import { broadcastStatusOf } from "@/lib/contacts";
import { cn } from "@/lib/utils";

/** A section of a contact panel, under a small grey heading. */
export function ContactSection({
  title,
  children,
  className
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-label={title} className={cn("space-y-1.5", className)}>
      <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {title}
      </h3>
      {children}
    </section>
  );
}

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
 * Whether broadcasts and drips reach them (the server's one line), then
 * Set aside or Bring back, the offers switch, and the drips they're in.
 */
export function BroadcastsAndDrips({
  contact,
  canManage,
  canSeeDrips
}: {
  contact: Subscriber;
  /** Manage contacts: the offers switch, set aside and bring back. */
  canManage: boolean;
  /** Broadcasts access: which drips they're in, with Remove. */
  canSeeDrips: boolean;
}) {
  const status = broadcastStatusOf(contact);
  const comeBack =
    status.state === "set_aside" ? shortDate(status.canComeBackAt) : "";
  return (
    <ContactSection title="Broadcasts and drips">
      <div className="space-y-3">
        <p className="flex items-start gap-2 text-sm">
          <span
            aria-hidden
            className={cn(
              "mt-1.5 size-2 shrink-0 rounded-full",
              STATUS_DOT[status.state] || "bg-muted-foreground/40"
            )}
          />
          <span>
            {status.text}
            {comeBack && ` Can come back from ${comeBack}.`}
            {status.state === "no_plan" && (
              <>
                {" "}
                <PlansLink className="font-medium text-primary hover:underline">
                  See plans
                </PlansLink>
              </>
            )}
          </span>
        </p>
        <SetAsideControl contact={contact} canManage={canManage} compact />
        {contact.phoneNumber && (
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
        )}
        {canSeeDrips && <ContactDrips subscriberId={contact._id} bare />}
      </div>
    </ContactSection>
  );
}

/**
 * The same contact sections in the chat details and on Contacts, in the
 * same order: Note, Tags, Broadcasts and drips, then anything the panel
 * adds (Contacts: Details). Each panel brings its own tag editor.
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
  tags: ReactNode;
  /** The whole contact, for Broadcasts and drips; left out when unknown. */
  contact?: Subscriber | null;
  canManage: boolean;
  canSeeDrips: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="space-y-5 text-sm">
      <ContactSection title="Note">
        <ContactNoteBox
          note={note}
          canEdit={canEditNote}
          onSave={onSaveNote}
          isSaving={isSavingNote}
        />
      </ContactSection>
      <ContactSection title="Tags">{tags}</ContactSection>
      {contact && (
        <BroadcastsAndDrips
          contact={contact}
          canManage={canManage}
          canSeeDrips={canSeeDrips}
        />
      )}
      {children}
    </div>
  );
}
