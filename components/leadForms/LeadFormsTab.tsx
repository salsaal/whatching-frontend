import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ClipboardList,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Upload,
  Unplug
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

import {
  addWaitingLeads,
  disconnectLeadPage,
  getLeadFormsOverview,
  importPastLeads,
  refreshLeadForms
} from "@/client-api/functions/leadForms";
import type {
  LeadForm,
  LeadFormsOverview,
  LeadPage
} from "@/client-api/types/leadForms.type";
import { PlansLink } from "@/components/billing/PlansLink";
import {
  ChooseLeadPagesDialog,
  useConnectLeadPages
} from "@/components/leadForms/ConnectLeadPages";
import { LeadsList } from "@/components/leadForms/LeadsList";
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
import { formatCount, formatWhen } from "@/lib/displayFormat";
import { dripErrorMessage } from "@/lib/drips";
import {
  disconnectText,
  formStateNote,
  importText,
  LOCKED_TEXT,
  newLeadDripHref,
  waitingLine
} from "@/lib/leadForms";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

const errorText = (error: unknown) =>
  dripErrorMessage(error, "That didn't work. Please try again.");

/** The Meta Ads page's Lead forms tab. */
export function LeadFormsTab() {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const { isOwnerOrAdmin } = useCurrentMembership();
  const connection = useConnectLeadPages();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["lead-forms", orgId],
    queryFn: getLeadFormsOverview,
    enabled: Boolean(orgId)
  });
  const overview = data?.data;

  if (isLoading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading">
        <Skeleton className="h-28 rounded-lg" />
        <Skeleton className="h-48 rounded-lg" />
      </div>
    );
  }
  if (isError || !overview) {
    return (
      <div className="rounded-lg bg-white p-5 text-sm shadow-xs">
        Lead forms couldn&apos;t be loaded.{" "}
        <button
          type="button"
          className="cursor-pointer font-medium text-primary hover:underline"
          onClick={() => refetch()}
        >
          Try again
        </button>
      </div>
    );
  }

  if (!overview.allowed) {
    return (
      <section className="flex flex-col items-start gap-3 rounded-lg bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-lg font-semibold">Lead forms</h2>
          <p className="mt-1 text-sm text-muted-foreground">{LOCKED_TEXT}</p>
        </div>
        <Button asChild>
          <PlansLink>See plans</PlansLink>
        </Button>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      <PagesCard
        overview={overview}
        canManage={isOwnerOrAdmin}
        onConnect={connection.connect}
        isConnecting={connection.isConnecting}
      />
      {overview.pages.length > 0 && (
        <>
          <WaitingLine overview={overview} canManage={isOwnerOrAdmin} />
          <FormsCard overview={overview} canManage={isOwnerOrAdmin} />
          <LeadsList forms={overview.forms} />
        </>
      )}
      <ChooseLeadPagesDialog
        pages={connection.choices}
        onClose={connection.closeChoices}
        onConnected={connection.onConnected}
      />
    </div>
  );
}

