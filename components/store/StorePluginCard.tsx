import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Copy,
  ExternalLink,
  Loader2,
  Plug,
  RefreshCw
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";

import { createStorePluginCode } from "@/client-api/functions/stores";
import type {
  StoreConnection,
  StorePluginInfo
} from "@/client-api/types/stores.type";
import { useStoreApi } from "@/components/store/StoreApiContext";
import { Button } from "@/components/ui/button";
import { CartReminderIllustration } from "@/components/store/StoreIllustrations";
import { badgeToneClass } from "@/lib/statusPresentation";
import { storeErrorMessage } from "@/lib/store";
import {
  STORE_PLUGIN_LISTING_URL,
  STORE_PLUGIN_ZIP_URL,
  isPluginQuiet,
  pluginLastSeenText
} from "@/lib/storeCarts";
import { cn } from "@/lib/utils";

const LINK_POLL_MS = 5_000;

type IssuedCode = {
  code: string;
  expiresAt: string;
  /** The link the plugin had when the code was made: a new one replaces it. */
  linkedAtBefore: string | null;
};

/**
 * The one-time code for linking the plugin. While a code is showing, the
 * store is asked for again every 5 seconds (up to the code's 15 minutes);
 * a new link from the plugin clears it with "Plugin linked." It lives in
 * the card, so it outlasts the switch from "not linked" to "linked".
 */
export function usePluginCode(connectionId: string, plugin: StorePluginInfo) {
  const queryClient = useQueryClient();
  const api = useStoreApi();
  const [issued, setIssued] = useState<IssuedCode | null>(null);
  const [expired, setExpired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const linkedAt = plugin.connected ? plugin.connectedAt || null : null;

  const { mutate: getCode, isPending } = useMutation({
    mutationFn: () => createStorePluginCode(connectionId),
    meta: { showToast: false },
    onSuccess: (response) => {
      setError(null);
      setExpired(false);
      setIssued({ ...response.data, linkedAtBefore: linkedAt });
    },
    onError: (codeError) =>
      setError(
        storeErrorMessage(
          codeError,
          "We couldn't make a code just now. Please try again."
        )
      )
  });

  // Swap the code for "Get a new code" when it runs out.
  useEffect(() => {
    if (!issued) return;
    const left = new Date(issued.expiresAt).getTime() - Date.now();
    if (!(left > 0)) {
      setExpired(true);
      return;
    }
    const timer = setTimeout(() => setExpired(true), left);
    return () => clearTimeout(timer);
  }, [issued]);

  const isWaiting = Boolean(issued) && !expired;
  useEffect(() => {
    if (!isWaiting) return;
    const timer = setInterval(() => {
      void queryClient.refetchQueries({
        queryKey: api.storeKey,
        type: "active"
      });
    }, LINK_POLL_MS);
    return () => clearInterval(timer);
  }, [isWaiting, queryClient, api.storeKey]);

  // Linked (or re-linked) with the code.
  useEffect(() => {
    if (issued && linkedAt && linkedAt !== issued.linkedAtBefore) {
      toast.success("Plugin linked.");
      setIssued(null);
      setExpired(false);
    }
  }, [issued, linkedAt]);

  return { issued, expired, error, isPending, getCode: () => getCode() };
}

export type PluginCode = ReturnType<typeof usePluginCode>;

/** "Get code", then the code with Copy, then "Get a new code" once it expires. */
function PluginCodeFlow({
  flow,
  canManage,
  firstLabel,
  firstVariant,
  help
}: {
  flow: PluginCode;
  canManage: boolean;
  firstLabel: string;
  firstVariant: "default" | "outline";
  /** Under the button, before a code is showing. */
  help?: string;
}) {
  const { issued, expired, error, isPending, getCode } = flow;

  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Code copied.");
    } catch {
      toast.error(
        "The code couldn't be copied. Select it and copy it instead."
      );
    }
  };

  return (
    <div className="space-y-3">
      {issued && !expired ? (
        <div className="space-y-3 rounded-md border bg-muted/40 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <p
              className="font-mono text-2xl font-semibold tracking-wider break-all"
              aria-label="Your code"
            >
              {issued.code}
            </p>
            <Button
              variant="outline"
              size="sm"
              className="bg-white"
              onClick={() => copy(issued.code)}
            >
              <Copy className="size-4" />
              Copy
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            In WordPress, open WooCommerce › Whatching, paste this code and
            click Connect. The code works once and expires in 15 minutes.
          </p>
        </div>
      ) : (
        <div className="space-y-1.5">
          <Button
            variant={issued ? "default" : firstVariant}
            className="min-h-11 sm:min-h-9"
            onClick={getCode}
            disabled={!canManage || isPending}
          >
            {isPending && <Loader2 className="size-4 animate-spin" />}
            {issued ? "Get a new code" : firstLabel}
          </Button>
          {help && <p className="text-xs text-muted-foreground">{help}</p>}
        </div>
      )}
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** One step of the install timeline, with the line down to the next. */
function Step({
  n,
  last = false,
  children
}: {
  n: number;
  last?: boolean;
  children: ReactNode;
}) {
  return (
    <li className="relative flex gap-4 pb-6 last:pb-0">
      {!last && (
        <span
          className="absolute top-8 bottom-1 left-[13px] w-px bg-border"
          aria-hidden="true"
        />
      )}
      <span className="relative flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
        {n}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">{children}</div>
    </li>
  );
}

/** Not linked yet: install from WordPress.org, then link with a code. */
export function StorePluginInstallCard({
  flow,
  canManage,
  unlinkedNote
}: {
  flow: PluginCode;
  canManage: boolean;
  /** Why it isn't linked any more (disconnected or deleted in WordPress). */
  unlinkedNote?: string | null;
}) {
  return (
    <section className="overflow-hidden rounded-lg border bg-white shadow-xs">
      <div className="flex flex-col gap-5 border-b bg-primary/[0.04] p-5 sm:flex-row sm:items-center sm:p-6">
        <CartReminderIllustration className="h-28 w-auto shrink-0 self-start sm:h-32" />
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-medium text-primary">
            <Plug className="size-4" />
            Free WordPress plugin
          </p>
          <h3 className="mt-1 font-heading text-xl font-semibold">
            Cart reminders plugin
          </h3>
          <p className="mt-1.5 max-w-xl text-sm text-muted-foreground">
            Send WhatsApp reminders to shoppers who leave checkout. Install our
            free WordPress plugin, then link it with a code.
          </p>
        </div>
      </div>
      {unlinkedNote && (
        <p className="mx-5 mt-5 flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 sm:mx-6">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
          {unlinkedNote}
        </p>
      )}
      <ol className="p-5 sm:p-6">
        <Step n={1}>
          <p className="font-medium">Install the plugin.</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            In WordPress, go to Plugins › Add New, search for “Whatching Cart
            Recovery”, click Install Now, then Activate.
          </p>
          <Button
            asChild
            variant="outline"
            className="mt-2 min-h-11 sm:min-h-9"
          >
            <a href={STORE_PLUGIN_LISTING_URL} target="_blank" rel="noreferrer">
              View on WordPress.org
              <ExternalLink className="size-4" />
            </a>
          </Button>
          <p className="mt-2 text-xs text-muted-foreground">
            <a
              href={STORE_PLUGIN_ZIP_URL}
              className="text-primary underline-offset-2 hover:underline"
            >
              Or download the .zip
            </a>{" "}
            to upload it in Plugins › Add New › Upload Plugin.
          </p>
        </Step>
        <Step n={2}>
          <p className="mb-2 font-medium">Get a code.</p>
          <PluginCodeFlow
            flow={flow}
            canManage={canManage}
            firstLabel="Get code"
            firstVariant="default"
          />
        </Step>
        <Step n={3} last>
          <p className="font-medium">Paste the code in WordPress.</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Go to WooCommerce › Whatching, paste the code and click Connect.
            This page updates by itself once it&apos;s linked.
          </p>
        </Step>
      </ol>
    </section>
  );
}

/** Not heard from the plugin: the usual cause, and Check again. */
function PluginQuietNote() {
  const queryClient = useQueryClient();
  const api = useStoreApi();
  const [isChecking, setIsChecking] = useState(false);
  const checkAgain = async () => {
    setIsChecking(true);
    await queryClient.refetchQueries({
      queryKey: api.storeKey,
      type: "active"
    });
    setIsChecking(false);
  };
  return (
    <div className="mt-4 flex flex-col gap-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex gap-2">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
        <p>
          We haven&apos;t heard from the plugin in a while. The plugin checks in
          every 15 minutes. If it&apos;s been longer, check that it&apos;s
          switched on in WordPress › Plugins.
        </p>
      </div>
      <Button
        variant="outline"
        size="sm"
        className="shrink-0 bg-white"
        disabled={isChecking}
        onClick={checkAgain}
      >
        {isChecking ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <RefreshCw className="size-4" />
        )}
        Check again
      </Button>
    </div>
  );
}

