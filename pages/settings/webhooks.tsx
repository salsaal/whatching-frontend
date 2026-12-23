"use client";

import {
  BookOpen,
  Check,
  Copy,
  KeyRound,
  Loader2,
  MoreHorizontal,
  Plus,
  Webhook as WebhookIcon
} from "lucide-react";
import Link from "next/link";
import { Fragment, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { getApiErrorMessage } from "@/client-api/functions/bot";
import {
  createDeveloperWebhook,
  deleteDeveloperWebhook,
  listDeveloperWebhookDeliveries,
  listDeveloperWebhooks,
  rotateDeveloperWebhookSecret,
  testDeveloperWebhook,
  updateDeveloperWebhook
} from "@/client-api/functions/developerWebhooks";
import type {
  DeveloperWebhook,
  DeveloperWebhookEvent
} from "@/client-api/types/developerWebhooks.type";
import { PlansLink } from "@/components/billing/PlansLink";
import { NoAccess } from "@/components/common/NoAccess";
import { SettingsBackLink } from "@/components/settings/SettingsBackLink";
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
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DetailLoadingSkeleton } from "@/components/ui/loading-skeletons";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import AppLayout from "@/layouts/AppLayout";
import {
  DELIVERY_STATUS,
  isConnectedAppWebhook,
  MAX_WEBHOOKS,
  settingsWebhookCount,
  WebhookTone,
  deliveryAnswerText,
  eventDescription,
  testResultText,
  triesText,
  webhookAddedByText,
  webhookEventsText,
  webhookStatusLine,
  webhookUrlProblem
} from "@/lib/developerWebhooks";
import { formatWhen } from "@/lib/displayFormat";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

/** The developer guide on the website, as on the API keys page. */
const DEVELOPER_GUIDE_URL = "https://www.whatching.com/developers";

const TONE_TEXT: Record<WebhookTone, string> = {
  muted: "text-muted-foreground",
  green: "text-emerald-700",
  red: "text-destructive",
  amber: "text-amber-700"
};

/** "example.com", for titles; the full address stays in the row. */
const hostOf = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

type FormState = {
  /** Unset for a new webhook. */
  hook: DeveloperWebhook | null;
  url: string;
  events: string[];
};

