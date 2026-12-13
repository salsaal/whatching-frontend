"use client";

import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { listForms } from "@/client-api/functions/forms";
import type { FormKind } from "@/client-api/types/forms.type";
import { LockedButton, PermissionGate } from "@/components/common/NoAccess";
import {
  FormsPlanGate,
  FormStatusChips,
  KIND_ICON,
  ReadyMadePicker
} from "@/components/forms/FormParts";
import { QueryErrorState } from "@/components/shared/QueryErrorState";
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
import { todayLine, todaySummary, upcomingSummary } from "@/lib/bookings";
import {
  answersLine,
  formsInGridOrder,
  isBookingForm,
  usedByLine
} from "@/lib/forms";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

const MANAGE_REASON = "You need Templates → Manage access to make forms.";

const CARD =
  "flex min-h-32 flex-col rounded-lg border bg-white p-4 shadow-xs transition hover:border-primary/40 hover:shadow-sm";

/** One form in the grid: what it is, its state, and what came in. */
function FormCard({
  href,
  kind,
  name,
  chips,
  line,
  extra
}: {
  href: string;
  kind: FormKind;
  name: string;
  chips: React.ReactNode;
  line: string;
  extra?: string;
}) {
  const Icon = KIND_ICON[kind] || KIND_ICON.blank;
  return (
    <li>
      <Link href={href} className={CARD}>
        <span className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
            <Icon className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 font-medium">{name}</span>
          </span>
        </span>
        <span className="mt-3">{chips}</span>
        <span className="mt-auto pt-3 text-sm text-muted-foreground">
          {line}
          {extra && (
            <span className="mt-0.5 block truncate text-xs">{extra}</span>
          )}
        </span>
      </Link>
    </li>
  );
}

function Header() {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Forms</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Short forms customers fill in inside WhatsApp. Booking forms keep
          their bookings here too.
        </p>
      </div>
    </div>
  );
}

const GRID = "grid gap-3 sm:grid-cols-2 lg:grid-cols-3";

function FormsList() {
  const organizationId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  const { can } = useCurrentMembership();
  const canManage = can("templates:manage");
  const canSeeBookings = can("contacts:view");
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
  const today = useBookingForms({
    enabled: canSeeBookings && hasBookingForm
  });

  return (
    <AppLayout>
      <div className="mx-auto max-w-5xl space-y-5">
        <Header />

        {isLoading ? (
          <div className={GRID}>
            {[0, 1, 2].map((index) => (
              <Skeleton key={index} className="h-32" />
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
          <ul className={GRID}>
            <li>
              {canManage ? (
                <button
                  type="button"
                  onClick={() => setIsNewOpen(true)}
                  className={cn(
                    CARD,
                    "w-full cursor-pointer items-center justify-center gap-2 border-dashed text-sm font-medium text-muted-foreground shadow-none hover:text-foreground"
                  )}
                >
                  <span className="flex size-9 items-center justify-center rounded-full bg-muted">
                    <Plus className="size-4" />
                  </span>
                  New form
                </button>
              ) : (
                <div
                  className={cn(
                    CARD,
                    "items-center justify-center border-dashed shadow-none hover:border-border hover:shadow-none"
                  )}
                >
                  <LockedButton reason={MANAGE_REASON}>
                    <Plus className="size-4" />
                    New form
                  </LockedButton>
                </div>
              )}
            </li>
            {forms.map((form) => {
              const booking = isBookingForm(form);
              const showToday =
                booking &&
                canSeeBookings &&
                form.status === "published" &&
                !today.isLoading &&
                !today.isUnavailable &&
                !today.isError;
              return (
                <FormCard
                  key={form.id}
                  href={`/forms/${form.id}`}
                  kind={form.kind}
                  name={form.name}
                  chips={<FormStatusChips form={form} />}
                  line={
                    showToday
                      ? todayLine(
                          todaySummary(today.bookings, form.id),
                          today.zone,
                          upcomingSummary(today.week, form.id),
                          today.today
                        )
                      : booking && form.status === "draft"
                        ? "Not published yet"
                        : answersLine(form)
                  }
                  extra={usedByLine(form) || undefined}
                />
              );
            })}
          </ul>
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
      .filter((form) => form.status !== "retired")
      .map((form) => ({ ...form, kind: form.kind as FormKind }))
  );

  return (
    <AppLayout>
      <div className="mx-auto max-w-5xl space-y-5">
        <Header />
        {isLoading ? (
          <div className={GRID}>
            {[0, 1].map((index) => (
              <Skeleton key={index} className="h-32" />
            ))}
          </div>
        ) : isUnavailable ? (
          <FormsPlanGate />
        ) : isError ? (
          <QueryErrorState message="Forms couldn't be loaded." />
        ) : shown.length === 0 ? (
          <p className="rounded-lg border border-dashed bg-white px-4 py-8 text-center text-sm text-muted-foreground">
            No booking forms yet. Someone with Templates access can make one.
          </p>
        ) : (
          <ul className={GRID}>
            {shown.map((form) => (
              <FormCard
                key={form.id}
                href={`/forms/${form.id}`}
                kind={form.kind as FormKind}
                name={form.name}
                chips={null}
                line={todayLine(
                  todaySummary(bookings, form.id),
                  zone,
                  upcomingSummary(week, form.id),
                  today
                )}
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
