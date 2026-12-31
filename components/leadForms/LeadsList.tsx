import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import Link from "next/link";

import { listLeads } from "@/client-api/functions/leadForms";
import type {
  Lead,
  LeadForm,
  LeadStatus
} from "@/client-api/types/leadForms.type";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPhoneNumber } from "@/lib/inbox";
import { formatDateTime, formatWhen } from "@/lib/displayFormat";
import { LEAD_STATUS_FILTERS, LEAD_STATUS_SHORT } from "@/lib/leadForms";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

const PAGE_SIZE = 50;

const STATUS_DOT: Partial<Record<LeadStatus, string>> = {
  added: "bg-emerald-500",
  waiting: "bg-amber-500",
  check_phone: "bg-amber-500",
  no_phone: "bg-muted-foreground/40",
  failed: "bg-red-500",
  received: "bg-sky-500",
  skipped: "bg-muted-foreground/40"
};

const STATUS_TEXT: Partial<Record<LeadStatus, string>> = {
  waiting: "text-amber-700",
  check_phone: "text-amber-700",
  failed: "text-red-700"
};

/**
 * One lead on one line: name, phone, a short status and the date. The
 * server's sentences, the form and ad, and the answers open below.
 */
export function LeadRow({
  lead,
  showForm = true
}: {
  lead: Lead;
  /** Off when the workspace has only one form. */
  showForm?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const name = lead.name || lead.phone || lead.email || "No name given";
  const phone = lead.phone && lead.name ? formatPhoneNumber(lead.phone) : "";
  const where = [showForm ? lead.formName : null, lead.adName]
    .filter(Boolean)
    .join(" · ");
  return (
    <li>
      <div className="flex items-center gap-3 py-2.5">
        <span
          aria-hidden
          className={cn(
            "size-2 shrink-0 rounded-full",
            STATUS_DOT[lead.status] || "bg-muted-foreground/40"
          )}
        />
        <div className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-2">
          <p className="truncate text-sm font-medium">
            {lead.contactId ? (
              <Link
                href={`/conversations?contact=${lead.contactId}`}
                className="hover:underline"
              >
                {name}
              </Link>
            ) : (
              name
            )}
          </p>
          {phone && (
            <p className="truncate text-xs text-muted-foreground">{phone}</p>
          )}
        </div>
        <span
          className={cn(
            "shrink-0 text-xs",
            STATUS_TEXT[lead.status] || "text-muted-foreground"
          )}
        >
          {LEAD_STATUS_SHORT[lead.status] || lead.statusText}
        </span>
        <span
          className="hidden shrink-0 text-xs text-muted-foreground sm:inline"
          title={formatDateTime(lead.createdAt)}
        >
          {formatWhen(lead.createdAt)}
        </span>
        <button
          type="button"
          aria-expanded={open}
          aria-label={`${open ? "Hide" : "Show"} details for ${name}`}
          onClick={() => setOpen((value) => !value)}
          className="-mr-1.5 flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
        >
          <ChevronDown
            className={cn("size-4 transition", open && "rotate-180")}
          />
        </button>
      </div>
      {open && (
        <div className="mb-3 ml-5 space-y-2 text-xs">
          <p>
            {lead.statusText}
            {lead.messagingText && (
              <span className="block text-muted-foreground">
                {lead.messagingText}
              </span>
            )}
          </p>
          <p className="text-muted-foreground">
            {[where && `From ${where}`, formatWhen(lead.createdAt)]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {lead.answers.length > 0 && <LeadAnswers lead={lead} />}
        </div>
      )}
    </li>
  );
}

/** The form's questions and what they answered. */
export function LeadAnswers({
  lead,
  className
}: {
  lead: Lead;
  className?: string;
}) {
  return (
    <dl
      className={cn(
        "grid gap-x-4 gap-y-1.5 rounded-md bg-muted/40 p-3 text-sm sm:grid-cols-[minmax(0,12rem)_1fr]",
        className
      )}
    >
      {lead.answers.map((answer) => (
        <div key={answer.key} className="contents">
          <dt className="text-xs text-muted-foreground sm:text-sm">
            {answer.label}
          </dt>
          <dd className="break-words">{answer.value || "–"}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Every lead, newest first, by what happened and which form. */
export function LeadsList({
  forms,
  hideWhenEmpty = false
}: {
  forms: LeadForm[];
  /** With no Page connected: past leads still show, an empty list doesn't. */
  hideWhenEmpty?: boolean;
}) {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const [status, setStatus] = useState<LeadStatus | "all">("all");
  const [formId, setFormId] = useState("all");

  const query = useInfiniteQuery({
    queryKey: ["lead-forms", orgId, "leads", status, formId],
    queryFn: ({ pageParam }) =>
      listLeads({
        status: status === "all" ? undefined : status,
        formId: formId === "all" ? undefined : formId,
        before: pageParam || undefined,
        limit: PAGE_SIZE
      }),
    initialPageParam: "",
    getNextPageParam: (last) => last.data.nextBefore || undefined,
    enabled: Boolean(orgId)
  });
  const leads = query.data?.pages.flatMap((page) => page.data.leads) || [];
  const filtered = status !== "all" || formId !== "all";
  if (hideWhenEmpty && !filtered && !leads.length) return null;

  return (
    <section className="rounded-lg bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-lg font-semibold">Leads</h2>
        <div className="flex flex-wrap justify-end gap-2">
          <Select
            value={status}
            onValueChange={(value) => setStatus(value as LeadStatus | "all")}
          >
            <SelectTrigger className="h-9 w-auto bg-white" aria-label="Status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {LEAD_STATUS_FILTERS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {forms.length > 1 && (
            <Select value={formId} onValueChange={setFormId}>
              <SelectTrigger className="h-9 w-auto bg-white" aria-label="Form">
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="all">All forms</SelectItem>
                {forms.map((form) => (
                  <SelectItem key={form.formId} value={form.formId}>
                    {form.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {query.isLoading ? (
        <div className="mt-4 space-y-3">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : query.isError && !leads.length ? (
        <p className="mt-4 text-sm">
          The leads couldn&apos;t be loaded.{" "}
          <button
            type="button"
            className="cursor-pointer font-medium text-primary hover:underline"
            onClick={() => query.refetch()}
          >
            Try again
          </button>
        </p>
      ) : leads.length ? (
        <>
          <ul className="mt-2 divide-y">
            {leads.map((lead) => (
              <LeadRow key={lead.id} lead={lead} showForm={forms.length > 1} />
            ))}
          </ul>
          {query.hasNextPage && (
            <div className="mt-3 border-t pt-3 text-center">
              <Button
                variant="outline"
                size="sm"
                isLoading={query.isFetchingNextPage}
                onClick={() => query.fetchNextPage()}
              >
                Load more
              </Button>
            </div>
          )}
        </>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">
          {filtered ? "No leads match these filters." : "No leads yet."}
        </p>
      )}
    </section>
  );
}
