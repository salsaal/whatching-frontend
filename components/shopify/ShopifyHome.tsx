import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  ExternalLink,
  Info,
  Loader2,
  RefreshCw
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";

import { resendVerification } from "@/client-api/functions/auth";
import { unlinkShopify } from "@/client-api/functions/shopify";
import type {
  ShopifyBilling,
  ShopifySessionResponse,
  ShopifyShopInfo,
  ShopifyStoreData
} from "@/client-api/types/shopify.type";
import type {
  StoreCheckResponse,
  StoreConnection
} from "@/client-api/types/stores.type";
import {
  SHOPIFY_SESSION_KEY,
  showShopifyLinkScreen
} from "@/components/shopify/shopifyStoreApi";
import { useStoreApi } from "@/components/store/StoreApiContext";
import { StoreCheckNote } from "@/components/store/StoreCheckNote";
import { StoreReadyMadeInline } from "@/components/store/StoreReadyMadeDialog";
import { Button } from "@/components/ui/button";
import { formatRelative } from "@/lib/displayFormat";
import { lastCheckedAt } from "@/lib/storePage";
import {
  SHOPIFY_CHECKOUT_CONTACT_HELP_URL,
  whatchingOpenUrl,
  whatsAppConnectUrl
} from "@/lib/shopify";
import {
  shopifyCancelledByUnlinkText,
  shopifyUnlinkWarning
} from "@/lib/shopifyBilling";
import { badgeToneClass } from "@/lib/statusPresentation";
import {
  ORDER_MESSAGE_FEE_TEXT,
  SHOPIFY_BILLS_WHATCHING_TEXT,
  storeErrorMessage,
  storeStatusPresentation,
  storeTemplatesState
} from "@/lib/store";
import { cn } from "@/lib/utils";

function Step({
  done,
  note,
  muted,
  title,
  children
}: {
  done?: boolean;
  /** Advice only: an info icon instead of a tick. */
  note?: boolean;
  /** Not yet: the steps above come first. */
  muted?: boolean;
  title: string;
  children?: ReactNode;
}) {
  return (
    <li className={cn("flex gap-3", muted && "opacity-60")}>
      {note ? (
        <Info className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
      ) : done ? (
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-primary" />
      ) : (
        <Circle className="mt-0.5 size-5 shrink-0 text-muted-foreground/50" />
      )}
      <div className="min-w-0 flex-1">
        <p className="font-medium">{title}</p>
        {children}
      </div>
    </li>
  );
}

const outsideLink = "inline-flex items-center gap-1";

/** Until WhatsApp is connected there's nothing to make templates with. */
export const CONNECT_WHATSAPP_FIRST = "Connect WhatsApp first";

/**
 * "Your Whatching account": the rest of Whatching is on the website, with
 * the same email and password. Not confirmed yet: send the link again.
 */
