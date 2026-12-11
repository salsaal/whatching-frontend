"use client";

import {
  BookOpen,
  Check,
  Copy,
  KeyRound,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  createApiKey,
  deleteApiKey,
  listApiKeys,
  setUpLoginCodeTemplate
} from "@/client-api/functions/apiKeys";
import { getApiErrorMessage } from "@/client-api/functions/bot";
import { getAllTemplates } from "@/client-api/functions/templates";
import type { ApiKeyRecord } from "@/client-api/types/apiKeys.type";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DetailLoadingSkeleton } from "@/components/ui/loading-skeletons";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import AppLayout from "@/layouts/AppLayout";
import {
  LOGIN_CODE_LABELS,
  loginCodeRejectionReason,
  loginCodeState
} from "@/lib/apiKeys";
import { formatDate, formatWhen } from "@/lib/displayFormat";
import { useOrganizationStore } from "@/stores/organizationStore";

/** How long a login code works, in minutes (the backend takes 1–15). */
const LOGIN_CODE_MINUTES = [2, 5, 10, 15];

/** The developer guide on the website (from backend docs/PUBLIC_API.md). */
const DEVELOPER_GUIDE_URL = "https://www.whatching.com/developers";

function ApiKeysContent() {
  const queryClient = useQueryClient();
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const keysQuery = useQuery({
    queryKey: ["api-keys", orgId],
    queryFn: listApiKeys,
    enabled: Boolean(orgId)
  });
  const enabledForPlan = keysQuery.data?.data?.enabledForPlan;
  // Deleted keys stop working at once; they aren't listed.
  const keys = (keysQuery.data?.data?.keys || []).filter(
    (key) => !key.revokedAt
  );

  const templatesQuery = useQuery({
    queryKey: ["templates", orgId, "login-code"],
    queryFn: () => getAllTemplates(),
    enabled: Boolean(orgId) && enabledForPlan === true
  });
  const loginTemplates = templatesQuery.data?.data?.templates || [];
  const loginCodes = loginCodeState(loginTemplates);
  const rejectionReason =
    loginCodes === "rejected" ? loginCodeRejectionReason(loginTemplates) : null;

  const [newKeyOpen, setNewKeyOpen] = useState(false);
  const [name, setName] = useState("");
  const [shownKey, setShownKey] = useState<{
    name: string;
    key: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [deleting, setDeleting] = useState<ApiKeyRecord | null>(null);
  const [codeMinutes, setCodeMinutes] = useState("10");

  const refreshKeys = () =>
    queryClient.invalidateQueries({ queryKey: ["api-keys", orgId] });

  const { mutate: makeKey, isPending: isMaking } = useMutation({
    mutationFn: createApiKey,
    meta: { showToast: false },
    onSuccess: (response) => {
      setNewKeyOpen(false);
      setName("");
      setCopied(false);
      setShownKey({
        name: response.data.apiKey.name,
        key: response.data.key
      });
      void refreshKeys();
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "We couldn't make the key."))
  });

  const { mutate: removeKey, isPending: isRemoving } = useMutation({
    mutationFn: deleteApiKey,
    meta: { showToast: false },
    onSuccess: () => {
      toast.success(`Deleted “${deleting?.name}”.`);
      setDeleting(null);
      void refreshKeys();
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "We couldn't delete the key."))
  });

  const { mutate: setUpLoginCodes, isPending: isSettingUp } = useMutation({
    mutationFn: setUpLoginCodeTemplate,
    meta: { showToast: false },
    onSuccess: (response) => {
      toast.success(response.message || "Sent to WhatsApp for approval.");
      void queryClient.invalidateQueries({ queryKey: ["templates", orgId] });
    },
    onError: (error) =>
      toast.error(
        getApiErrorMessage(error, "We couldn't set up login codes. Try again.")
      )
  });

  const copyKey = async () => {
    if (!shownKey) return;
    try {
      await navigator.clipboard.writeText(shownKey.key);
      setCopied(true);
      toast.success("Key copied.");
    } catch {
      toast.error("Couldn't copy. Select the key and copy it yourself.");
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <SettingsBackLink />
      <section className="flex flex-col gap-4 rounded-lg bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-sm bg-primary/10 text-primary">
            <KeyRound className="size-5" />
          </div>
          <div>
            <p className="text-sm font-medium text-primary">Settings</p>
            <h1 className="font-heading text-3xl font-semibold">API keys</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Send WhatsApp messages and keep contacts in sync from your own
              website, app or order system.
            </p>
          </div>
        </div>
        {enabledForPlan && keys.length > 0 && (
          <Button
            type="button"
            className="shrink-0"
            onClick={() => setNewKeyOpen(true)}
          >
            <Plus className="size-4" />
            New key
          </Button>
        )}
      </section>

      {keysQuery.isError ? (
        <QueryErrorState message="API keys could not be loaded." />
      ) : keysQuery.isLoading ? (
        <section className="space-y-3 rounded-lg bg-white p-5 shadow-xs">
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-5 w-2/3" />
        </section>
      ) : (
        <>
          {!enabledForPlan && (
            <section className="rounded-lg bg-white p-5 text-sm shadow-xs">
              <p className="font-medium">The API is part of the Pro plan</p>
              <p className="mt-1 text-muted-foreground">
                {keys.length
                  ? "Your keys below don't work on your current plan. Upgrade to use them again, or delete the ones you no longer need."
                  : "Upgrade to make keys and send messages from your own systems."}
              </p>
              <Button asChild className="mt-4">
                <PlansLink>Upgrade</PlansLink>
              </Button>
            </section>
          )}
          {(enabledForPlan || keys.length > 0) && (
            <section className="overflow-hidden rounded-lg bg-white shadow-xs">
              {keys.length ? (
                <ul className="divide-y">
                  {keys.map((key) => (
                    <li
                      key={key.id}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="truncate font-medium">{key.name}</p>
                        <p className="font-mono text-xs text-muted-foreground">
                          {key.prefix}…
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Made by {key.createdBy?.name || "a former member"} on{" "}
                          {formatDate(key.createdAt)} ·{" "}
                          {key.lastUsedAt
                            ? `Last used ${formatWhen(key.lastUsedAt)}`
                            : "Never used"}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="shrink-0 text-destructive hover:text-destructive"
                        onClick={() => setDeleting(key)}
                      >
                        <Trash2 className="size-4" />
                        Delete
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="p-6 text-center text-sm">
                  <p className="font-medium">No keys yet</p>
                  <p className="mt-1 text-muted-foreground">
                    Make one for each website or system, so you can delete one
                    without stopping the others.
                  </p>
                  <Button
                    type="button"
                    className="mt-4"
                    onClick={() => setNewKeyOpen(true)}
                  >
                    <Plus className="size-4" />
                    New key
                  </Button>
                </div>
              )}
              <p className="border-t bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground">
                A key works with the access of the person who made it. If they
                leave the workspace, it stops working.
              </p>
            </section>
          )}

          {enabledForPlan && (
            <section className="flex flex-col gap-4 rounded-lg bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" />
                <div className="text-sm">
                  <p className="font-medium">Login codes</p>
                  <p className="mt-0.5 text-muted-foreground">
                    Lets your website or app send one-time login codes on
                    WhatsApp through the API.
                  </p>
                  <p className="mt-1.5 text-xs">
                    {templatesQuery.isLoading ? (
                      <span className="text-muted-foreground">Checking…</span>
                    ) : (
                      <span
                        className={
                          loginCodes === "ready"
                            ? "font-medium text-emerald-700"
                            : loginCodes === "rejected" ||
                                loginCodes === "paused"
                              ? "font-medium text-destructive"
                              : "text-muted-foreground"
                        }
                      >
                        {LOGIN_CODE_LABELS[loginCodes]}
                      </span>
                    )}
                    {(loginCodes === "rejected" || loginCodes === "paused") && (
                      <>
                        {" · "}
                        <Link
                          href="/settings/help"
                          className="underline-offset-2 hover:underline"
                        >
                          Ask us for help
                        </Link>
                      </>
                    )}
                  </p>
                  {rejectionReason && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {rejectionReason}
                    </p>
                  )}
                </div>
              </div>
              {loginCodes === "none" && !templatesQuery.isLoading && (
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Select
                    value={codeMinutes}
                    onValueChange={setCodeMinutes}
                    disabled={isSettingUp}
                  >
                    <SelectTrigger
                      className="w-[9.5rem]"
                      aria-label="How long a code works"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LOGIN_CODE_MINUTES.map((minutes) => (
                        <SelectItem key={minutes} value={String(minutes)}>
                          Works {minutes} min
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant="outline"
                    className="shrink-0"
                    disabled={isSettingUp}
                    onClick={() => setUpLoginCodes(Number(codeMinutes))}
                  >
                    {isSettingUp && <Loader2 className="size-4 animate-spin" />}
                    Set up login codes
                  </Button>
                </div>
              )}
            </section>
          )}

          {DEVELOPER_GUIDE_URL && (
            <a
              href={DEVELOPER_GUIDE_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 text-sm font-medium text-primary underline-offset-2 hover:underline"
            >
              <BookOpen className="size-4" />
              Developer guide
            </a>
          )}
        </>
      )}

      <Dialog
        open={newKeyOpen}
        onOpenChange={(open) => {
          if (!isMaking) setNewKeyOpen(open);
        }}
      >
        <DialogContent>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (name.trim()) makeKey(name.trim());
            }}
            className="space-y-4"
          >
            <DialogHeader>
              <DialogTitle>New key</DialogTitle>
              <DialogDescription>
                Name it after where you&apos;ll use it.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="api-key-name">Name</Label>
              <Input
                id="api-key-name"
                value={name}
                maxLength={60}
                placeholder="Website, Order system…"
                autoFocus
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isMaking}
                onClick={() => setNewKeyOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isMaking || !name.trim()}>
                {isMaking && <Loader2 className="size-4 animate-spin" />}
                Make key
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Shown once: it closes only on "I've copied it". */}
      <AlertDialog open={Boolean(shownKey)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Your key for “{shownKey?.name}”</AlertDialogTitle>
            <AlertDialogDescription>
              Copy this key now. For your safety we won&apos;t show it again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex items-center gap-2">
            <Input
              readOnly
              value={shownKey?.key || ""}
              aria-label="Your new key"
              className="font-mono text-xs"
              onFocus={(event) => event.currentTarget.select()}
            />
            <Button
              type="button"
              variant="outline"
              className="shrink-0"
              onClick={() => void copyKey()}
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
            <AlertDialogAction onClick={() => setShownKey(null)}>
              I&apos;ve copied it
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
            <AlertDialogTitle>Delete “{deleting?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Apps using this key stop working right away.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isRemoving}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={isRemoving}
              onClick={(event) => {
                event.preventDefault();
                if (deleting) removeKey(deleting.id);
              }}
            >
              {isRemoving && <Loader2 className="size-4 animate-spin" />}
              Delete key
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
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
    return <NoAccess feature="API keys" accessLabel="owner or admin" />;
  }
  return <>{children}</>;
}

export default function ApiKeysSettingsPage() {
  return (
    <AppLayout>
      <OwnerOrAdminGate>
        <ApiKeysContent />
      </OwnerOrAdminGate>
    </AppLayout>
  );
}