/**
 * Linked: the plugin's version and last check-in, the 24-hour warning,
 * Get a new code, and on the right the switch for cart reminders.
 */
export function StorePluginLinkedCard({
  connection,
  flow,
  canManage,
  reminderSwitch
}: {
  connection: StoreConnection;
  flow: PluginCode;
  canManage: boolean;
  reminderSwitch: ReactNode;
}) {
  const plugin = connection.plugin as StorePluginInfo;
  const details = [
    plugin.version ? `Version ${plugin.version}` : null,
    plugin.lastSeenAt
      ? `checked in ${pluginLastSeenText(plugin.lastSeenAt)}`
      : null
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section className="rounded-lg border bg-white p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Plug className="size-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-heading text-base font-semibold">
                Whatching Cart Recovery plugin
              </h3>
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                  badgeToneClass.green
                )}
              >
                Linked
              </span>
            </div>
            {details && (
              <p className="mt-0.5 text-sm text-muted-foreground">
                {details.charAt(0).toUpperCase() + details.slice(1)}
              </p>
            )}
          </div>
        </div>
        {reminderSwitch}
      </div>
      {isPluginQuiet(plugin.lastSeenAt) && <PluginQuietNote />}
      {canManage && (
        <div className="mt-4 border-t pt-4">
          <PluginCodeFlow
            flow={flow}
            canManage={canManage}
            firstLabel="Get a new code"
            firstVariant="outline"
            help="Use this if you reinstalled the plugin or moved your store."
          />
        </div>
      )}
    </section>
  );
}
