"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Plus } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";

import { listForms } from "@/client-api/functions/forms";
import type { Booking } from "@/client-api/types/bookings.type";
import type { FormKind, WhatsAppForm } from "@/client-api/types/forms.type";
import { LockedButton, PermissionGate } from "@/components/common/NoAccess";
import {
  FormsPlanGate,
  KIND_ICON,
  ReadyMadePicker,
  useNumberNames
} from "@/components/forms/FormParts";
import { QueryErrorState } from "@/components/shared/QueryErrorState";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useBookingForms } from "@/hooks/useBookingForms";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import AppLayout from "@/layouts/AppLayout";
import {
  clockText,
  todaySummary,
  upcomingSummary,
  whenText
} from "@/lib/bookings";
import { formatCount } from "@/lib/displayFormat";
import {
  dayWord,
  formStatusChips,
  formsInGridOrder,
  isBookingForm,
  usedByLine
} from "@/lib/forms";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

const MANAGE_REASON = "You need Templates → Manage access to make forms.";

/** Each kind of form gets its own colour, so the grid isn't all one green. */
const KIND_LOOK: Record<FormKind, { tile: string; label: string }> = {
  table_booking: {
    tile: "bg-amber-100 text-amber-700",
    label: "Table booking"
  },
  appointment_booking: {
    tile: "bg-violet-100 text-violet-700",
    label: "Appointment booking"
  },
  appointment: {
    tile: "bg-sky-100 text-sky-700",
    label: "Appointment request"
  },
  callback: { tile: "bg-emerald-100 text-emerald-700", label: "Callback" },
  feedback: { tile: "bg-rose-100 text-rose-700", label: "Feedback" },
  blank: { tile: "bg-slate-100 text-slate-600", label: "Form" }
};

type Status = "published" | "draft" | "retired";

const STATUS_LOOK: Record<Status, { dot: string; label: string }> = {
  published: { dot: "bg-emerald-500", label: "Live" },
  draft: { dot: "bg-slate-300", label: "Draft" },
  retired: { dot: "bg-slate-300", label: "Retired" }
};

/** The big number in a card, what it counts, and a line under it. */
interface CardStat {
  value: string;
  unit: string;
  line: string;
}

/** Today's count, or on a quiet day the week ahead and the next booking. */
const bookingStat = (
  formId: string,
  today: Booking[],
  week: Booking[],
  zone: string,
  todayKey: string
): CardStat => {
  const now = todaySummary(today, formId);
  if (now.count) {
    return {
      value: formatCount(now.count),
      unit: now.count === 1 ? "booking today" : "bookings today",
      line: now.next
        ? `Next: ${clockText(now.next.startAt, zone)} · ${now.next.name}`
        : "No more today"
    };
  }
  const ahead = upcomingSummary(week, formId);
  return {
    value: formatCount(ahead.count),
    unit: ahead.count === 1 ? "booking this week" : "bookings this week",
    line: ahead.next
      ? `Next: ${whenText(ahead.next.startAt, todayKey, zone)}`
      : "None today or in the next 7 days"
  };
};

const answersStat = (
  form: Pick<WhatsAppForm, "responseCount" | "lastResponseAt">
): CardStat => {
  const count = form.responseCount || 0;
  return {
    value: formatCount(count),
    unit: count === 1 ? "answer" : "answers",
    line:
      count && form.lastResponseAt
        ? `Last one ${dayWord(form.lastResponseAt)}`
        : "None yet"
  };
};

