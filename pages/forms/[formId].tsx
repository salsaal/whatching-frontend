"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import {
  AlertCircle,
  ArrowLeft,
  MoreHorizontal,
  Plus,
  TriangleAlert
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/router";
import { parseAsString, useQueryState } from "nuqs";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import {
  deleteForm,
  getForm,
  publishForm,
  retireForm,
  updateForm
} from "@/client-api/functions/forms";
import type {
  FormContent,
  FormField,
  FormResponse,
  WhatsAppForm
} from "@/client-api/types/forms.type";
import { LockedButton, PermissionGate } from "@/components/common/NoAccess";
import { BookingSettingsEditor } from "@/components/forms/BookingSettingsEditor";
import { FormBookings } from "@/components/bookings/FormBookings";
import { useBookingForms } from "@/hooks/useBookingForms";
import { FormAnswers } from "@/components/forms/FormAnswers";
import {
  CountedInput,
  FieldCard,
  FormTagsPicker
} from "@/components/forms/FormInputs";
import { FormStatusChips, useNumberNames } from "@/components/forms/FormParts";
import { FormPreview } from "@/components/forms/FormPreview";
import { QueryErrorState } from "@/components/shared/QueryErrorState";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { useLeaveWarning } from "@/hooks/useLeaveWarning";
import AppLayout from "@/layouts/AppLayout";
import {
  answersLine,
  canAddFieldType,
  usedByLine,
  canChangeFieldType,
  FIELD_TYPES,
  FORM_LIMITS,
  formContentOf,
  formProblems,
  isBookingForm,
  newField
} from "@/lib/forms";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

const MANAGE_REASON = "You need Templates → Manage access to change forms.";

const errorText = (error: unknown, fallback: string) =>
  (error as AxiosError<{ message?: string }>)?.response?.data?.message ||
  fallback;

