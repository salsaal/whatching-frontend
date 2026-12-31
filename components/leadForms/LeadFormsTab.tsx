import { type ReactNode, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  BellOff,
  ClipboardList,
  MessageSquareText,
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
  importPastLeads,
  refreshLeadForms,
  removeLeadFormWelcome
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
import { LeadFormWelcomeDialog } from "@/components/leadForms/LeadFormWelcomeDialog";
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
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { useLeadFormsOverview } from "@/hooks/useLeadFormsAccess";
import {
  formatCount,
  formatWhen,
  humanizeTemplateName
} from "@/lib/displayFormat";
import { dripErrorMessage } from "@/lib/drips";
import {
  disconnectText,
  formStateNote,
  importText,
  leadCountText,
  leadWarningChips,
  LOCKED_TEXT,
  newLeadDripHref,
  PAGES_INTRO_TEXT,
  waitingLine,
  WELCOME_OFF_TEXT,
  welcomeFollowUpsText
} from "@/lib/leadForms";
import { cn } from "@/lib/utils";

const errorText = (error: unknown) =>
  dripErrorMessage(error, "That didn't work. Please try again.");

/** The Meta Ads page's Lead forms tab. */
export function LeadFormsTab() {
  const { isOwnerOrAdmin } = useCurrentMembership();
  const connection = useConnectLeadPages();

  const { data, isLoading, isError, refetch, available } =
    useLeadFormsOverview();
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

  // Not open to this workspace yet: nothing at all.
  if (!available) return null;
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
      {overview.pages.length > 0 ? (
        <>
          <WaitingLine overview={overview} canManage={isOwnerOrAdmin} />
          <FormsCard overview={overview} canManage={isOwnerOrAdmin} />
          <LeadsList forms={overview.forms} />
        </>
      ) : (
        // Leads from a Page that was disconnected are still theirs to see.
        <LeadsList forms={overview.forms} hideWhenEmpty />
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
            {PAGES_INTRO_TEXT}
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
              : "No Page connected yet. An owner or admin can connect one."}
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
    <li className="flex items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="truncate font-medium">{page.name}</p>
        {connected ? (
          <p className="text-xs text-muted-foreground">
            {page.lastLeadAt
              ? `Last lead ${formatWhen(page.lastLeadAt)}`
              : "No leads yet"}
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
  const [welcomeForm, setWelcomeForm] = useState<LeadForm | null>(null);
  const [offForm, setOffForm] = useState<LeadForm | null>(null);
  const warnings = leadWarningChips(counts);

  return (
    <section className="rounded-lg bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h2 className="font-heading text-lg font-semibold">Forms</h2>
        {counts.total > 0 && (
          <span className="text-sm text-muted-foreground">
            {leadCountText(counts.total)}
          </span>
        )}
        {warnings.map((warning) => (
          <span
            key={warning}
            className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-800"
          >
            <AlertCircle className="size-3" />
            {warning}
          </span>
        ))}
      </div>
      {forms.length ? (
        <ul className="mt-3 divide-y border-t">
          {forms.map((form) => (
            <FormRow
              key={form.formId}
              form={form}
              canManage={canManage}
              onImport={() => setImportForm(form)}
              onChooseWelcome={() => setWelcomeForm(form)}
              onTurnOffWelcome={() => setOffForm(form)}
            />
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          No forms yet. Forms you make in Meta Ads Manager show up here.
        </p>
      )}
      <ImportDialog
        form={importForm}
        max={rules.importMax}
        onClose={() => setImportForm(null)}
      />
      <LeadFormWelcomeDialog
        form={welcomeForm}
        onClose={() => setWelcomeForm(null)}
      />
      <TurnOffWelcomeDialog form={offForm} onClose={() => setOffForm(null)} />
    </section>
  );
}

function FormRow({
  form,
  canManage,
  onImport,
  onChooseWelcome,
  onTurnOffWelcome
}: {
  form: LeadForm;
  canManage: boolean;
  onImport: () => void;
  onChooseWelcome: () => void;
  onTurnOffWelcome: () => void;
}) {
  const note = formStateNote(form);
  const canChange = canManage && !form.missing;
  // Only servers with the welcome message send the key.
  const hasWelcome = "welcome" in form;
  const welcome = form.welcome || null;
  return (
    <li className="flex items-start justify-between gap-3 py-3">
      <div className="flex min-w-0 gap-3">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <ClipboardList className="size-4" />
        </span>
        <div className="min-w-0 space-y-1">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="truncate font-medium">{form.name}</span>
            {note && (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs",
                  form.missing
                    ? "bg-red-50 text-red-700"
                    : "bg-muted text-muted-foreground"
                )}
              >
                {note}
              </span>
            )}
            <span className="text-xs text-muted-foreground">
              {leadCountText(form.leadCount)}
              {form.lastLeadAt && ` · last ${formatWhen(form.lastLeadAt)}`}
            </span>
          </p>
          <FormMessages
            form={form}
            hasWelcome={hasWelcome}
            canChange={canChange}
            onChooseWelcome={onChooseWelcome}
          />
          {welcome?.needsFix && (
            <p className="flex items-start gap-1.5 text-xs text-amber-800">
              <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
              {welcome.pausedReasonText ||
                "The welcome message is paused. Choose another template."}
            </p>
          )}
        </div>
      </div>
      {canChange && (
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
            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
              Leads are tagged “{form.tag}”
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {welcome && (
              <>
                <DropdownMenuItem onSelect={onChooseWelcome}>
                  <MessageSquareText className="size-4" />
                  Change welcome message
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onTurnOffWelcome}>
                  <BellOff className="size-4" />
                  Turn off welcome message
                </DropdownMenuItem>
              </>
            )}
            <DropdownMenuItem asChild>
              <Link href={newLeadDripHref(form.formId)}>
                <Plus className="size-4" />
                New drip from this form
              </Link>
            </DropdownMenuItem>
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

/**
 * One short line: "Welcome: Spring hello · + 2 follow-ups", then the drips
 * the form starts, or a single link to add one.
 */
function FormMessages({
  form,
  hasWelcome,
  canChange,
  onChooseWelcome
}: {
  form: LeadForm;
  hasWelcome: boolean;
  canChange: boolean;
  onChooseWelcome: () => void;
}) {
  const welcome = form.welcome || null;
  const followUps = welcome ? welcomeFollowUpsText(welcome.followUps) : "";
  const link = "font-medium text-primary hover:underline";
  const parts: ReactNode[] = [];

  if (welcome) {
    parts.push(
      <span key="welcome" className="inline-flex items-center gap-1.5">
        <span>
          <span className="text-muted-foreground">Welcome: </span>
          {humanizeTemplateName(welcome.templateName || "") || "A template"}
        </span>
        {welcome.status === "paused" && !welcome.needsFix && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
            Paused
          </span>
        )}
      </span>
    );
    if (followUps)
      parts.push(
        <Link
          key="follow-ups"
          href={`/drips/${welcome.dripId}`}
          className={link}
        >
          {followUps}
        </Link>
      );
  } else if (hasWelcome && canChange) {
    parts.push(
      <button
        key="welcome"
        type="button"
        className={cn(link, "cursor-pointer")}
        onClick={onChooseWelcome}
      >
        Add welcome message
      </button>
    );
  }

  if (form.drips.length) {
    parts.push(
      <span key="drips">
        <span className="text-muted-foreground">
          {form.drips.length === 1 ? "Drip: " : "Drips: "}
        </span>
        {form.drips.map((drip, index) => (
          <span key={drip.id}>
            {index > 0 && ", "}
            <Link href={`/drips/${drip.id}`} className={link}>
              {drip.name}
            </Link>
          </span>
        ))}
      </span>
    );
  } else if (!form.missing && (welcome || !hasWelcome || !canChange)) {
    parts.push(
      <Link key="drips" href={newLeadDripHref(form.formId)} className={link}>
        {welcome ? "Add follow-up" : "Add a drip"}
      </Link>
    );
  }

  if (!parts.length) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
      {parts.map((part, index) => (
        <span key={index} className="inline-flex items-center gap-1.5">
          {index > 0 && (
            <span aria-hidden className="text-muted-foreground">
              ·
            </span>
          )}
          {part}
        </span>
      ))}
    </p>
  );
}

function TurnOffWelcomeDialog({
  form,
  onClose
}: {
  form: LeadForm | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { mutate: turnOff, isPending } = useMutation({
    mutationFn: () => removeLeadFormWelcome(form?.formId || ""),
    meta: { showToast: false },
    onSuccess: () => {
      toast.success("Welcome message is off.");
      queryClient.invalidateQueries({ queryKey: ["lead-forms"] });
      queryClient.invalidateQueries({ queryKey: ["drips"] });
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
          <AlertDialogTitle>Turn off the welcome message?</AlertDialogTitle>
          <AlertDialogDescription>{WELCOME_OFF_TEXT}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-white hover:bg-destructive/90"
            disabled={isPending}
            onClick={(event) => {
              event.preventDefault();
              turnOff();
            }}
          >
            Turn off
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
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
