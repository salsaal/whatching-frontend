import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, Loader2, Zap } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import {
  buyShopifyAiTokens,
  cancelShopifyBilling,
  subscribeShopifyBilling
} from "@/client-api/functions/shopify";
import type {
  ShopifyBilling,
  ShopifyBillingProduct
} from "@/client-api/types/shopify.type";
import { SHOPIFY_BILLING_KEY } from "@/components/shopify/shopifyStoreApi";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/billing";
import {
  SHOPIFY_FROZEN_TEXT,
  SHOPIFY_TAXES_TEXT,
  canCancelShopifyBilling,
  hasLiveShopifyBilling,
  isShopifyFrozen,
  shopifyCancelledLine,
  shopifyCurrentLine,
  shopifyNoChargeLine,
  shopifyPrice,
  shopifyPriceLabel,
  shopifyProductFeatures,
  shopifyProductName,
  shopifyWorksUntil
} from "@/lib/shopifyBilling";
import { storeErrorMessage } from "@/lib/store";
import { cn } from "@/lib/utils";

/**
 * Shopify's approval page can't load inside the admin iframe: App Bridge
 * opens it top-level.
 */
const openTopLevel = (url: string) => {
  window.open(url, "_top");
};

/**
 * The billing screen inside Shopify admin: Basic + Store / Pro + Store
 * for a workspace Shopify bills, the Store add-on for one whose plan is on
 * Whatching, and AI token packs. Everything is approved on Shopify's page.
 */