function FormCard({
  href,
  kind,
  name,
  status,
  stat,
  warnings = [],
  action
}: {
  href: string;
  kind: FormKind;
  name: string;
  status: Status;
  stat: CardStat | null;
  warnings?: string[];
  action: string;
}) {
  const Icon = KIND_ICON[kind] || KIND_ICON.blank;
  const look = KIND_LOOK[kind] || KIND_LOOK.blank;
  const state = STATUS_LOOK[status] || STATUS_LOOK.draft;
  return (
    <li>
      <Link
        href={href}
        className="group flex h-full flex-col rounded-xl border bg-white p-4 shadow-xs transition hover:border-primary/40 hover:shadow-md"
      >
        <span className="flex items-start gap-3">
          <span
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-lg",
              look.tile
            )}
          >
            <Icon className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 font-semibold leading-snug">
              {name}
            </span>
            <span className="block text-xs text-muted-foreground">
              {look.label}
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <span className={cn("size-2 rounded-full", state.dot)} />
            {state.label}
          </span>
        </span>

        {stat ? (
          <span className="mt-4 block">
            <span className="flex items-baseline gap-1.5">
              <span className="font-heading text-3xl font-semibold tabular-nums">
                {stat.value}
              </span>
              <span className="text-sm font-medium text-muted-foreground">
                {stat.unit}
              </span>
            </span>
            <span className="mt-0.5 block truncate text-sm text-muted-foreground">
              {stat.line}
            </span>
          </span>
        ) : (
          <span className="mt-4 block text-sm text-muted-foreground">
            Not published yet. Finish it and publish to start using it.
          </span>
        )}

        {warnings.length > 0 && (
          <span className="mt-3 flex flex-wrap gap-1.5">
            {warnings.map((warning) => (
              <span
                key={warning}
                className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900"
              >
                {warning}
              </span>
            ))}
          </span>
        )}

        <span className="mt-auto flex items-center gap-1 pt-4 text-sm font-medium text-primary">
          {action}
          <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" />
        </span>
      </Link>
    </li>
  );
}

function Header({ action }: { action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Forms</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Short forms customers fill in inside WhatsApp. Booking forms keep
          their bookings here too.
        </p>
      </div>
      {action}
    </div>
  );
}

const GRID = "grid gap-4 sm:grid-cols-2 lg:grid-cols-3";

function Group({
  title,
  count,
  children
}: {
  title: string;
  count: number;
  children: ReactNode;
}) {
  if (!count) return null;
  return (
    <section aria-label={title} className="space-y-3">
      <h2 className="text-sm font-semibold text-muted-foreground">
        {title}
        <span className="ml-1.5 font-normal">{formatCount(count)}</span>
      </h2>
      <ul className={GRID}>{children}</ul>
    </section>
  );
}