function PagesCard({
  overview,
  canManage,
  onConnect,
  isConnecting
}: {
  overview: LeadFormsOverview;
  canManage: boolean;
  onConnect: () => void;
  isConnecting: boolean;
}) {
  const pages = overview.pages;
  return (
    <section className="rounded-lg bg-white p-5 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-heading text-lg font-semibold">Facebook Pages</h2>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            People who fill an instant form on your Facebook or Instagram ads
            become WhatsApp contacts here, with their answers.
          </p>
        </div>
        {canManage && pages.length > 0 && (
          <Button
            variant="outline"
            className="shrink-0"
            onClick={onConnect}
            isLoading={isConnecting}
          >
            <Plus className="size-4" />
            Connect a Page
          </Button>
        )}
      </div>

      {pages.length ? (
        <ul className="mt-4 divide-y border-t">
          {pages.map((page) => (
            <PageRow
              key={page.pageId}
              page={page}
              canManage={canManage}
              onConnect={onConnect}
              isConnecting={isConnecting}
            />
          ))}
        </ul>
      ) : (
        <div className="mt-4 flex flex-col items-start gap-3 rounded-lg border border-dashed p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            {canManage
              ? "Connect the Facebook Page your lead ads run on."
              : "No Facebook Page is connected yet. The workspace owner or an admin can connect one."}
          </p>
          {canManage && (
            <Button
              className="shrink-0"
              onClick={onConnect}
              isLoading={isConnecting}
            >
              Connect Facebook Page
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

function PageRow({
  page,
  canManage,
  onConnect,
  isConnecting
}: {
  page: LeadPage;
  canManage: boolean;
  onConnect: () => void;
  isConnecting: boolean;
}) {
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["lead-forms"] });
  const connected = page.status === "connected";

  const { mutate: refreshForms, isPending: isRefreshing } = useMutation({
    mutationFn: () => refreshLeadForms(page.pageId),
    meta: { showToast: false },
    onSuccess: ({ data }) => {
      toast.success(
        data.forms === 1
          ? "Forms checked: 1 form on this Page."
          : `Forms checked: ${formatCount(data.forms)} forms on this Page.`
      );
      refresh();
    },
    onError: (error) => toast.error(errorText(error))
  });
  const { mutate: disconnect, isPending: isDisconnecting } = useMutation({
    mutationFn: () => disconnectLeadPage(page.pageId),
    meta: { showToast: false },
    onSuccess: () => {
      toast.success(`${page.name} is disconnected.`);
      setConfirmOpen(false);
      refresh();
    },
    onError: (error) => toast.error(errorText(error))
  });

  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="truncate font-medium">{page.name}</p>
        {connected ? (
          <p className="text-xs text-muted-foreground">
            {page.lastLeadAt
              ? `Last lead ${formatWhen(page.lastLeadAt)}`
              : "Connected. No leads yet."}
          </p>
        ) : (
          <p className="flex items-start gap-1.5 text-sm text-amber-800">
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
            {page.problemText || "Leads from this Page have stopped."}
          </p>
        )}
      </div>
      {canManage && (
        <div className="flex shrink-0 items-center gap-1">
          {!connected && (
            <Button size="sm" onClick={onConnect} isLoading={isConnecting}>
              Connect again
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label={`More for ${page.name}`}
              >
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                disabled={isRefreshing}
                onSelect={() => refreshForms()}
              >
                <RefreshCw className="size-4" />
                Check for new forms
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => setConfirmOpen(true)}
              >
                <Unplug className="size-4" />
                Disconnect
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect {page.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              {disconnectText(page.name)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDisconnecting}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={isDisconnecting}
              onClick={(event) => {
                event.preventDefault();
                disconnect();
              }}
            >
              Disconnect
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

/** Leads kept while there was no plan, with the button to add them. */
function WaitingLine({
  overview,
  canManage
}: {
  overview: LeadFormsOverview;
  canManage: boolean;
}) {
  const queryClient = useQueryClient();
  const waiting = overview.counts.waiting;
  const { mutate: addNow, isPending } = useMutation({
    mutationFn: addWaitingLeads,
    meta: { showToast: false },
    onSuccess: () => {
      toast.success("Adding the waiting leads. This can take a few minutes.");
      queryClient.invalidateQueries({ queryKey: ["lead-forms"] });
    },
    onError: (error) => toast.error(errorText(error))
  });
  if (!waiting) return null;
  return (
    <div className="flex flex-col gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950 sm:flex-row sm:items-center">
      <AlertCircle className="hidden size-4 shrink-0 text-amber-600 sm:block" />
      <p className="min-w-0 flex-1">{waitingLine(waiting)}</p>
      {canManage && (
        <Button
          size="sm"
          className="h-8 shrink-0"
          isLoading={isPending}
          onClick={() => addNow()}
        >
          Add waiting leads now
        </Button>
      )}
    </div>
  );
}

function FormsCard({
  overview,
  canManage
}: {
  overview: LeadFormsOverview;
  canManage: boolean;
}) {
  const { forms, counts, rules } = overview;
  const [importForm, setImportForm] = useState<LeadForm | null>(null);
  const totals = [
    `${formatCount(counts.total)} ${counts.total === 1 ? "lead" : "leads"}`,
    counts.added > 0 && `${formatCount(counts.added)} added to contacts`,
    counts.checkPhone > 0 &&
      `${formatCount(counts.checkPhone)} to check the phone number`,
    counts.noPhone > 0 && `${formatCount(counts.noPhone)} without a phone`,
    counts.failed > 0 && `${formatCount(counts.failed)} couldn't be read`
  ].filter(Boolean);

  return (
    <section className="rounded-lg bg-white p-5 shadow-xs">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
        <h2 className="font-heading text-lg font-semibold">Forms</h2>
        {counts.total > 0 && (
          <p className="text-sm text-muted-foreground">{totals.join(" · ")}</p>
        )}
      </div>
      {forms.length ? (
        <ul className="mt-3 divide-y border-t">
          {forms.map((form) => (
            <FormRow
              key={form.formId}
              form={form}
              canManage={canManage}
              onImport={() => setImportForm(form)}
            />
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          No forms on your Pages yet. Forms you make in Meta Ads Manager show up
          here.
        </p>
      )}
      <ImportDialog
        form={importForm}
        max={rules.importMax}
        onClose={() => setImportForm(null)}
      />
    </section>
  );
}

function FormRow({
  form,
  canManage,
  onImport
}: {
  form: LeadForm;
  canManage: boolean;
  onImport: () => void;
}) {
  const note = formStateNote(form);
  return (
    <li className="flex items-start justify-between gap-3 py-3">
      <div className="flex min-w-0 gap-3">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <ClipboardList className="size-4" />
        </span>
        <div className="min-w-0 space-y-1">
          <p className="flex flex-wrap items-center gap-x-2 font-medium">
            <span className="truncate">{form.name}</span>
            {note && (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-normal",
                  form.missing
                    ? "bg-red-50 text-red-700"
                    : "bg-muted text-muted-foreground"
                )}
              >
                {note}
              </span>
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            {formatCount(form.leadCount)}{" "}
            {form.leadCount === 1 ? "lead" : "leads"}
            {form.lastLeadAt && ` · last ${formatWhen(form.lastLeadAt)}`}
            {` · tagged “${form.tag}”`}
          </p>
          <p className="text-xs">
            {form.drips.length ? (
              <>
                <span className="text-muted-foreground">Starts </span>
                {form.drips.map((drip, index) => (
                  <span key={drip.id}>
                    {index > 0 && ", "}
                    <Link
                      href={`/drips/${drip.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {drip.name}
                    </Link>
                  </span>
                ))}
              </>
            ) : (
              <>
                <span className="text-muted-foreground">No drip yet. </span>
                <Link
                  href={newLeadDripHref(form.formId)}
                  className="font-medium text-primary hover:underline"
                >
                  Make one
                </Link>
              </>
            )}
          </p>
        </div>
      </div>
      {canManage && !form.missing && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-8 shrink-0"
              aria-label={`More for ${form.name}`}
            >
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onImport}>
              <Upload className="size-4" />
              Import past leads
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  );
}

function ImportDialog({
  form,
  max,
  onClose
}: {
  form: LeadForm | null;
  max: number;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { mutate: start, isPending } = useMutation({
    mutationFn: () => importPastLeads(form?.formId || ""),
    meta: { showToast: false },
    onSuccess: () => {
      toast.success(
        "Importing past leads. They show up here and in Contacts in a few minutes."
      );
      queryClient.invalidateQueries({ queryKey: ["lead-forms"] });
      onClose();
    },
    onError: (error) => toast.error(errorText(error))
  });
  return (
    <AlertDialog
      open={Boolean(form)}
      onOpenChange={(open) => !open && onClose()}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Import past leads from {form?.name}?
          </AlertDialogTitle>
          <AlertDialogDescription>{importText(max)}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            onClick={(event) => {
              event.preventDefault();
              start();
            }}
          >
            Import
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