function WebhooksContent() {
  const queryClient = useQueryClient();
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const queryKey = ["developer-webhooks", orgId];
  const hooksQuery = useQuery({
    queryKey,
    queryFn: listDeveloperWebhooks,
    enabled: Boolean(orgId)
  });
  const allowed = hooksQuery.data?.data?.allowed;
  const webhooks = hooksQuery.data?.data?.webhooks || [];
  const events = hooksQuery.data?.data?.events || [];
  // Connected apps (Zapier, Make…) have their own limit on the server.
  const ownCount = settingsWebhookCount(webhooks);
  const canAdd = Boolean(allowed) && ownCount < MAX_WEBHOOKS;
  const ownHooks = webhooks.filter((hook) => !isConnectedAppWebhook(hook));
  const appHooks = webhooks.filter(isConnectedAppWebhook);

  const [form, setForm] = useState<FormState | null>(null);
  const [showFormProblem, setShowFormProblem] = useState(false);
  const [shownSecret, setShownSecret] = useState<{
    url: string;
    secret: string;
    message: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [rotating, setRotating] = useState<DeveloperWebhook | null>(null);
  const [deleting, setDeleting] = useState<DeveloperWebhook | null>(null);
  const [viewing, setViewing] = useState<DeveloperWebhook | null>(null);
  const [testResults, setTestResults] = useState<
    Record<string, { ok: boolean; text: string }>
  >({});
  const [testingId, setTestingId] = useState<string | null>(null);
  const [switchingId, setSwitchingId] = useState<string | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey });

  const openNew = () => {
    setShowFormProblem(false);
    setForm({
      hook: null,
      url: "",
      events: events.map((event) => event.name)
    });
  };
  const openEdit = (hook: DeveloperWebhook) => {
    setShowFormProblem(false);
    setForm({ hook, url: hook.url, events: hook.events });
  };

  const showSecret = (
    url: string,
    secret: string,
    message: string | undefined,
    fallback: string
  ) => {
    setCopied(false);
    setShownSecret({ url, secret, message: message || fallback });
  };

  const { mutate: create, isPending: isCreating } = useMutation({
    mutationFn: createDeveloperWebhook,
    meta: { showToast: false },
    onSuccess: (response) => {
      setForm(null);
      showSecret(
        response.data.webhook.url,
        response.data.secret,
        response.message,
        "Copy the signing secret now. For your safety we won't show it again."
      );
      void refresh();
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "We couldn't add the webhook."))
  });

  const { mutate: save, isPending: isSaving } = useMutation({
    mutationFn: updateDeveloperWebhook,
    meta: { showToast: false },
    onSuccess: () => {
      setForm(null);
      toast.success("Webhook saved.");
      void refresh();
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "We couldn't save the webhook."))
  });

  const { mutate: setStatus } = useMutation({
    mutationFn: updateDeveloperWebhook,
    meta: { showToast: false },
    onMutate: ({ id }) => setSwitchingId(id),
    onSuccess: (response) => {
      toast.success(
        response.data.webhook.status === "active"
          ? "Webhook turned on."
          : "Webhook paused."
      );
      void refresh();
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "We couldn't change the webhook.")),
    onSettled: () => setSwitchingId(null)
  });

  const { mutate: rotate, isPending: isRotating } = useMutation({
    mutationFn: rotateDeveloperWebhookSecret,
    meta: { showToast: false },
    onSuccess: (response) => {
      setRotating(null);
      showSecret(
        response.data.webhook.url,
        response.data.secret,
        response.message,
        "Copy the new signing secret now. The old one stops working straight away."
      );
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "We couldn't make a new secret."))
  });

  const { mutate: remove, isPending: isRemoving } = useMutation({
    mutationFn: deleteDeveloperWebhook,
    meta: { showToast: false },
    onSuccess: () => {
      toast.success("Webhook deleted.");
      setDeleting(null);
      void refresh();
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "We couldn't delete the webhook."))
  });

  const { mutate: sendTest } = useMutation({
    mutationFn: testDeveloperWebhook,
    meta: { showToast: false },
    onMutate: (id) => setTestingId(id),
    onSuccess: (response, id) => {
      setTestResults((current) => ({
        ...current,
        [id]: { ok: response.data.ok, text: testResultText(response.data) }
      }));
      void refresh();
    },
    onError: (error, id) =>
      setTestResults((current) => ({
        ...current,
        [id]: {
          ok: false,
          text: getApiErrorMessage(error, "We couldn't send the test.")
        }
      })),
    onSettled: () => setTestingId(null)
  });

  const submitForm = () => {
    if (!form) return;
    const urlProblem = webhookUrlProblem(form.url);
    if (urlProblem || !form.events.length) {
      setShowFormProblem(true);
      return;
    }
    const input = { url: form.url.trim(), events: form.events };
    if (form.hook) save({ id: form.hook.id, ...input });
    else create(input);
  };

  const copySecret = async () => {
    if (!shownSecret) return;
    try {
      await navigator.clipboard.writeText(shownSecret.secret);
      setCopied(true);
      toast.success("Signing secret copied.");
    } catch {
      toast.error("Couldn't copy. Select the secret and copy it yourself.");
    }
  };

  const formUrlProblem = form ? webhookUrlProblem(form.url) : null;
  const isSubmitting = isCreating || isSaving;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <SettingsBackLink />
      <section className="flex flex-col gap-4 rounded-lg bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-sm bg-primary/10 text-primary">
            <WebhookIcon className="size-5" />
          </div>
          <div>
            <p className="text-sm font-medium text-primary">Settings</p>
            <h1 className="font-heading text-3xl font-semibold">Webhooks</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              We tell your server as things happen, like a new message, a new
              contact or a form filled in.
            </p>
          </div>
        </div>
        {canAdd && webhooks.length > 0 && (
          <Button type="button" className="shrink-0" onClick={openNew}>
            <Plus className="size-4" />
            Add webhook
          </Button>
        )}
      </section>

      {hooksQuery.isError ? (
        <QueryErrorState message="Webhooks could not be loaded." />
      ) : hooksQuery.isLoading ? (
        <section className="space-y-3 rounded-lg bg-white p-5 shadow-xs">
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-5 w-2/3" />
        </section>
      ) : (
        <>
          {!allowed && (
            <section className="rounded-lg bg-white p-5 text-sm shadow-xs">
              <p className="font-medium">Webhooks are part of the Pro plan</p>
              <p className="mt-1 text-muted-foreground">
                {webhooks.length
                  ? "Your webhooks below don't send anything on your current plan. Upgrade to use them again, or delete the ones you no longer need."
                  : "Upgrade to get events on your own server as they happen."}
              </p>
              <Button asChild className="mt-4">
                <PlansLink>Upgrade</PlansLink>
              </Button>
            </section>
          )}

          {(allowed || webhooks.length > 0) && (
            <section className="overflow-hidden rounded-lg bg-white shadow-xs">
              {webhooks.length ? (
                <ul className="divide-y">
                  {[...ownHooks, ...appHooks].map((hook, index) => (
                    <Fragment key={hook.id}>
                      {appHooks.length > 0 && index === ownHooks.length && (
                        <li className="bg-muted/30 px-4 py-2.5">
                          <p className="text-sm font-medium">Connected apps</p>
                          <p className="text-xs text-muted-foreground">
                            Apps like Zapier add these for you. Delete one here
                            and that app stops getting events.
                          </p>
                        </li>
                      )}
                      <WebhookRow
                        key={hook.id}
                        hook={hook}
                        events={events}
                        allowed={Boolean(allowed)}
                        testing={testingId === hook.id}
                        switching={switchingId === hook.id}
                        testResult={testResults[hook.id]}
                        onSwitch={(on) =>
                          setStatus({
                            id: hook.id,
                            status: on ? "active" : "paused"
                          })
                        }
                        onTest={() => sendTest(hook.id)}
                        onDeliveries={() => setViewing(hook)}
                        onEdit={() => openEdit(hook)}
                        onRotate={() => setRotating(hook)}
                        onDelete={() => setDeleting(hook)}
                      />
                    </Fragment>
                  ))}
                </ul>
              ) : (
                <div className="p-6 text-center text-sm">
                  <p className="font-medium">No webhooks yet</p>
                  <p className="mt-1 text-muted-foreground">
                    Add your server&apos;s address and choose what it hears
                    about.
                  </p>
                  <Button type="button" className="mt-4" onClick={openNew}>
                    <Plus className="size-4" />
                    Add webhook
                  </Button>
                </div>
              )}
              <p className="border-t bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground">
                Every event is signed with the webhook&apos;s signing secret, so
                your server can check it came from us.
                {allowed && ownCount >= MAX_WEBHOOKS
                  ? ` You can have up to ${MAX_WEBHOOKS} webhooks.`
                  : ""}
              </p>
            </section>
          )}

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            <a
              href={DEVELOPER_GUIDE_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 font-medium text-primary underline-offset-2 hover:underline"
            >
              <BookOpen className="size-4" />
              Developer guide
            </a>
            <Link
              href="/settings/api-keys"
              className="inline-flex items-center gap-2 font-medium text-primary underline-offset-2 hover:underline"
            >
              <KeyRound className="size-4" />
              API keys
            </Link>
          </div>
        </>
      )}

      {/* Add or edit */}
      <Dialog
        open={Boolean(form)}
        onOpenChange={(open) => {
          if (!open && !isSubmitting) setForm(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              submitForm();
            }}
            className="space-y-4"
          >
            <DialogHeader>
              <DialogTitle>
                {form?.hook ? "Edit webhook" : "Add webhook"}
              </DialogTitle>
              <DialogDescription>
                We send each event to this address as a signed POST request.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="webhook-url">Your server&apos;s address</Label>
              <Input
                id="webhook-url"
                value={form?.url || ""}
                inputMode="url"
                maxLength={500}
                placeholder="https://example.com/whatching"
                autoFocus
                aria-invalid={showFormProblem && Boolean(formUrlProblem)}
                onChange={(event) =>
                  setForm((current) =>
                    current ? { ...current, url: event.target.value } : current
                  )
                }
              />
              {showFormProblem && formUrlProblem && (
                <p className="text-xs text-destructive">{formUrlProblem}</p>
              )}
            </div>
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-medium">What to send</legend>
              <div className="max-h-72 space-y-1 overflow-y-auto rounded-md border p-2">
                {events.map((event) => {
                  const id = `webhook-event-${event.name}`;
                  const checked = Boolean(form?.events.includes(event.name));
                  return (
                    <label
                      key={event.name}
                      htmlFor={id}
                      className="flex cursor-pointer items-start gap-2.5 rounded-sm px-2 py-1.5 hover:bg-muted/50"
                    >
                      <Checkbox
                        id={id}
                        checked={checked}
                        className="mt-0.5"
                        onCheckedChange={(next) =>
                          setForm((current) =>
                            current
                              ? {
                                  ...current,
                                  events: next
                                    ? [...current.events, event.name]
                                    : current.events.filter(
                                        (name) => name !== event.name
                                      )
                                }
                              : current
                          )
                        }
                      />
                      <span className="min-w-0 text-sm">
                        {event.description}
                        <span className="ml-1.5 font-mono text-xs text-muted-foreground">
                          {event.name}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
              {showFormProblem && !form?.events.length && (
                <p className="text-xs text-destructive">
                  Choose at least one event.
                </p>
              )}
            </fieldset>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => setForm(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="size-4 animate-spin" />}
                {form?.hook ? "Save" : "Add webhook"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Shown once: it closes only on "I've copied it". */}
      <AlertDialog open={Boolean(shownSecret)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Signing secret for {shownSecret ? hostOf(shownSecret.url) : ""}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {shownSecret?.message}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex items-center gap-2">
            <Input
              readOnly
              value={shownSecret?.secret || ""}
              aria-label="Signing secret"
              className="font-mono text-xs"
              onFocus={(event) => event.currentTarget.select()}
            />
            <Button
              type="button"
              variant="outline"
              className="shrink-0"
              onClick={() => void copySecret()}
            >
              {copied ? (
                <Check className="size-4" />
              ) : (
                <Copy className="size-4" />
              )}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setShownSecret(null)}>
              I&apos;ve copied it
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(rotating)}
        onOpenChange={(open) => {
          if (!open && !isRotating) setRotating(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Make a new signing secret?</AlertDialogTitle>
            <AlertDialogDescription>
              The old secret for {rotating ? hostOf(rotating.url) : ""} stops
              working straight away. Until you put the new one on your server,
              it will turn our events away.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isRotating}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={isRotating}
              onClick={(event) => {
                event.preventDefault();
                if (rotating) rotate(rotating.id);
              }}
            >
              {isRotating && <Loader2 className="size-4 animate-spin" />}
              Make new secret
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open && !isRemoving) setDeleting(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this webhook?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting ? hostOf(deleting.url) : ""} stops getting events, and
              its delivery history is deleted too. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isRemoving}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={isRemoving}
              onClick={(event) => {
                event.preventDefault();
                if (deleting) remove(deleting.id);
              }}
            >
              {isRemoving && <Loader2 className="size-4 animate-spin" />}
              Delete webhook
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <DeliveriesDialog
        hook={viewing}
        events={events}
        onOpenChange={(open) => {
          if (!open) setViewing(null);
        }}
      />
    </div>
  );
}

function WebhookRow({
  hook,
  events,
  allowed,
  testing,
  switching,
  testResult,
  onSwitch,
  onTest,
  onDeliveries,
  onEdit,
  onRotate,
  onDelete
}: {
  hook: DeveloperWebhook;
  events: DeveloperWebhookEvent[];
  allowed: boolean;
  testing: boolean;
  switching: boolean;
  testResult?: { ok: boolean; text: string };
  onSwitch: (on: boolean) => void;
  onTest: () => void;
  onDeliveries: () => void;
  onEdit: () => void;
  onRotate: () => void;
  onDelete: () => void;
}) {
  const host = hostOf(hook.url);
  const status = webhookStatusLine(hook);
  const isOn = hook.status === "active";
  const switchId = `webhook-on-${hook.id}`;
  // The app manages its own address and events; changing them here breaks it.
  const isAppHook = isConnectedAppWebhook(hook);
  return (
    <li className="space-y-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          {isAppHook && (
            <p className="text-xs font-medium text-primary">
              {webhookAddedByText(hook)}
            </p>
          )}
          <p className="break-all font-mono text-sm font-medium">{hook.url}</p>
          <p className="text-xs text-muted-foreground">
            {webhookEventsText(hook.events, events)}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Label
            htmlFor={switchId}
            className="text-xs font-normal text-muted-foreground"
          >
            {isOn ? "On" : hook.status === "disabled" ? "Off" : "Paused"}
          </Label>
          <Switch
            id={switchId}
            checked={isOn}
            disabled={!allowed || switching}
            aria-label={`Send events to ${host}`}
            onCheckedChange={onSwitch}
          />
        </div>
      </div>

      {hook.status === "disabled" ? (
        <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-800">
          {status.text}
        </p>
      ) : (
        <p className={cn("text-xs", TONE_TEXT[status.tone])}>{status.text}</p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!allowed || !isOn || testing}
          title={isOn ? undefined : "Turn the webhook on first."}
          onClick={onTest}
        >
          {testing && <Loader2 className="size-4 animate-spin" />}
          Send test
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onDeliveries}
        >
          Recent deliveries
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`More for ${host}`}
            >
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {!isAppHook && (
              <>
                <DropdownMenuItem disabled={!allowed} onSelect={onEdit}>
                  Edit
                </DropdownMenuItem>
                <DropdownMenuItem disabled={!allowed} onSelect={onRotate}>
                  New signing secret
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            )}
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {testResult && (
          <span
            role="status"
            className={cn(
              "text-xs",
              testResult.ok ? "text-emerald-700" : "text-destructive"
            )}
          >
            {testResult.text}
          </span>
        )}
      </div>
    </li>
  );
}