function ShopifyAccountCard({
  account,
  whatchingUrl,
  workspaceId
}: {
  account: { email: string; emailConfirmed: boolean };
  whatchingUrl: string;
  workspaceId?: string;
}) {
  const [error, setError] = useState("");
  const {
    mutate: resend,
    isPending,
    isSuccess
  } = useMutation({
    mutationFn: () =>
      resendVerification({ email: account.email, from: "shopify" }),
    meta: { showToast: false },
    onMutate: () => setError(""),
    onError: (requestError) =>
      setError(
        storeErrorMessage(
          requestError,
          "We couldn't send the link just now. Please try again."
        )
      )
  });

  return (
    <section className="flex flex-col gap-3 rounded-lg border bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h2 className="font-heading text-base font-semibold">
          Your Whatching account
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {account.emailConfirmed ? (
            <>
              Chats, broadcasts, bots and more are on app.whatching.com. Sign in
              there with{" "}
              <span className="font-medium break-all text-foreground">
                {account.email}
              </span>{" "}
              and your password.
            </>
          ) : (
            <>
              Confirm your email to use the rest of Whatching on
              app.whatching.com. We sent a link to{" "}
              <span className="font-medium break-all text-foreground">
                {account.email}
              </span>
              .
            </>
          )}
        </p>
        {isSuccess && (
          <p className="mt-2 text-sm text-primary" role="status">
            Sent. Check your inbox, and your spam folder.
          </p>
        )}
        {error && (
          <p className="mt-2 text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </div>
      {account.emailConfirmed ? (
        <Button asChild variant="outline" className="shrink-0">
          <a
            href={whatchingOpenUrl(whatchingUrl, workspaceId)}
            target="_blank"
            rel="noreferrer"
          >
            Open Whatching
            <ExternalLink className="size-4" />
          </a>
        </Button>
      ) : (
        <Button
          variant="outline"
          className="shrink-0"
          disabled={isPending}
          onClick={() => resend()}
        >
          {isPending && <Loader2 className="size-4 animate-spin" />}
          Send it again
        </Button>
      )}
    </section>
  );
}

/** Home: the store's status and the setup checklist. */
export function ShopifyHome({
  data,
  connection,
  shop,
  billing,
  onOpenBilling,
  onOpenOrders
}: {
  data: ShopifyStoreData;
  connection: StoreConnection;
  shop: ShopifyShopInfo;
  /** The Shopify subscription, once loaded: unlinking cancels it. */
  billing?: Pick<ShopifyBilling, "current" | "billedBy"> | null;
  /** The Billing tab, where a plan is chosen. */
  onOpenBilling: () => void;
  /** The Orders tab, to see what happened to a test order. */
  onOpenOrders: () => void;
}) {
  const queryClient = useQueryClient();
  const api = useStoreApi();
  const [checkResult, setCheckResult] = useState<
    StoreCheckResponse["data"] | null
  >(null);
  const [isConfirmingUnlink, setIsConfirmingUnlink] = useState(false);
  const [unlinkError, setUnlinkError] = useState("");
  const [isTemplatesOpen, setIsTemplatesOpen] = useState(false);
  const [isSetupOpen, setIsSetupOpen] = useState(false);

  const { mutate: check, isPending: isChecking } = useMutation({
    mutationFn: () => api.checkConnection(connection.id),
    meta: { showToast: false },
    onSuccess: (response) => {
      setCheckResult(response.data);
      // A failed check also updates the store's status.
      queryClient.invalidateQueries({ queryKey: api.storeKey });
    },
    onError: (error) =>
      setCheckResult({
        reachable: false,
        message: storeErrorMessage(
          error,
          "We couldn't check your store just now. Please try again."
        )
      })
  });

  const { mutate: unlink, isPending: isUnlinking } = useMutation({
    mutationFn: unlinkShopify,
    meta: { showToast: false },
    onSuccess: (response) => {
      showShopifyLinkScreen(queryClient);
      queryClient.setQueryData<ShopifySessionResponse>(
        SHOPIFY_SESSION_KEY,
        response
      );
      const cancelledText = shopifyCancelledByUnlinkText(
        response.data.shopifyBilling
      );
      toast.success("This store is unlinked from Whatching.", {
        description: cancelledText || undefined,
        duration: cancelledText ? 20_000 : undefined
      });
    },
    onError: (error) =>
      setUnlinkError(
        storeErrorMessage(
          error,
          "The store couldn't be unlinked. Please try again."
        )
      )
  });

  const unlinkWarning = shopifyUnlinkWarning(billing?.current);
  const status = storeStatusPresentation(connection.status);
  const checkedAt = lastCheckedAt(connection);
  const templates = storeTemplatesState(
    connection.settings?.messages,
    data.templates
  );
  const orderMessageSent = data.orderMessageSent === true;
  const readyForTestOrder =
    data.enabledForPlan && data.whatsappConnected && templates.ready;
  // Everything done: one line, with the steps folded under it.
  const allSet = readyForTestOrder && orderMessageSent;

  return (
    <div className="space-y-5">
      <section className="rounded-lg border bg-white shadow-xs">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-xl font-semibold">
                {connection.storeName || shop.name}
              </h2>
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                  badgeToneClass[status.tone]
                )}
              >
                {status.label}
              </span>
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {shop.domain}
            </p>
            {checkedAt && (
              <p className="mt-1 text-xs text-muted-foreground">
                Checked{" "}
                {formatRelative(checkedAt).replace(/^Just now$/, "just now")}
              </p>
            )}
          </div>
          {connection.status !== "connecting" && (
            <Button
              variant="outline"
              className="shrink-0"
              onClick={() => check()}
              disabled={isChecking}
            >
              {isChecking ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RefreshCw className="size-4" />
              )}
              Check connection
            </Button>
          )}
        </div>

        {connection.status === "connecting" && (
          <p className="border-t bg-muted/40 px-5 py-3 text-sm text-muted-foreground">
            We&apos;re finishing setting up your store. This usually takes a
            minute.
          </p>
        )}
        {connection.status === "needs_attention" && (
          <p className="flex gap-2 border-t border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
            {connection.attention?.message ||
              "Whatching can't reach your store right now."}
          </p>
        )}
        {checkResult && (
          <StoreCheckNote result={checkResult} className="border-t px-5 py-3" />
        )}
        <p className="border-t px-5 py-3 text-xs text-muted-foreground">
          {ORDER_MESSAGE_FEE_TEXT}
          {billing?.billedBy === "shopify" &&
            ` ${SHOPIFY_BILLS_WHATCHING_TEXT}`}
        </p>
      </section>

      <section className="rounded-lg border bg-white p-5 shadow-xs">
        {allSet ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="size-5 shrink-0 text-primary" />
              All set. Order messages now go out by themselves.
            </p>
            <button
              type="button"
              aria-expanded={isSetupOpen}
              onClick={() => setIsSetupOpen((open) => !open)}
              className="cursor-pointer self-start text-sm font-medium text-primary hover:underline sm:self-auto"
            >
              {isSetupOpen ? "Hide setup steps" : "Show setup steps"}
            </button>
          </div>
        ) : (
          <h2 className="font-heading text-xl font-semibold">Setup</h2>
        )}
        {(!allSet || isSetupOpen) && (
          <ol className="mt-4 space-y-5">
            <Step done title="Whatching account connected">
              <p className="mt-0.5 text-sm text-muted-foreground">
                Linked to your Whatching account
                {data.workspace.name ? ` (${data.workspace.name})` : ""}.
              </p>
            </Step>

            <Step done={data.enabledForPlan} title="Plan chosen">
              {data.enabledForPlan ? (
                <p className="mt-0.5 text-sm text-muted-foreground">
                  Your plan is on, so order messages can go out.
                </p>
              ) : (
                <>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    Order messages are paused until you choose a plan.
                  </p>
                  <Button className="mt-3" onClick={onOpenBilling}>
                    Choose a plan
                  </Button>
                </>
              )}
            </Step>

            <Step done={data.whatsappConnected} title="WhatsApp connected">
              {data.whatsappConnected ? (
                <p className="mt-0.5 text-sm text-muted-foreground">
                  Order messages go out from your WhatsApp number on Whatching.
                </p>
              ) : (
                <>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    Connect a WhatsApp number on Whatching to send order
                    messages.
                  </p>
                  <Button asChild variant="outline" className="mt-3">
                    <a
                      href={whatsAppConnectUrl(
                        data.whatchingUrl,
                        data.workspace.id
                      )}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Connect WhatsApp on Whatching
                      <ExternalLink className="size-4" />
                    </a>
                  </Button>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    You&apos;ll sign in with the same email and password.
                  </p>
                </>
              )}
            </Step>

            <Step done={templates.ready} title="Message templates ready">
              <p className="mt-0.5 text-sm text-muted-foreground">
                Every message that&apos;s turned on needs a WhatsApp template
                that&apos;s been approved. The quickest way is to use ours.
              </p>
              {!templates.ready && templates.chosen && !isTemplatesOpen && (
                <p className="mt-2 text-sm text-amber-800">
                  Waiting for WhatsApp to approve your templates. This usually
                  takes a few minutes.
                </p>
              )}
              {!templates.ready && !templates.chosen && !isTemplatesOpen && (
                <>
                  <Button
                    variant="outline"
                    className="mt-3"
                    disabled={!data.whatsappConnected}
                    onClick={() => setIsTemplatesOpen(true)}
                  >
                    Create ready-made templates
                  </Button>
                  {!data.whatsappConnected && (
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      {CONNECT_WHATSAPP_FIRST}
                    </p>
                  )}
                </>
              )}
              {isTemplatesOpen && data.whatsappConnected && (
                <div className="mt-3">
                  <StoreReadyMadeInline
                    connection={connection}
                    readyMadeTemplates={data.readyMadeTemplates}
                    templateVariables={data.templateVariables}
                    templates={data.templates}
                    onClose={() => setIsTemplatesOpen(false)}
                  />
                </div>
              )}
            </Step>

            <Step note title="Phone number at checkout">
              <p className="mt-0.5 text-sm text-muted-foreground">
                Order updates go to the phone number customers enter at
                checkout. In Shopify, go to Settings › Checkout and set Shipping
                address phone number to Required, or set the customer contact
                method to Phone number or email.{" "}
                <a
                  href={SHOPIFY_CHECKOUT_CONTACT_HELP_URL}
                  target="_blank"
                  rel="noreferrer"
                  className={cn(outsideLink, "font-medium text-primary")}
                >
                  Editing the checkout form options
                  <ExternalLink className="size-3.5" />
                </a>
              </p>
            </Step>

            <Step
              done={orderMessageSent}
              muted={!orderMessageSent && !readyForTestOrder}
              title="Place a test order to yourself"
            >
              <p className="mt-0.5 text-sm text-muted-foreground">
                {orderMessageSent
                  ? "Your first order message went out."
                  : "Place an order in your store with your own WhatsApp number at checkout. You'll get the order message on WhatsApp."}
              </p>
              {!orderMessageSent &&
                (readyForTestOrder ? (
                  <p className="mt-1 text-sm text-muted-foreground">
                    Didn&apos;t get it?{" "}
                    <button
                      type="button"
                      onClick={onOpenOrders}
                      className="cursor-pointer font-medium text-primary hover:underline"
                    >
                      See Orders.
                    </button>
                  </p>
                ) : (
                  <p className="mt-1 text-sm text-muted-foreground">
                    Do this once the steps above are done.
                  </p>
                ))}
            </Step>
          </ol>
        )}
      </section>

      {data.account && (
        <ShopifyAccountCard
          account={data.account}
          whatchingUrl={data.whatchingUrl}
          workspaceId={data.workspace.id}
        />
      )}

      <div className="px-1">
        {isConfirmingUnlink ? (
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <p>
              Order messages will stop. Your order history is kept for 30 days
              in case you link the store again.
            </p>
            {unlinkWarning && <p className="mt-2">{unlinkWarning}</p>}
            {unlinkError && (
              <p className="mt-2 text-destructive" role="alert">
                {unlinkError}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant="destructive"
                size="sm"
                disabled={isUnlinking}
                onClick={() => {
                  setUnlinkError("");
                  unlink();
                }}
              >
                {isUnlinking && <Loader2 className="size-4 animate-spin" />}
                Unlink
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="bg-white"
                disabled={isUnlinking}
                onClick={() => {
                  setIsConfirmingUnlink(false);
                  setUnlinkError("");
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="cursor-pointer text-xs text-muted-foreground underline-offset-2 hover:text-destructive hover:underline"
            onClick={() => setIsConfirmingUnlink(true)}
          >
            Unlink this store
          </button>
        )}
      </div>
    </div>
  );
}