function FormsList() {
  const organizationId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  const { can } = useCurrentMembership();
  const canManage = can("templates:manage");
  const canSeeBookings = can("contacts:view");
  const numberName = useNumberNames();
  const [isNewOpen, setIsNewOpen] = useState(false);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["forms", organizationId],
    queryFn: () => listForms(),
    enabled: Boolean(organizationId),
    refetchOnMount: "always"
  });
  const forms = formsInGridOrder(data?.data.forms || []);
  const isAllowed = data?.data.enabledForPlan;
  const hasBookingForm = forms.some(isBookingForm);
  const bookings = useBookingForms({
    enabled: canSeeBookings && hasBookingForm
  });
  const bookingsReady =
    canSeeBookings &&
    !bookings.isLoading &&
    !bookings.isUnavailable &&
    !bookings.isError;

  const card = (form: WhatsAppForm) => {
    const booking = isBookingForm(form);
    const status = form.status as Status;
    const stat =
      status === "draft"
        ? null
        : booking
          ? bookingsReady && status === "published"
            ? bookingStat(
                form.id,
                bookings.bookings,
                bookings.week,
                bookings.zone,
                bookings.today
              )
            : null
          : answersStat(form);
    const warnings = formStatusChips(form, numberName)
      .filter((chip) => chip.tone === "amber")
      .map((chip) => chip.label);
    const usedBy = usedByLine(form);
    return (
      <FormCard
        key={form.id}
        href={`/forms/${form.id}`}
        kind={form.kind}
        name={form.name}
        status={status}
        stat={
          stat && usedBy && !booking
            ? { ...stat, line: `${stat.line} · ${usedBy}` }
            : stat
        }
        warnings={warnings}
        action={
          status === "draft"
            ? "Continue editing"
            : booking
              ? "Open bookings"
              : "See answers"
        }
      />
    );
  };

  const live = forms.filter((form) => form.status === "published");
  const drafts = forms.filter((form) => form.status === "draft");
  const retired = forms.filter((form) => form.status === "retired");

  const newButton = canManage ? (
    <Button onClick={() => setIsNewOpen(true)}>
      <Plus className="size-4" />
      New form
    </Button>
  ) : (
    <LockedButton reason={MANAGE_REASON}>
      <Plus className="size-4" />
      New form
    </LockedButton>
  );

  return (
    <AppLayout>
      <div className="mx-auto max-w-5xl space-y-6">
        <Header action={isAllowed && forms.length > 0 ? newButton : null} />

        {isLoading ? (
          <div className={GRID}>
            {[0, 1, 2].map((index) => (
              <Skeleton key={index} className="h-44 rounded-xl" />
            ))}
          </div>
        ) : isError || !data ? (
          <QueryErrorState message="Forms couldn't be loaded." />
        ) : !isAllowed ? (
          <FormsPlanGate />
        ) : forms.length === 0 ? (
          <section className="space-y-3">
            <h2 className="text-sm font-semibold">
              Start with a ready-made form
            </h2>
            {canManage ? (
              <ReadyMadePicker />
            ) : (
              <p className="text-sm text-muted-foreground">
                No forms yet. {MANAGE_REASON}
              </p>
            )}
          </section>
        ) : (
          <>
            <Group title="Live" count={live.length}>
              {live.map(card)}
            </Group>
            <Group title="Drafts" count={drafts.length}>
              {drafts.map(card)}
            </Group>
            <Group title="Retired" count={retired.length}>
              {retired.map(card)}
            </Group>
          </>
        )}
      </div>

      <Dialog open={isNewOpen} onOpenChange={setIsNewOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>New form</DialogTitle>
            <DialogDescription>
              Start from a ready-made form and change anything.
            </DialogDescription>
          </DialogHeader>
          <ReadyMadePicker />
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}

/** Front desk: Contacts access but not Templates. Only booking forms. */
function BookingFormsList() {
  const {
    forms,
    bookings,
    week,
    zone,
    today,
    isLoading,
    isError,
    isUnavailable
  } = useBookingForms();
  const shown = formsInGridOrder(
    forms
      .filter((form) => form.status === "published")
      .map((form) => ({ ...form, kind: form.kind as FormKind }))
  );

  return (
    <AppLayout>
      <div className="mx-auto max-w-5xl space-y-6">
        <Header />
        {isLoading ? (
          <div className={GRID}>
            {[0, 1].map((index) => (
              <Skeleton key={index} className="h-44 rounded-xl" />
            ))}
          </div>
        ) : isUnavailable ? (
          <FormsPlanGate />
        ) : isError ? (
          <QueryErrorState message="Forms couldn't be loaded." />
        ) : shown.length === 0 ? (
          <p className="rounded-xl border border-dashed bg-white px-4 py-8 text-center text-sm text-muted-foreground">
            No booking forms yet. Someone with Templates access can make one.
          </p>
        ) : (
          <ul className={GRID}>
            {shown.map((form) => (
              <FormCard
                key={form.id}
                href={`/forms/${form.id}`}
                kind={form.kind}
                name={form.name}
                status="published"
                stat={bookingStat(form.id, bookings, week, zone, today)}
                action="Open bookings"
              />
            ))}
          </ul>
        )}
      </div>
    </AppLayout>
  );
}

export default function FormsPage() {
  const { can } = useCurrentMembership();
  if (!can("templates:view") && can("contacts:view")) {
    return <BookingFormsList />;
  }
  return (
    <PermissionGate permission="templates:view" feature="Forms">
      <FormsList />
    </PermissionGate>
  );
}