function Section({
  title,
  description,
  children
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-lg border bg-white p-4 shadow-xs sm:p-5">
      <div>
        <h2 className="font-semibold">{title}</h2>
        {description && (
          <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {children}
    </section>
  );
}

/** Which button publishes, by state; null when it's published as it is. */
const publishLabel = (form: WhatsAppForm, isDirty: boolean) => {
  if (form.status === "draft") return "Publish";
  if (form.status === "retired") return "Publish again";
  if (isDirty || form.hasUnpublishedChanges) return "Publish changes";
  if (form.notReadyOn.length || form.publishErrors.length) {
    return "Publish again";
  }
  return null;
};

function FormEditor() {
  const router = useRouter();
  const formId =
    typeof router.query.formId === "string" ? router.query.formId : "";
  const organizationId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  const queryClient = useQueryClient();
  const { can } = useCurrentMembership();
  const canManage = can("templates:manage");
  const canSeeAnswers = can("contacts:view");
  const numberName = useNumberNames();
  // No ?tab: a form that's out opens on what came in, a draft on itself.
  const [tabParam, setTab] = useQueryState("tab", parseAsString);
  const queryKey = ["form", organizationId, formId];

  const { data, isLoading, isError } = useQuery({
    queryKey,
    queryFn: () => getForm(formId),
    enabled: Boolean(organizationId && formId)
  });
  const form = data?.data.form;

  // What's being edited; it starts from the saved form and is sent whole.
  const [draft, setDraft] = useState<FormContent | null>(null);
  const [draftFor, setDraftFor] = useState("");
  useEffect(() => {
    if (form && draftFor !== form.id) {
      setDraft(formContentOf(form));
      setDraftFor(form.id);
    }
  }, [form, draftFor]);

  const saved = form ? formContentOf(form) : null;
  const isDirty = Boolean(
    draft && saved && JSON.stringify(draft) !== JSON.stringify(saved)
  );
  useLeaveWarning(isDirty);
  const problems = draft ? formProblems(draft) : [];
  const isRetired = form?.status === "retired";
  const canEdit = canManage && !isRetired;
  // This publish's accounts that failed; the saved ones otherwise.
  const [publishFailures, setPublishFailures] = useState<Array<{
    wabaId: string;
    message: string;
  }> | null>(null);
  const [confirm, setConfirm] = useState<"retire" | "delete" | null>(null);

  const applyForm = (next: WhatsAppForm) => {
    queryClient.setQueryData<FormResponse>(queryKey, {
      status: "success",
      data: { form: next }
    });
    setDraft(formContentOf(next));
    queryClient.invalidateQueries({ queryKey: ["forms"] });
  };

  const save = useMutation({
    mutationFn: (content: FormContent) => updateForm(formId, content),
    meta: { showToast: false },
    onSuccess: (response) => {
      applyForm(response.data.form);
      toast.success("Saved.");
    },
    onError: (error) =>
      toast.error(errorText(error, "The form couldn't be saved."))
  });

  const publish = useMutation({
    // Unsaved edits are saved first, so what's published is what's shown.
    mutationFn: async () => {
      if (isDirty && draft) {
        const response = await updateForm(formId, draft);
        applyForm(response.data.form);
      }
      return publishForm(formId);
    },
    meta: { showToast: false },
    onSuccess: (response) => {
      applyForm(response.data.form);
      const failed = response.data.results.filter((result) => !result.ok);
      setPublishFailures(
        failed.length
          ? failed.map((result) => ({
              wabaId: result.wabaId,
              message: result.error || "WhatsApp didn't accept the form."
            }))
          : null
      );
      if (failed.length) {
        toast.warning(response.message || "Some numbers didn't get the form.");
      } else {
        toast.success(response.message || "Your form is ready to send.");
      }
    },
    onError: (error) =>
      toast.error(errorText(error, "The form couldn't be published."))
  });

  const retire = useMutation({
    mutationFn: () => retireForm(formId),
    meta: { showToast: false },
    onSuccess: (response) => {
      applyForm(response.data.form);
      toast.success(
        response.message || "The form is retired. Its answers are kept."
      );
    },
    onError: (error) =>
      toast.error(errorText(error, "The form couldn't be retired."))
  });

  const remove = useMutation({
    mutationFn: () => deleteForm(formId),
    meta: { showToast: false },
    onSuccess: async () => {
      setDraft(null);
      await queryClient.invalidateQueries({ queryKey: ["forms"] });
      toast.success("Form deleted.");
      router.push("/forms");
    },
    onError: (error) =>
      toast.error(errorText(error, "The form couldn't be deleted."))
  });

  if (isLoading || (form && !draft)) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-6xl space-y-4">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-96" />
        </div>
      </AppLayout>
    );
  }
  if (isError || !form || !draft) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-6xl space-y-4">
          <Link
            href="/forms"
            className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            Forms
          </Link>
          <QueryErrorState message="This form couldn't be loaded." />
        </div>
      </AppLayout>
    );
  }

  const update = (patch: Partial<FormContent>) =>
    setDraft((current) => (current ? { ...current, ...patch } : current));
  const setField = (index: number, field: FormField) =>
    update({
      fields: draft.fields.map((item, at) => (at === index ? field : item))
    });
  const moveField = (index: number, step: -1 | 1) => {
    const fields = [...draft.fields];
    const target = index + step;
    if (target < 0 || target >= fields.length) return;
    [fields[index], fields[target]] = [fields[target], fields[index]];
    update({ fields });
  };

  const failures =
    publishFailures ?? (form.publishErrors.length ? form.publishErrors : null);
  const publishText = publishLabel(form, isDirty);
  const hasProblem = problems.length > 0;
  const answersCount = form.responseCount || 0;
  const isBooking = isBookingForm(form);
  const resultsKey = isBooking ? "bookings" : "answers";
  const hasResultsTab =
    canSeeAnswers && (form.status !== "draft" || answersCount > 0);
  const asked =
    tabParam === "answers" || tabParam === "bookings" ? resultsKey : tabParam;
  const tab =
    asked === "form" || (asked === resultsKey && hasResultsTab)
      ? asked
      : hasResultsTab && form.status !== "draft"
        ? resultsKey
        : "form";
  const tabs = [
    ...(hasResultsTab
      ? [
          {
            key: resultsKey,
            label: isBooking
              ? "Bookings"
              : answersCount
                ? `Answers (${answersCount})`
                : "Answers"
          }
        ]
      : []),
    { key: "form", label: canManage ? "Edit form" : "Form" }
  ];

  const publishButton = !publishText ? null : canManage ? (
    <Button
      disabled={hasProblem && !isRetired}
      isLoading={publish.isPending}
      onClick={() => publish.mutate()}
    >
      {publishText}
    </Button>
  ) : (
    <LockedButton reason={MANAGE_REASON}>{publishText}</LockedButton>
  );

  return (
    <AppLayout>
      <div className="mx-auto max-w-6xl space-y-4">
        <Link
          href="/forms"
          className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Forms
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate font-heading text-2xl font-semibold">
              {draft.name.trim() || form.name}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <FormStatusChips form={form} />
              {!isBookingForm(form) && (
                <span className="text-sm text-muted-foreground">
                  {answersLine(form)}
                </span>
              )}
            </div>
            {usedByLine(form) && (
              <p className="mt-1 text-sm text-muted-foreground">
                {usedByLine(form)}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {canEdit && isDirty && (
              <Button
                variant="outline"
                disabled={hasProblem}
                isLoading={save.isPending}
                onClick={() => save.mutate(draft)}
              >
                Save
              </Button>
            )}
            {publishButton}
            {canManage && form.status !== "retired" && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="More for this form"
                  >
                    <MoreHorizontal className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {form.status === "published" ? (
                    <DropdownMenuItem onSelect={() => setConfirm("retire")}>
                      Retire
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onSelect={() => setConfirm("delete")}
                    >
                      Delete
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>

        {canEdit && hasProblem && tab === "form" && (
          <p
            role="alert"
            className="flex items-start gap-2 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            {problems[0]}
          </p>
        )}
        {form.hasUnpublishedChanges && (
          <p className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
            Customers get the last published version until you publish again.
          </p>
        )}
        {failures && (
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            <p className="font-medium">Not ready on every number</p>
            <ul className="mt-1 space-y-1">
              {failures.map((failure) => (
                <li key={failure.wabaId}>
                  {numberName(failure.wabaId)}: {failure.message}
                </li>
              ))}
            </ul>
          </div>
        )}
        {isRetired && (
          <p className="rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">
            This form is retired. Customers can&apos;t open it any more. Its
            answers are kept.
          </p>
        )}

        {tabs.length > 1 && (
          <div
            role="tablist"
            aria-label="Form"
            className="flex gap-1 border-b text-sm font-medium"
          >
            {tabs.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={tab === item.key}
                onClick={() => setTab(item.key)}
                className={cn(
                  "-mb-px cursor-pointer border-b-2 px-3 py-2",
                  tab === item.key
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {tab === "bookings" ? (
          <FormBookings formId={form.id} />
        ) : tab === "answers" ? (
          <FormAnswers formId={form.id} />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-4">
              <Section title="Form">
                <CountedInput
                  label="Name"
                  value={draft.name}
                  max={FORM_LIMITS.name}
                  hint="Only your team sees this."
                  disabled={!canEdit}
                  onChange={(name) => update({ name })}
                />
                <CountedInput
                  label="Title"
                  value={draft.title}
                  max={FORM_LIMITS.title}
                  hint="At the top of the form."
                  disabled={!canEdit}
                  onChange={(title) => update({ title })}
                />
                <CountedInput
                  label="Intro (optional)"
                  value={draft.intro}
                  max={FORM_LIMITS.intro}
                  multiline
                  disabled={!canEdit}
                  onChange={(intro) => update({ intro })}
                />
              </Section>

              {draft.booking && (
                <BookingSettingsEditor
                  settings={draft.booking}
                  disabled={!canEdit}
                  onChange={(booking) => update({ booking })}
                />
              )}

              <Section
                title={draft.booking ? "Other questions" : "Fields"}
                description={
                  draft.booking
                    ? "Asked after the day and time. Each answer is saved on the contact."
                    : `${draft.fields.length} of ${FORM_LIMITS.fields}. Each answer is saved on the contact.`
                }
              >
                <div className="space-y-3">
                  {draft.fields.map((field, index) => (
                    <FieldCard
                      key={field.key || `new-${index}`}
                      field={field}
                      index={index}
                      total={draft.fields.length}
                      canUseType={(type) =>
                        canChangeFieldType(draft.fields, index, type)
                      }
                      disabled={!canEdit}
                      onChange={(next) => setField(index, next)}
                      onMove={(step) => moveField(index, step)}
                      onRemove={() =>
                        update({
                          fields: draft.fields.filter((_, at) => at !== index)
                        })
                      }
                    />
                  ))}
                </div>
                {canEdit && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={draft.fields.length >= FORM_LIMITS.fields}
                      >
                        <Plus className="size-4" />
                        Add field
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      {FIELD_TYPES.map((item) => (
                        <DropdownMenuItem
                          key={item.type}
                          disabled={!canAddFieldType(draft.fields, item.type)}
                          onSelect={() =>
                            update({
                              fields: [...draft.fields, newField(item.type)]
                            })
                          }
                        >
                          {item.label}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
                <CountedInput
                  label="Button at the bottom"
                  value={draft.submitText}
                  max={FORM_LIMITS.submitText}
                  placeholder="Send"
                  disabled={!canEdit}
                  onChange={(submitText) => update({ submitText })}
                />
              </Section>

              <Section
                title="In the chat"
                description="The message the form is sent with."
              >
                <CountedInput
                  label="Message"
                  value={draft.messageText}
                  max={FORM_LIMITS.messageText}
                  multiline
                  disabled={!canEdit}
                  onChange={(messageText) => update({ messageText })}
                />
                <CountedInput
                  label="Button"
                  value={draft.buttonText}
                  max={FORM_LIMITS.buttonText}
                  placeholder="Fill in"
                  hint="Opens the form. No emoji."
                  disabled={!canEdit}
                  onChange={(buttonText) => update({ buttonText })}
                />
              </Section>

              <Section title="After they send it">
                <CountedInput
                  label="Thank-you message (optional)"
                  value={draft.thankYouText}
                  max={FORM_LIMITS.thankYouText}
                  multiline
                  hint={
                    draft.booking
                      ? "{booking} becomes what they booked, like “Haircut, Sat 14 Dec, 5:30 pm”."
                      : "Leave it empty to send none."
                  }
                  disabled={!canEdit}
                  onChange={(thankYouText) => update({ thankYouText })}
                />
                <div className="space-y-1.5">
                  <p className="text-sm font-medium">Add tags</p>
                  <FormTagsPicker
                    value={draft.addTags}
                    disabled={!canEdit}
                    onChange={(addTags) => update({ addTags })}
                  />
                  <p className="text-xs text-muted-foreground">
                    Tags can start an automatic drip.
                  </p>
                </div>
              </Section>
            </div>

            <aside className="min-w-0 lg:sticky lg:top-4 lg:self-start">
              <FormPreview content={draft} />
            </aside>
          </div>
        )}
      </div>

      <AlertDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "retire"
                ? `Retire “${form.name}”?`
                : `Delete “${form.name}”?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "retire"
                ? "Customers can't open this form any more. Its answers are kept."
                : "It was never published, so nothing else changes."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() =>
                confirm === "retire" ? retire.mutate() : remove.mutate()
              }
            >
              {confirm === "retire" ? "Retire" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}

/** The bookings of one booking form, for people without Templates access. */
function BookingsOnlyPage() {
  const router = useRouter();
  const formId =
    typeof router.query.formId === "string" ? router.query.formId : "";
  const { forms, isLoading } = useBookingForms();
  const form = forms.find((item) => item.id === formId);

  return (
    <AppLayout>
      <div className="mx-auto max-w-4xl space-y-4">
        <Link
          href="/forms"
          className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Forms
        </Link>
        {isLoading ? (
          <Skeleton className="h-96" />
        ) : !form ? (
          <QueryErrorState message="This form couldn't be loaded." />
        ) : (
          <>
            <h1 className="truncate font-heading text-2xl font-semibold">
              {form.name}
            </h1>
            <FormBookings formId={form.id} />
          </>
        )}
      </div>
    </AppLayout>
  );
}

export default function FormPage() {
  const { can } = useCurrentMembership();
  // Front desk (Contacts but not Templates) still reaches a booking form's
  // bookings; the form itself needs Templates.
  if (!can("templates:view") && can("contacts:view")) {
    return <BookingsOnlyPage />;
  }
  return (
    <PermissionGate permission="templates:view" feature="Forms">
      <FormEditor />
    </PermissionGate>
  );
}