const DELIVERY_TONE: Record<WebhookTone, string> = {
  muted: "bg-muted text-muted-foreground",
  green: "bg-emerald-50 text-emerald-700",
  red: "bg-red-50 text-red-700",
  amber: "bg-amber-50 text-amber-700"
};

function DeliveriesDialog({
  hook,
  events,
  onOpenChange
}: {
  hook: DeveloperWebhook | null;
  events: DeveloperWebhookEvent[];
  onOpenChange: (open: boolean) => void;
}) {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const query = useQuery({
    queryKey: ["developer-webhook-deliveries", orgId, hook?.id],
    queryFn: () => listDeveloperWebhookDeliveries(hook?.id as string),
    enabled: Boolean(hook?.id),
    refetchOnMount: "always"
  });
  const deliveries = query.data?.data?.deliveries || [];

  return (
    <Dialog open={Boolean(hook)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Recent deliveries</DialogTitle>
          <DialogDescription className="break-all">
            The last 50 events sent to {hook?.url}.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] overflow-y-auto">
          {query.isError ? (
            <QueryErrorState message="Deliveries could not be loaded." />
          ) : query.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-full" />
            </div>
          ) : deliveries.length ? (
            <ul className="divide-y rounded-md border">
              {deliveries.map((delivery) => {
                const status = DELIVERY_STATUS[delivery.status];
                return (
                  <li
                    key={delivery.id}
                    className="flex flex-col gap-1 px-3 py-2.5 text-sm sm:flex-row sm:items-center sm:gap-3"
                  >
                    <span className="w-32 shrink-0 text-xs text-muted-foreground">
                      {formatWhen(delivery.createdAt)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">
                        {eventDescription(delivery.event, events)}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {deliveryAnswerText(delivery)} ·{" "}
                        {triesText(delivery.attempts)}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "w-fit shrink-0 rounded-full px-2 py-0.5 text-xs font-medium",
                        DELIVERY_TONE[status.tone]
                      )}
                    >
                      {status.label}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
              Nothing sent yet. Use Send test to try it.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Owners and admins only: agents get the No-access panel. */
function OwnerOrAdminGate({ children }: { children: React.ReactNode }) {
  const { isOwnerOrAdmin, isLoading } = useCurrentMembership();
  if (isLoading) {
    return (
      <div className="mx-auto max-w-3xl">
        <DetailLoadingSkeleton />
      </div>
    );
  }
  if (!isOwnerOrAdmin) {
    return <NoAccess feature="Webhooks" accessLabel="owner or admin" />;
  }
  return <>{children}</>;
}

export default function WebhooksSettingsPage() {
  return (
    <AppLayout>
      <OwnerOrAdminGate>
        <WebhooksContent />
      </OwnerOrAdminGate>
    </AppLayout>
  );
}