export function ShopifyBillingScreen({ billing }: { billing: ShopifyBilling }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const [isConfirmingCancel, setIsConfirmingCancel] = useState(false);
  const onError = (fallback: string) => (requestError: unknown) =>
    setError(storeErrorMessage(requestError, fallback));

  const {
    mutate: subscribe,
    isPending: isSubscribing,
    variables: chosen
  } = useMutation({
    mutationFn: subscribeShopifyBilling,
    meta: { showToast: false },
    onMutate: () => setError(""),
    onSuccess: (response) => openTopLevel(response.data.confirmationUrl),
    onError: onError("Shopify couldn't start this charge. Please try again.")
  });

  const {
    mutate: buyTokens,
    isPending: isBuying,
    variables: pack
  } = useMutation({
    mutationFn: buyShopifyAiTokens,
    meta: { showToast: false },
    onMutate: () => setError(""),
    onSuccess: (response) => openTopLevel(response.data.confirmationUrl),
    onError: onError("Shopify couldn't start this purchase. Please try again.")
  });

  const { mutate: cancel, isPending: isCancelling } = useMutation({
    mutationFn: cancelShopifyBilling,
    meta: { showToast: false },
    onMutate: () => setError(""),
    onSuccess: (response) => {
      setIsConfirmingCancel(false);
      toast.success(response.message || "Cancelled.");
      queryClient.invalidateQueries({ queryKey: SHOPIFY_BILLING_KEY });
    },
    onError: onError(
      "Shopify couldn't cancel the subscription. Please try again."
    )
  });

  const busy = isSubscribing || isBuying || isCancelling;
  const hasActiveBundle =
    billing.current.status === "ACTIVE" &&
    billing.products.some((product) => product.key === billing.current.product);

  // After Cancel the path stays bundle / addon while the paid time runs, so
  // the merchant can come back.
  const actionLabel =
    billing.path === "addon"
      ? shopifyCancelledLine(billing, "store_addon")
        ? "Add again"
        : "Add"
      : hasActiveBundle
        ? "Switch"
        : "Choose";
  const worksUntil = shopifyWorksUntil(billing.current);
  // With the Shopify Store add-on on, there's nothing left to buy (path
  // "none"), but the subscription itself still shows, with Cancel.
  const currentProduct = billing.current.product;
  const showCurrentOnly =
    billing.path === "none" &&
    Boolean(currentProduct) &&
    hasLiveShopifyBilling(billing);
  const showsPlanCards = !showCurrentOnly && billing.path !== "none";

  const cancelBox = canCancelShopifyBilling(billing) ? (
    isConfirmingCancel ? (
      <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        <p>
          {worksUntil
            ? `Everything keeps working until ${formatDate(worksUntil)}.`
            : "Shopify stops charging for this subscription."}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="destructive"
            disabled={busy}
            onClick={() => cancel()}
          >
            {isCancelling && <Loader2 className="size-4 animate-spin" />}
            Cancel subscription
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="bg-white"
            disabled={busy}
            onClick={() => setIsConfirmingCancel(false)}
          >
            Keep it
          </Button>
        </div>
      </div>
    ) : (
      <button
        type="button"
        className="mt-4 cursor-pointer text-xs text-muted-foreground underline-offset-2 hover:text-destructive hover:underline"
        onClick={() => setIsConfirmingCancel(true)}
      >
        Cancel subscription
      </button>
    )
  ) : null;

  const productCard = (product: ShopifyBillingProduct) => {
    const currentLine = shopifyCurrentLine(billing, product.key);
    const cancelledLine = shopifyCancelledLine(billing, product.key);
    const noChargeLine = shopifyNoChargeLine(product.trialDays);
    const features = shopifyProductFeatures(product.key);
    return (
      <article
        key={product.key}
        className={cn(
          "flex flex-col rounded-lg border bg-white p-5 shadow-xs",
          currentLine && "border-primary/40 bg-primary/5"
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-heading text-xl font-semibold">
            {shopifyProductName(product.key)}
          </h2>
          {currentLine && (
            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
              {product.key === "store_addon" ? "On" : "Current plan"}
            </span>
          )}
        </div>
        <p className="mt-3 font-heading text-2xl font-semibold">
          {shopifyPriceLabel(product.priceMonthly, product.currency)}
        </p>
        {product.key === "store_addon" && (
          <p className="mt-1 text-sm text-muted-foreground">
            Your plan stays billed by Whatching.
          </p>
        )}
        {noChargeLine && !currentLine && (
          <p className="mt-1 text-sm font-medium text-primary">
            {noChargeLine}
          </p>
        )}
        {currentLine ? (
          <>
            <p className="mt-4 text-sm font-medium">{currentLine}</p>
            {cancelBox}
          </>
        ) : (
          <>
            {cancelledLine && (
              <p className="mt-4 text-sm font-medium text-amber-800">
                {cancelledLine}
              </p>
            )}
            <Button
              className={cn("w-full", cancelledLine ? "mt-3" : "mt-4")}
              disabled={busy}
              onClick={() => subscribe(product.key)}
            >
              {isSubscribing && chosen === product.key && (
                <Loader2 className="size-4 animate-spin" />
              )}
              {actionLabel}
            </Button>
          </>
        )}
        {features.length > 0 && (
          <ul className="mt-5 space-y-2 border-t pt-4">
            {features.map((feature) => (
              <li key={feature} className="flex gap-2 text-sm">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                <span className="text-muted-foreground">{feature}</span>
              </li>
            ))}
          </ul>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-5">
      {isShopifyFrozen(billing) && (
        <p className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
          {SHOPIFY_FROZEN_TEXT}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/25 bg-destructive/5 p-4 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      {showCurrentOnly && currentProduct ? (
        <section className="rounded-lg border bg-white p-5 shadow-xs">
          <h2 className="font-heading text-xl font-semibold">
            {shopifyProductName(currentProduct)}
          </h2>
          <p className="mt-1 text-sm font-medium">
            {shopifyCurrentLine(billing, currentProduct)}
          </p>
          {cancelBox}
        </section>
      ) : billing.path === "none" ? (
        <section className="rounded-lg border bg-white p-5 shadow-xs">
          <p className="font-medium">Your plan already includes your store.</p>
        </section>
      ) : (
        <div
          className={cn(
            "grid gap-4",
            billing.products.length > 1 && "md:grid-cols-2"
          )}
        >
          {billing.products.map(productCard)}
        </div>
      )}
      {/* The add-on's plan is billed by Whatching: nothing to say there. */}
      {showsPlanCards && billing.path === "bundle" && (
        <p className="text-sm text-muted-foreground">
          Your plan also covers chats, broadcasts and bots on app.whatching.com.
        </p>
      )}

      {billing.aiTokenPacks.length > 0 && (
        <section className="rounded-lg border bg-white p-5 shadow-xs">
          <h2 className="font-heading text-lg font-semibold">AI tokens</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Extra tokens for AI replies, used after your plan&apos;s tokens run
            out. Paid once through Shopify.
          </p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {billing.aiTokenPacks.map((tokenPack) => (
              <div
                key={tokenPack.id}
                className="flex items-center gap-3 rounded-lg border p-3"
              >
                <div className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-primary/10 text-primary">
                  <Zap className="size-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{tokenPack.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {shopifyPrice(tokenPack.price, tokenPack.currency)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => buyTokens(tokenPack.id)}
                >
                  {isBuying && pack === tokenPack.id && (
                    <Loader2 className="size-4 animate-spin" />
                  )}
                  Buy
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}

      {(showsPlanCards || billing.aiTokenPacks.length > 0) && (
        <p className="text-xs text-muted-foreground">{SHOPIFY_TAXES_TEXT}</p>
      )}
    </div>
  );
}
