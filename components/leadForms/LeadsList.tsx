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
import { LEAD_STATUS_FILTERS } from "@/lib/leadForms";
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

/** One lead: who, from which form and ad, and what happened. */
export function LeadRow({ lead }: { lead: Lead }) {
  const [showAnswers, setShowAnswers] = useState(false);
  const name = lead.name || lead.phone || lead.email || "No name given";
  const where = [lead.formName, lead.adName].filter(Boolean).join(" · ");
  return (
    <li className="py-3">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <p className="truncate font-medium">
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
          <p className="truncate text-xs text-muted-foreground">
            {[
              lead.phone && lead.name ? formatPhoneNumber(lead.phone) : "",
              where
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <p
          className="shrink-0 text-xs text-muted-foreground"
          title={formatDateTime(lead.createdAt)}
        >
          {formatWhen(lead.createdAt)}
        </p>
      </div>
      <p className="mt-1.5 flex items-start gap-2 text-sm">
        <span
          aria-hidden
          className={cn(
            "mt-1.5 size-2 shrink-0 rounded-full",
            STATUS_DOT[lead.status] || "bg-muted-foreground/40"
          )}
        />
        <span>
          {lead.statusText}
          {lead.messagingText && (
            <span className="block text-xs text-muted-foreground">
              {lead.messagingText}
            </span>
          )}
        </span>
      </p>
      {lead.answers.length > 0 && (
        <div className="mt-1.5">
          <button
            type="button"
            aria-expanded={showAnswers}
            onClick={() => setShowAnswers((open) => !open)}
            className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            {showAnswers ? "Hide answers" : `Answers (${lead.answers.length})`}
            <ChevronDown
              className={cn("size-3 transition", showAnswers && "rotate-180")}
            />
          </button>
          {showAnswers && <LeadAnswers lead={lead} className="mt-2" />}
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="font-heading text-lg font-semibold">Leads</h2>
        <div className="flex flex-wrap gap-2">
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
              <LeadRow key={lead.id} lead={lead} />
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
          {filtered
            ? "No leads match these filters."
            : "No leads yet. When someone fills your form, they show up here."}
        </p>
      )}
    </section>
  );
}
